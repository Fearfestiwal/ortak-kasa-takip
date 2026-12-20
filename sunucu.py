#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ortak Kasa & Harcama Takip — Yerel HTTP Sunucusu (Python 3 stdlib)
Port: 8090
"""

import base64
import json
import mimetypes
import os
import re
import shutil
import socket
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

PORT = int(os.environ.get("PORT", "8090"))
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(BASE_DIR, "veriler.json")
UPLOADS_DIR = os.path.join(BASE_DIR, "uploads")
DATA_LOCK = threading.Lock()

MAX_JSON_BYTES = 15 * 1024 * 1024  # 15 MB
MAX_UPLOAD_BYTES = 8 * 1024 * 1024  # 8 MB

ALLOWED_STATIC_EXTS = {
    ".html", ".js", ".css", ".svg", ".png",
    ".ico", ".jpg", ".jpeg", ".webp"
}

ALLOWED_IMAGE_MIMES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".gs": "text/plain; charset=utf-8",
}

DEFAULT_DATA = {
    "appName": "Ortak Kasa & Harcama Takip",
    "adminPassword": "1978",
    "adminName": "Ana Takipçi",
    "adminPhone": "",
    "adminEmail": "",
    "currency": "TRY",
    "updatedAt": "",
    "categories": [
        "Market & Gıda", "Fatura & Aidat", "Ulaşım & Yakıt",
        "Yemek & Kafe", "Ev & Ofis", "Sağlık",
        "Borç Ödemesi", "Gelir / Katkı", "Diğer"
    ],
    "participants": [],
    "transactions": [],
    "privateMessages": []
}


def ensure_uploads_dir():
    os.makedirs(UPLOADS_DIR, exist_ok=True)


def read_data_file():
    with DATA_LOCK:
        if not os.path.exists(DATA_FILE):
            return dict(DEFAULT_DATA)
        try:
            with open(DATA_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                return data
            raise ValueError("Kök JSON nesne değil")
        except Exception as exc:
            ts = time.strftime("%Y%m%d_%H%M%S")
            backup_path = f"{DATA_FILE}.corrupt.{ts}.bak"
            try:
                shutil.copy2(DATA_FILE, backup_path)
                print(f"[UYARI] Bozuk veriler.json yedeklendi: {backup_path} ({exc})")
            except Exception:
                pass
            return dict(DEFAULT_DATA)


def write_data_file_atomic(payload):
    with DATA_LOCK:
        fd, tmp_path = tempfile.mkstemp(prefix="veriler_", suffix=".tmp", dir=BASE_DIR)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tmp_f:
                json.dump(payload, tmp_f, ensure_ascii=False, indent=2)
                tmp_f.flush()
                os.fsync(tmp_f.fileno())
            os.replace(tmp_path, DATA_FILE)
        except Exception:
            try:
                if os.path.exists(tmp_path):
                    os.remove(tmp_path)
            except OSError:
                pass
            raise


def sanitize_filename(name):
    base = os.path.basename(str(name or "fis"))
    stem, _ = os.path.splitext(base)
    safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", stem).strip("_")
    if not safe:
        safe = "fis"
    return safe[:60]


def resolve_safe_path(root_dir, rel_path):
    raw = str(rel_path or "")
    if "\x00" in raw:
        return None
    clean_rel = raw.lstrip("/\\")
    candidate = os.path.realpath(os.path.join(root_dir, clean_rel))
    root_real = os.path.realpath(root_dir)
    try:
        common = os.path.commonpath([root_real, candidate])
    except ValueError:
        return None
    if common != root_real:
        return None
    return candidate


def get_lan_ips():
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        if ip and not ip.startswith("127."):
            ips.append(ip)
    except Exception:
        pass
    try:
        host_ips = socket.gethostbyname_ex(socket.gethostname())[2]
        for ip in host_ips:
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    return ips


class KasaRequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        ts = time.strftime("%H:%M:%S")
        sys.stdout.write(f"[{ts}] {self.address_string()} - {fmt % args}\n")
        sys.stdout.flush()

    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _send_json(self, status_code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self, max_bytes):
        raw_len = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_len)
        except ValueError:
            raise ValueError("Geçersiz Content-Length")
        if length <= 0:
            raise ValueError("Boş istek gövdesi")
        if length > max_bytes:
            raise OverflowError("İstek boyutu sınırı aşıldı")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path == "/api/health":
            return self._send_json(200, {"ok": True, "mode": "local"})

        if path == "/api/data":
            data = read_data_file()
            return self._send_json(200, data)

        # Uploads route
        if path.startswith("/uploads/"):
            rel = path[len("/uploads/"):]
            file_path = resolve_safe_path(UPLOADS_DIR, rel)
            if not file_path or not os.path.isfile(file_path):
                return self._send_json(404, {"ok": False, "error": "Dosya bulunamadı"})
            ext = os.path.splitext(file_path)[1].lower()
            if ext not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
                return self._send_json(403, {"ok": False, "error": "İzin verilmeyen dosya türü"})
            return self._serve_file(file_path, ext, cache_control="public, max-age=31536000")

        # Static files
        if path == "/" or path == "":
            path = "/index.html"

        if path == "/manifest.json":
            file_path = resolve_safe_path(BASE_DIR, "manifest.json")
            if file_path and os.path.isfile(file_path):
                return self._serve_file(file_path, ".json", cache_control="no-cache")
            return self._send_json(404, {"ok": False, "error": "manifest.json bulunamadı"})

        if path == "/google-apps-script.gs":
            file_path = resolve_safe_path(BASE_DIR, "google-apps-script.gs")
            if file_path and os.path.isfile(file_path):
                return self._serve_file(file_path, ".gs", cache_control="no-cache")
            return self._send_json(404, {"ok": False, "error": "google-apps-script.gs bulunamadı"})

        file_path = resolve_safe_path(BASE_DIR, path)
        if not file_path or not os.path.isfile(file_path):
            return self._send_json(404, {"ok": False, "error": "Sayfa bulunamadı"})

        ext = os.path.splitext(file_path)[1].lower()
        if ext not in ALLOWED_STATIC_EXTS:
            return self._send_json(403, {"ok": False, "error": "Bu dosyaya erişim engellendi"})

        cache_hdr = "no-cache" if ext in {".html", ".js", ".css"} else "public, max-age=86400"
        return self._serve_file(file_path, ext, cache_control=cache_hdr)

    def _serve_file(self, file_path, ext, cache_control="no-cache"):
        try:
            with open(file_path, "rb") as f:
                data = f.read()
        except OSError:
            return self._send_json(500, {"ok": False, "error": "Dosya okunamadı"})

        ctype = CONTENT_TYPES.get(ext) or mimetypes.guess_type(file_path)[0] or "application/octet-stream"
        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", ctype)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", cache_control)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path == "/api/data":
            try:
                payload = self._read_json_body(MAX_JSON_BYTES)
                if not isinstance(payload, dict):
                    return self._send_json(400, {"ok": False, "error": "JSON nesnesi bekleniyor"})
                write_data_file_atomic(payload)
                return self._send_json(200, {"ok": True, "mode": "local"})
            except OverflowError:
                return self._send_json(413, {"ok": False, "error": "Veri boyutu çok büyük"})
            except Exception as exc:
                return self._send_json(400, {"ok": False, "error": f"Veri kaydedilemedi: {exc}"})

        if path == "/api/upload":
            return self._handle_upload()

        return self._send_json(404, {"ok": False, "error": "Bilinmeyen API uç noktası"})

    def _handle_upload(self):
        try:
            body = self._read_json_body(MAX_UPLOAD_BYTES * 2)
        except OverflowError:
            return self._send_json(413, {"ok": False, "error": "Fotoğraf 8 MB sınırını aşıyor"})
        except Exception as exc:
            return self._send_json(400, {"ok": False, "error": f"Geçersiz istek: {exc}"})

        if not isinstance(body, dict):
            return self._send_json(400, {"ok": False, "error": "JSON nesnesi bekleniyor"})

        data_url = str(body.get("dataUrl") or "")
        filename = str(body.get("filename") or "fis.jpg")

        match = re.match(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", data_url, re.DOTALL)
        if not match:
            return self._send_json(400, {"ok": False, "error": "Geçersiz dataUrl biçimi"})

        mime = match.group(1).lower()
        if mime not in ALLOWED_IMAGE_MIMES:
            return self._send_json(400, {"ok": False, "error": f"Desteklenmeyen görsel türü: {mime}"})

        try:
            img_bytes = base64.b64decode(match.group(2), validate=True)
        except Exception:
            return self._send_json(400, {"ok": False, "error": "Base64 görsel çözümlenemedi"})

        if len(img_bytes) == 0:
            return self._send_json(400, {"ok": False, "error": "Boş görsel dosyası"})
        if len(img_bytes) > MAX_UPLOAD_BYTES:
            return self._send_json(413, {"ok": False, "error": "Görsel 8 MB sınırını aşıyor"})

        ensure_uploads_dir()
        safe_stem = sanitize_filename(filename)
        ext = ".jpg" if mime in {"image/jpeg", "image/jpg"} else ALLOWED_IMAGE_MIMES[mime]
        ts = int(time.time() * 1000)
        saved_name = f"{ts}_{safe_stem}{ext}"
        dest_path = resolve_safe_path(UPLOADS_DIR, saved_name)
        if not dest_path:
            return self._send_json(400, {"ok": False, "error": "Geçersiz dosya adı"})

        try:
            with open(dest_path, "wb") as f:
                f.write(img_bytes)
        except OSError as exc:
            return self._send_json(500, {"ok": False, "error": f"Dosya yazılamadı: {exc}"})

        return self._send_json(200, {
            "ok": True,
            "photoUrl": f"/uploads/{saved_name}",
            "photoName": saved_name
        })


def main():
    ensure_uploads_dir()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), KasaRequestHandler)
    lan_ips = get_lan_ips()

    print("=" * 56)
    print("  Ortak Kasa & Harcama Takip — Yerel Sunucu Başlatıldı")
    print("=" * 56)
    print(f"  Bilgisayar : http://localhost:{PORT}")
    for ip in lan_ips:
        print(f"  Aynı Wi-Fi : http://{ip}:{PORT}")
    print(f"  Veri Dosyası: {DATA_FILE}")
    print(f"  Fiş Klasörü : {UPLOADS_DIR}")
    print("  Durdurmak için Ctrl+C tuşlarına basın.")
    print("=" * 56)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu durduruluyor...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
