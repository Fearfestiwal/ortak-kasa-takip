/**
 * Ortak Kasa & Harcama Takip — Ortak Çekirdek Modülü (shared.js)
 * window.KasaApp arayüzünü sağlar.
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "ortak_kasa_takip_v1_data";
  const GOOGLE_URL_KEY = "ortak_kasa_takip_v1_gas_url";
  const GAS_URL_PREFIX = "https://script.google.com/macros/s/";

  const TR_MONTHS = [
    "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
    "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"
  ];

  const DEFAULT_CATEGORIES = [
    "Market & Gıda",
    "Fatura & Aidat",
    "Ulaşım & Yakıt",
    "Yemek & Kafe",
    "Ev & Ofis",
    "Sağlık",
    "Borç Ödemesi",
    "Gelir / Katkı",
    "Diğer"
  ];

  const PARTICIPANT_COLORS = [
    "#0F3D3E", "#C84B31", "#D97706", "#15803D",
    "#1D4ED8", "#7C3AED", "#BE185D", "#0E7490"
  ];

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatCurrency(amount, currency) {
    const val = Number(amount) || 0;
    const cur = currency || "TRY";
    try {
      return new Intl.NumberFormat("tr-TR", {
        style: "currency",
        currency: cur,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(val);
    } catch (_) {
      return val.toFixed(2).replace(".", ",") + " ₺";
    }
  }

  function formatDateTR(dateStr) {
    if (!dateStr) return "-";
    const str = String(dateStr).trim();
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (isoMatch) {
      return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    return `${dd}.${mm}.${d.getFullYear()}`;
  }

  function formatDateTimeTR(dateStr) {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return formatDateTR(dateStr);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${dd}.${mm}.${d.getFullYear()} ${hh}:${min}`;
  }

  function generateId(prefix) {
    const p = prefix ? String(prefix) + "_" : "id_";
    const ts = Date.now().toString(36);
    const rnd = Math.random().toString(36).slice(2, 7);
    return p + ts + rnd;
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getDefaultData() {
    const now = new Date().toISOString();
    const ym = getTodayISO().slice(0, 7);
    return {
      appName: "Ortak Kasa & Harcama Takip",
      adminPassword: "1978",
      adminName: "Ana Takipçi",
      adminPhone: "+905551234567",
      adminEmail: "anatakiptakip@ornek.com",
      currency: "TRY",
      updatedAt: now,
      categories: DEFAULT_CATEGORIES.slice(),
      participants: [
        {
          id: "p_ahmet",
          name: "Ahmet Yılmaz",
          pin: "1111",
          phone: "+905321112233",
          email: "ahmet.yilmaz@ornek.com",
          color: "#0F3D3E",
          active: true,
          createdAt: now
        },
        {
          id: "p_ayse",
          name: "Ayşe Demir",
          pin: "2222",
          phone: "+905334445566",
          email: "ayse.demir@ornek.com",
          color: "#C84B31",
          active: true,
          createdAt: now
        },
        {
          id: "p_mehmet",
          name: "Mehmet Kaya",
          pin: "3333",
          phone: "+905357778899",
          email: "mehmet.kaya@ornek.com",
          color: "#D97706",
          active: true,
          createdAt: now
        }
      ],
      transactions: [
        {
          id: "tx_1001",
          date: ym + "-02",
          createdAt: now,
          personId: "p_ahmet",
          type: "expense",
          pool: "shared",
          splitWith: ["p_ahmet", "p_ayse", "p_mehmet"],
          recipientId: "",
          category: "Market & Gıda",
          amount: 1800,
          note: "Haftalık ortak market alışverişi",
          photoUrl: "",
          photoName: "",
          createdBy: "p_ahmet",
          notifiedAdmin: true,
          adminSeen: true
        },
        {
          id: "tx_1002",
          date: ym + "-04",
          createdAt: now,
          personId: "p_ayse",
          type: "expense",
          pool: "shared",
          splitWith: ["p_ahmet", "p_ayse", "p_mehmet"],
          recipientId: "",
          category: "Fatura & Aidat",
          amount: 1200,
          note: "Aylık elektrik, su ve internet faturası",
          photoUrl: "",
          photoName: "",
          createdBy: "p_ayse",
          notifiedAdmin: true,
          adminSeen: true
        },
        {
          id: "tx_1003",
          date: ym + "-06",
          createdAt: now,
          personId: "p_mehmet",
          type: "income",
          pool: "shared",
          splitWith: [],
          recipientId: "",
          category: "Gelir / Katkı",
          amount: 1500,
          note: "Ortak kasa nakit katkısı",
          photoUrl: "",
          photoName: "",
          createdBy: "admin",
          notifiedAdmin: false,
          adminSeen: true
        }
      ],
      privateMessages: [
        {
          id: "msg_1001",
          participantId: "p_ayse",
          from: "admin",
          text: "Hoş geldiniz! Fiş fotoğraflarını bu panelden kolayca paylaşabilirsiniz.",
          photoUrl: "",
          photoName: "",
          createdAt: now,
          readByAdmin: true,
          readByParticipant: false
        }
      ]
    };
  }

  function normalizeData(raw) {
    const def = getDefaultData();
    if (!raw || typeof raw !== "object") return def;

    const categories = Array.isArray(raw.categories) && raw.categories.length > 0
      ? raw.categories.map((c) => String(c || "").trim()).filter(Boolean)
      : DEFAULT_CATEGORIES.slice();

    const participants = Array.isArray(raw.participants)
      ? raw.participants
          .filter((p) => p && typeof p === "object")
          .map((p, idx) => ({
            id: String(p.id || generateId("p")),
            name: String(p.name || "Katılımcı").trim(),
            pin: String(p.pin || "0000").trim(),
            phone: String(p.phone || "").trim(),
            email: String(p.email || "").trim(),
            color: String(p.color || PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length]),
            active: p.active !== false,
            createdAt: p.createdAt || new Date().toISOString()
          }))
      : def.participants;

    const validTypes = new Set(["expense", "income", "settlement"]);
    const validPools = new Set(["shared", "personal"]);

    const transactions = Array.isArray(raw.transactions)
      ? raw.transactions
          .filter((t) => t && typeof t === "object")
          .map((t) => ({
            id: String(t.id || generateId("tx")),
            date: String(t.date || getTodayISO()).slice(0, 10),
            createdAt: t.createdAt || new Date().toISOString(),
            personId: String(t.personId || ""),
            type: validTypes.has(t.type) ? t.type : "expense",
            pool: validPools.has(t.pool) ? t.pool : "shared",
            splitWith: Array.isArray(t.splitWith) ? t.splitWith.map(String) : [],
            recipientId: String(t.recipientId || ""),
            category: String(t.category || "Diğer").trim(),
            amount: round2(Math.abs(Number(t.amount) || 0)),
            note: String(t.note || "").trim(),
            photoUrl: String(t.photoUrl || ""),
            photoName: String(t.photoName || ""),
            receiptHash: String(t.receiptHash || "").trim(),
            receiptSha256: String(t.receiptSha256 || "").trim(),
            receiptNo: String(t.receiptNo || "").trim(),
            receiptMerchant: String(t.receiptMerchant || "").trim(),
            createdBy: String(t.createdBy || "admin"),
            notifiedAdmin: Boolean(t.notifiedAdmin),
            adminSeen: t.adminSeen !== false
          }))
      : [];

    const privateMessages = Array.isArray(raw.privateMessages)
      ? raw.privateMessages
          .filter((m) => m && typeof m === "object")
          .map((m) => ({
            id: String(m.id || generateId("msg")),
            participantId: String(m.participantId || ""),
            from: m.from === "participant" ? "participant" : "admin",
            text: String(m.text || "").trim(),
            photoUrl: String(m.photoUrl || ""),
            photoName: String(m.photoName || ""),
            createdAt: m.createdAt || new Date().toISOString(),
            readByAdmin: m.readByAdmin !== undefined ? Boolean(m.readByAdmin) : m.from === "admin",
            readByParticipant: m.readByParticipant !== undefined ? Boolean(m.readByParticipant) : m.from === "participant"
          }))
      : [];

    return {
      appName: String(raw.appName || def.appName),
      adminPassword: String(raw.adminPassword || "1978"),
      adminName: String(raw.adminName || "Ana Takipçi"),
      adminPhone: String(raw.adminPhone || ""),
      adminEmail: String(raw.adminEmail || ""),
      currency: String(raw.currency || "TRY"),
      updatedAt: raw.updatedAt || new Date().toISOString(),
      categories,
      participants,
      transactions,
      privateMessages
    };
  }

  function loadLocalData() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultData();
      return normalizeData(JSON.parse(raw));
    } catch (_) {
      return getDefaultData();
    }
  }

  function saveLocalData(data) {
    const normalized = normalizeData(data);
    normalized.updatedAt = new Date().toISOString();
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch (err) {
      console.warn("localStorage kayıt hatası:", err);
    }
    return normalized;
  }

  function getGoogleScriptUrl() {
    try {
      return (global.localStorage.getItem(GOOGLE_URL_KEY) || "").trim();
    } catch (_) {
      return "";
    }
  }

  function setGoogleScriptUrl(url) {
    const clean = String(url || "").trim();
    try {
      if (clean) {
        global.localStorage.setItem(GOOGLE_URL_KEY, clean);
      } else {
        global.localStorage.removeItem(GOOGLE_URL_KEY);
      }
    } catch (_) {}
    return clean;
  }

  function applyGasParamFromUrl() {
    try {
      if (!global.location || !global.location.search) return false;
      const params = new URLSearchParams(global.location.search);
      const gasUrl = (params.get("gas") || "").trim();
      if (!gasUrl || !gasUrl.startsWith(GAS_URL_PREFIX)) return false;

      setGoogleScriptUrl(gasUrl);

      if (global.history && typeof global.history.replaceState === "function") {
        params.delete("gas");
        const remaining = params.toString();
        const cleanUrl =
          global.location.pathname +
          (remaining ? "?" + remaining : "") +
          (global.location.hash || "");
        global.history.replaceState(null, "", cleanUrl);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function buildInviteLink(page, gasUrlOverride) {
    const targetPage = String(page || "index.html").trim() || "index.html";
    const gasUrl = String(
      gasUrlOverride !== undefined ? gasUrlOverride : getGoogleScriptUrl()
    ).trim();

    try {
      const base =
        global.location && global.location.href
          ? global.location.href
          : "https://localhost/";
      const url = new URL(targetPage, base);
      url.hash = "";
      if (gasUrl && gasUrl.startsWith(GAS_URL_PREFIX)) {
        url.searchParams.set("gas", gasUrl);
      } else {
        url.searchParams.delete("gas");
      }
      return url.toString();
    } catch (_) {
      if (gasUrl && gasUrl.startsWith(GAS_URL_PREFIX)) {
        const sep = targetPage.includes("?") ? "&" : "?";
        return targetPage + sep + "gas=" + encodeURIComponent(gasUrl);
      }
      return targetPage;
    }
  }

  function isLocalServerHost() {
    if (!global.location) return false;
    const proto = global.location.protocol;
    if (proto !== "http:" && proto !== "https:") return false;

    const rawHost = String(global.location.hostname || "").toLowerCase().trim();
    if (!rawHost) return false;

    const host = rawHost.replace(/^\[|\]$/g, "");
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".local")
    ) {
      return true;
    }

    const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (ipv4Match) {
      const a = Number(ipv4Match[1]);
      const b = Number(ipv4Match[2]);
      const c = Number(ipv4Match[3]);
      const d = Number(ipv4Match[4]);
      if (a <= 255 && b <= 255 && c <= 255 && d <= 255) {
        if (a === 10) return true;
        if (a === 192 && b === 168) return true;
        if (a === 172 && b >= 16 && b <= 31) return true;
      }
    }

    return false;
  }

  function hasLocalSavedData() {
    try {
      return Boolean(global.localStorage.getItem(STORAGE_KEY));
    } catch (_) {
      return false;
    }
  }

  async function fetchJsonWithTimeout(url, options, timeoutMs) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs || 8000) : null;
    try {
      const res = await fetch(url, Object.assign({}, options || {}, controller ? { signal: controller.signal } : {}));
      if (!res.ok) {
        throw new Error("HTTP " + res.status);
      }
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function syncFromRemote() {
    const gasUrl = getGoogleScriptUrl();
    if (gasUrl) {
      try {
        const sep = gasUrl.includes("?") ? "&" : "?";
        const remote = await fetchJsonWithTimeout(gasUrl + sep + "action=get&t=" + Date.now(), { method: "GET" }, 12000);
        if (remote && (remote.participants || remote.transactions || remote.data)) {
          const payload = remote.data || remote;
          const saved = saveLocalData(payload);
          return { ok: true, mode: "google", data: saved };
        }
      } catch (err) {
        console.warn("Google Apps Script okuma hatası:", err);
      }
    }

    if (isLocalServerHost()) {
      try {
        const remote = await fetchJsonWithTimeout("/api/data?t=" + Date.now(), { method: "GET" }, 5000);
        if (remote && (remote.participants || remote.transactions)) {
          const saved = saveLocalData(remote);
          return { ok: true, mode: "local", data: saved };
        }
      } catch (_) {}
    } else if (
      global.location &&
      (global.location.protocol === "http:" || global.location.protocol === "https:") &&
      !hasLocalSavedData()
    ) {
      try {
        const seed = await fetchJsonWithTimeout("./veriler.json?t=" + Date.now(), { method: "GET" }, 5000);
        if (seed && (seed.participants || seed.transactions)) {
          const saved = saveLocalData(seed);
          return { ok: true, mode: "offline", data: saved };
        }
      } catch (_) {}
    }

    return { ok: true, mode: "offline", data: loadLocalData() };
  }

  async function pushToRemote(data) {
    const normalized = saveLocalData(data);
    let mode = "offline";
    let localOk = false;
    let googleOk = false;
    let error = null;

    if (isLocalServerHost()) {
      try {
        const res = await fetchJsonWithTimeout("/api/data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(normalized)
        }, 6000);
        if (res && res.ok !== false) {
          localOk = true;
          mode = "local";
        }
      } catch (err) {
        error = err.message;
      }
    }

    const gasUrl = getGoogleScriptUrl();
    if (gasUrl) {
      try {
        const res = await fetchJsonWithTimeout(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ action: "sync", data: normalized })
        }, 15000);
        if (res && res.ok !== false) {
          googleOk = true;
          mode = "google";
        }
      } catch (err) {
        error = err.message;
      }
    }

    return {
      ok: localOk || googleOk || true,
      synced: localOk || googleOk,
      mode,
      localOk,
      googleOk,
      error,
      data: normalized
    };
  }

  function compressImageFile(file, maxDim, quality) {
    const MAX = maxDim || 1200;
    const Q = quality || 0.78;

    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("Dosya seçilmedi"));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Dosya okunamadı"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(String(reader.result || ""));
        img.onload = () => {
          try {
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (w > MAX || h > MAX) {
              if (w >= h) {
                h = Math.round((h * MAX) / w);
                w = MAX;
              } else {
                w = Math.round((w * MAX) / h);
                h = MAX;
              }
            }
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL("image/jpeg", Q);
            resolve(dataUrl);
          } catch (_) {
            resolve(String(reader.result || ""));
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadPhoto(file, meta) {
    const info = meta || {};
    const rawName = (file && file.name) || info.filename || ("fis_" + Date.now() + ".jpg");
    const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.[^.]+$/, "") + ".jpg";
    const dataUrl = typeof file === "string" && file.startsWith("data:image/")
      ? file
      : await compressImageFile(file, 1200, 0.78);

    // 1. Try local server /api/upload
    if (isLocalServerHost()) {
      try {
        const res = await fetchJsonWithTimeout("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: safeName,
            dataUrl,
            meta: info
          })
        }, 10000);
        if (res && res.ok && res.photoUrl) {
          return {
            ok: true,
            mode: "local",
            photoUrl: res.photoUrl,
            photoName: res.photoName || safeName
          };
        }
      } catch (_) {}
    }

    // 2. Try Google Apps Script Drive upload
    const gasUrl = getGoogleScriptUrl();
    if (gasUrl) {
      try {
        const res = await fetchJsonWithTimeout(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "uploadPhoto",
            filename: safeName,
            dataUrl,
            meta: info
          })
        }, 20000);
        if (res && res.ok && res.photoUrl) {
          return {
            ok: true,
            mode: "google",
            photoUrl: res.photoUrl,
            photoName: safeName,
            fileId: res.fileId || ""
          };
        }
      } catch (_) {}
    }

    // 3. Offline fallback: compressed dataUrl
    return {
      ok: true,
      mode: "offline",
      photoUrl: dataUrl,
      photoName: safeName
    };
  }

  function computeBalances(data) {
    const d = normalizeData(data);
    const byPerson = {};
    const activeIds = d.participants.filter((p) => p.active !== false).map((p) => p.id);
    const fallbackIds = activeIds.length > 0 ? activeIds : d.participants.map((p) => p.id);

    d.participants.forEach((p) => {
      byPerson[p.id] = {
        id: p.id,
        name: p.name,
        color: p.color,
        phone: p.phone,
        email: p.email,
        active: p.active !== false,
        totalIn: 0,
        totalOut: 0,
        sharedPaid: 0,
        sharedShare: 0,
        personalExpense: 0,
        incomeTotal: 0,
        settlementPaid: 0,
        settlementReceived: 0,
        netBalance: 0,
        debtAmount: 0,
        creditAmount: 0,
        txCount: 0,
        unreadMessages: 0,
        unreadFromParticipant: 0
      };
    });

    let totalIncome = 0;
    let totalExpense = 0;
    let totalSettlement = 0;
    let sharedPoolTotal = 0;
    let personalTotal = 0;
    let unseenTxCount = 0;

    d.transactions.forEach((tx) => {
      const amount = round2(Math.abs(Number(tx.amount) || 0));
      const actor = byPerson[tx.personId];
      if (!tx.adminSeen) unseenTxCount += 1;

      if (tx.type === "income") {
        totalIncome += amount;
        if (actor) {
          actor.totalIn += amount;
          actor.incomeTotal += amount;
          actor.txCount += 1;
        }
      } else if (tx.type === "settlement") {
        totalSettlement += amount;
        if (actor) {
          actor.totalIn += amount;
          actor.settlementPaid += amount;
          actor.txCount += 1;
        }
        if (tx.recipientId && byPerson[tx.recipientId] && tx.recipientId !== tx.personId) {
          const rec = byPerson[tx.recipientId];
          rec.totalOut += amount;
          rec.settlementReceived += amount;
          rec.txCount += 1;
        }
      } else {
        // expense
        totalExpense += amount;
        if (tx.pool === "shared") {
          sharedPoolTotal += amount;
          if (actor) {
            actor.totalIn += amount;
            actor.sharedPaid += amount;
            actor.txCount += 1;
          }
          const validSplit = (Array.isArray(tx.splitWith) ? tx.splitWith : [])
            .filter((id) => Boolean(byPerson[id]));
          const splitTargets = validSplit.length > 0 ? validSplit : fallbackIds;
          if (splitTargets.length > 0) {
            const share = amount / splitTargets.length;
            splitTargets.forEach((pid) => {
              if (byPerson[pid]) {
                byPerson[pid].sharedShare += share;
                byPerson[pid].totalOut += share;
              }
            });
          }
        } else {
          // personal expense
          personalTotal += amount;
          if (actor) {
            actor.personalExpense += amount;
            actor.totalOut += amount;
            actor.txCount += 1;
          }
        }
      }
    });

    let unreadAdminMsgs = 0;
    d.privateMessages.forEach((msg) => {
      const p = byPerson[msg.participantId];
      if (msg.from === "admin" && !msg.readByParticipant && p) {
        p.unreadMessages += 1;
      }
      if (msg.from === "participant" && !msg.readByAdmin) {
        unreadAdminMsgs += 1;
        if (p) p.unreadFromParticipant += 1;
      }
    });

    let totalDebt = 0;
    let debtorCount = 0;
    let totalCredit = 0;
    let creditorCount = 0;

    const list = d.participants.map((p) => {
      const item = byPerson[p.id];
      item.totalIn = round2(item.totalIn);
      item.totalOut = round2(item.totalOut);
      item.sharedPaid = round2(item.sharedPaid);
      item.sharedShare = round2(item.sharedShare);
      item.personalExpense = round2(item.personalExpense);
      item.incomeTotal = round2(item.incomeTotal);
      item.settlementPaid = round2(item.settlementPaid);
      item.settlementReceived = round2(item.settlementReceived);
      item.netBalance = round2(item.totalIn - item.totalOut);
      if (item.netBalance < -0.005) {
        item.debtAmount = round2(Math.abs(item.netBalance));
        item.creditAmount = 0;
        totalDebt += item.debtAmount;
        debtorCount += 1;
      } else if (item.netBalance > 0.005) {
        item.creditAmount = round2(item.netBalance);
        item.debtAmount = 0;
        totalCredit += item.creditAmount;
        creditorCount += 1;
      } else {
        item.netBalance = 0;
        item.debtAmount = 0;
        item.creditAmount = 0;
      }
      return item;
    });

    return {
      byPerson,
      list,
      totals: {
        totalIncome: round2(totalIncome),
        totalExpense: round2(totalExpense),
        totalSettlement: round2(totalSettlement),
        netCash: round2(totalIncome - totalExpense),
        sharedPoolTotal: round2(sharedPoolTotal),
        personalTotal: round2(personalTotal),
        totalDebt: round2(totalDebt),
        debtorCount,
        totalCredit: round2(totalCredit),
        creditorCount,
        unseenTxCount,
        unreadAdminMsgs
      }
    };
  }

  function computeMonthlyReport(data, monthStr) {
    const d = normalizeData(data);
    const targetMonth = (monthStr && /^\d{4}-\d{2}$/.test(monthStr))
      ? monthStr
      : getTodayISO().slice(0, 7);

    const [yr, mo] = targetMonth.split("-");
    const monthIndex = Math.max(0, Math.min(11, parseInt(mo, 10) - 1));
    const monthLabel = `${TR_MONTHS[monthIndex]} ${yr}`;

    const monthTxs = d.transactions
      .filter((tx) => String(tx.date || "").startsWith(targetMonth))
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));

    const scopedData = Object.assign({}, d, { transactions: monthTxs });
    const balances = computeBalances(scopedData);

    const catMap = {};
    const dayMap = {};

    monthTxs.forEach((tx) => {
      const cat = tx.category || "Diğer";
      if (!catMap[cat]) {
        catMap[cat] = { category: cat, expense: 0, income: 0, settlement: 0, total: 0, count: 0 };
      }
      if (tx.type === "expense") catMap[cat].expense += tx.amount;
      else if (tx.type === "income") catMap[cat].income += tx.amount;
      else catMap[cat].settlement += tx.amount;
      catMap[cat].total += tx.amount;
      catMap[cat].count += 1;

      const dayKey = tx.date || targetMonth + "-01";
      if (!dayMap[dayKey]) {
        dayMap[dayKey] = { date: dayKey, dateLabel: formatDateTR(dayKey), income: 0, expense: 0, settlement: 0, net: 0, count: 0 };
      }
      if (tx.type === "expense") dayMap[dayKey].expense += tx.amount;
      else if (tx.type === "income") dayMap[dayKey].income += tx.amount;
      else dayMap[dayKey].settlement += tx.amount;
      dayMap[dayKey].net = round2(dayMap[dayKey].income - dayMap[dayKey].expense);
      dayMap[dayKey].count += 1;
    });

    const totalExp = balances.totals.totalExpense || 0;
    const byCategory = Object.values(catMap)
      .map((c) => ({
        category: c.category,
        expense: round2(c.expense),
        income: round2(c.income),
        settlement: round2(c.settlement),
        total: round2(c.total),
        count: c.count,
        sharePct: totalExp > 0 ? round2((c.expense / totalExp) * 100) : 0
      }))
      .sort((a, b) => b.expense - a.expense || b.total - a.total);

    const byDay = Object.values(dayMap)
      .map((item) => ({
        date: item.date,
        dateLabel: item.dateLabel,
        income: round2(item.income),
        expense: round2(item.expense),
        settlement: round2(item.settlement),
        net: round2(item.income - item.expense),
        count: item.count
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    return {
      month: targetMonth,
      monthLabel,
      transactions: monthTxs,
      kpis: {
        totalIncome: balances.totals.totalIncome,
        totalExpense: balances.totals.totalExpense,
        totalSettlement: balances.totals.totalSettlement,
        netCash: balances.totals.netCash,
        sharedPoolTotal: balances.totals.sharedPoolTotal,
        personalTotal: balances.totals.personalTotal,
        totalDebt: balances.totals.totalDebt,
        txCount: monthTxs.length
      },
      byCategory,
      byPerson: balances.list,
      byDay
    };
  }

  async function createMonthlyGoogleDoc(data, monthStr) {
    const gasUrl = getGoogleScriptUrl();
    if (!gasUrl) {
      return {
        ok: false,
        error: "Google Apps Script Web App URL tanımlı değil. Ayarlar bölümünden bağlantıyı kaydedin."
      };
    }

    const report = computeMonthlyReport(data, monthStr);
    const d = normalizeData(data);
    const personMap = {};
    d.participants.forEach((p) => { personMap[p.id] = p.name; });

    const payload = {
      action: "createMonthlyDoc",
      appName: d.appName,
      currency: d.currency,
      month: report.month,
      monthLabel: report.monthLabel,
      report: Object.assign({}, report, {
        transactions: report.transactions.map((tx) => ({
          id: tx.id,
          date: tx.date,
          dateTR: formatDateTR(tx.date),
          personName: personMap[tx.personId] || tx.personId || "-",
          type: tx.type,
          pool: tx.pool,
          category: tx.category,
          amount: tx.amount,
          note: tx.note,
          photoUrl: tx.photoUrl && !tx.photoUrl.startsWith("data:") ? tx.photoUrl : ""
        }))
      })
    };

    try {
      const res = await fetchJsonWithTimeout(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      }, 25000);
      return res || { ok: false, error: "Sunucudan geçersiz yanıt alındı." };
    } catch (err) {
      return { ok: false, error: "Google Docs raporu oluşturulamadı: " + err.message };
    }
  }

  function openWhatsApp(phone, message) {
    const digits = String(phone || "").replace(/[^\d]/g, "");
    const text = encodeURIComponent(String(message || ""));
    const url = digits
      ? `https://wa.me/${digits}?text=${text}`
      : `https://wa.me/?text=${text}`;
    global.open(url, "_blank", "noopener,noreferrer");
    return url;
  }

  function openGmail(to, subject, body) {
    const params = new URLSearchParams({
      view: "cm",
      fs: "1",
      to: String(to || ""),
      su: String(subject || ""),
      body: String(body || "")
    });
    const url = `https://mail.google.com/mail/?${params.toString()}`;
    global.open(url, "_blank", "noopener,noreferrer");
    return url;
  }

  function playBeep(type) {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = type === "alert" ? 880 : 660;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.19);
    } catch (_) {}
  }

  function notifyBrowser(title, body) {
    try {
      if (!("Notification" in global)) return false;
      if (Notification.permission === "granted") {
        new Notification(title || "Ortak Kasa", {
          body: body || "",
          icon: "./logo.svg"
        });
        return true;
      }
      if (Notification.permission !== "denied") {
        Notification.requestPermission().then((perm) => {
          if (perm === "granted") {
            new Notification(title || "Ortak Kasa", {
              body: body || "",
              icon: "./logo.svg"
            });
          }
        });
      }
    } catch (_) {}
    return false;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function csvEscape(val) {
    const s = String(val === null || val === undefined ? "" : val);
    if (/[;"\n\r,]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportCSV(data, monthStr) {
    const d = normalizeData(data);
    const personMap = {};
    d.participants.forEach((p) => { personMap[p.id] = p.name; });

    const list = monthStr
      ? d.transactions.filter((tx) => String(tx.date || "").startsWith(monthStr))
      : d.transactions.slice();

    const typeLabels = { expense: "Gider", income: "Gelir", settlement: "Borç Ödemesi" };
    const poolLabels = { shared: "Ortak Havuz", personal: "Kişisel" };

    const headers = [
      "Tarih", "Kişi", "Tip", "Havuz", "Kategori", "Tutar (TRY)", "Açıklama", "Fiş Fotoğrafı"
    ];

    const rows = [headers.map(csvEscape).join(";")];
    list.forEach((tx) => {
      rows.push([
        formatDateTR(tx.date),
        personMap[tx.personId] || tx.personId || "-",
        typeLabels[tx.type] || tx.type,
        poolLabels[tx.pool] || tx.pool,
        tx.category || "",
        String(round2(tx.amount)).replace(".", ","),
        tx.note || "",
        tx.photoUrl && !tx.photoUrl.startsWith("data:") ? tx.photoUrl : (tx.photoName || "")
      ].map(csvEscape).join(";"));
    });

    const bom = "\uFEFF";
    const blob = new Blob([bom + rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const suffix = monthStr ? "_" + monthStr : "_tum";
    triggerDownload(blob, `ortak_kasa_rapor${suffix}.csv`);
  }

  function exportJSON(data) {
    const normalized = normalizeData(data);
    const blob = new Blob([JSON.stringify(normalized, null, 2)], { type: "application/json;charset=utf-8;" });
    triggerDownload(blob, `ortak_kasa_yedek_${getTodayISO()}.json`);
  }

  // =========================================================================
  // Receipt Fingerprinting, Turkish Receipt OCR & Duplicate Receipt Blocker
  // =========================================================================

  const TESSERACT_CDN_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
  const POPCOUNT_4BIT = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
  let tesseractLoadPromise = null;

  function foldTR(str) {
    return String(str || "")
      .replace(/İ/g, "i")
      .replace(/I/g, "i")
      .replace(/ı/g, "i")
      .replace(/Ş/g, "s")
      .replace(/ş/g, "s")
      .replace(/Ğ/g, "g")
      .replace(/ğ/g, "g")
      .replace(/Ü/g, "u")
      .replace(/ü/g, "u")
      .replace(/Ö/g, "o")
      .replace(/ö/g, "o")
      .replace(/Ç/g, "c")
      .replace(/ç/g, "c")
      .replace(/Ą/g, "a")
      .replace(/ą/g, "a")
      .replace(/Ć/g, "c")
      .replace(/ć/g, "c")
      .replace(/Ę/g, "e")
      .replace(/ę/g, "e")
      .replace(/Ł/g, "l")
      .replace(/ł/g, "l")
      .replace(/Ń/g, "n")
      .replace(/ń/g, "n")
      .replace(/Ó/g, "o")
      .replace(/ó/g, "o")
      .replace(/Ś/g, "s")
      .replace(/ś/g, "s")
      .replace(/Ź/g, "z")
      .replace(/ź/g, "z")
      .replace(/Ż/g, "z")
      .replace(/ż/g, "z")
      .toLowerCase();
  }

  function hammingDistanceHex(hexA, hexB) {
    const a = String(hexA || "").trim().toLowerCase();
    const b = String(hexB || "").trim().toLowerCase();
    if (!a || !b || a.length !== b.length) return 64;
    if (!/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b)) return 64;
    let dist = 0;
    for (let i = 0; i < a.length; i++) {
      const xor = parseInt(a[i], 16) ^ parseInt(b[i], 16);
      dist += POPCOUNT_4BIT[xor];
    }
    return dist;
  }

  function fallbackHashHex(bytes) {
    // Deterministic 128-bit dual-seed FNV-1a fallback when crypto.subtle is unavailable (e.g. LAN HTTP)
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    let h3 = 0x9e3779b9;
    let h4 = 0x85ebca6b;
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (b + (i & 255)), 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ b, 0xc2b2ae35) >>> 0;
      h4 = Math.imul(h4 ^ (b ^ ((i >>> 8) & 255)), 0x27d4eb2d) >>> 0;
    }
    const hex = (n) => (n >>> 0).toString(16).padStart(8, "0");
    return hex(h1) + hex(h2) + hex(h3) + hex(h4);
  }

  async function computeSha256Hex(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    try {
      if (global.crypto && global.crypto.subtle && typeof global.crypto.subtle.digest === "function") {
        const digest = await global.crypto.subtle.digest("SHA-256", arr);
        const view = new Uint8Array(digest);
        let out = "";
        for (let i = 0; i < view.length; i++) {
          out += view[i].toString(16).padStart(2, "0");
        }
        return out;
      }
    } catch (_) {}
    return fallbackHashHex(arr);
  }

  function dataUrlToBytes(dataUrl) {
    const str = String(dataUrl || "");
    const match = /^data:[^;]+;base64,(.+)$/.exec(str);
    if (match && typeof global.atob === "function") {
      try {
        const bin = global.atob(match[1]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        return bytes;
      } catch (_) {}
    }
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    const fallback = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
      fallback[i] = str.charCodeAt(i) & 0xff;
    }
    return fallback;
  }

  function readFileAsDataUrl(fileOrDataUrl) {
    if (typeof fileOrDataUrl === "string") {
      return Promise.resolve(fileOrDataUrl);
    }
    return new Promise((resolve, reject) => {
      if (!fileOrDataUrl) {
        reject(new Error("Görsel bulunamadı"));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Görsel okunamadı"));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(fileOrDataUrl);
    });
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      if (typeof Image === "undefined") {
        reject(new Error("Image API kullanılamıyor"));
        return;
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Görsel yüklenemedi"));
      img.src = src;
    });
  }

  async function computeDHashFromDataUrl(dataUrl) {
    try {
      if (typeof document === "undefined") return "";
      const img = await loadImageElement(dataUrl);
      const w = 9;
      const h = 8;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return "";
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const rgba = ctx.getImageData(0, 0, w, h).data;
      const gray = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const off = i * 4;
        gray[i] = 0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2];
      }
      let hex = "";
      let nibble = 0;
      let bitCount = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < 8; x++) {
          const left = gray[y * w + x];
          const right = gray[y * w + x + 1];
          nibble = (nibble << 1) | (left > right ? 1 : 0);
          bitCount += 1;
          if (bitCount === 4) {
            hex += nibble.toString(16);
            nibble = 0;
            bitCount = 0;
          }
        }
      }
      return hex;
    } catch (_) {
      return "";
    }
  }

  async function computeImageFingerprint(fileOrDataUrl) {
    const dataUrl = await readFileAsDataUrl(fileOrDataUrl);
    let bytes;
    if (fileOrDataUrl && typeof fileOrDataUrl !== "string" && typeof fileOrDataUrl.arrayBuffer === "function") {
      try {
        bytes = new Uint8Array(await fileOrDataUrl.arrayBuffer());
      } catch (_) {
        bytes = dataUrlToBytes(dataUrl);
      }
    } else {
      bytes = dataUrlToBytes(dataUrl);
    }
    const [sha256, dHash] = await Promise.all([
      computeSha256Hex(bytes),
      computeDHashFromDataUrl(dataUrl)
    ]);
    return { dHash, sha256, dataUrl };
  }

  function loadTesseractScript() {
    if (global.Tesseract && typeof global.Tesseract.recognize === "function") {
      return Promise.resolve(global.Tesseract);
    }
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      if (typeof document === "undefined") {
        tesseractLoadPromise = null;
        reject(new Error("Tarayıcı ortamı gerekli"));
        return;
      }
      const existing = document.querySelector('script[data-kasa-tesseract="1"]');
      if (existing) {
        existing.addEventListener("load", () => {
          if (global.Tesseract) resolve(global.Tesseract);
          else {
            tesseractLoadPromise = null;
            reject(new Error("Tesseract yüklenemedi"));
          }
        });
        existing.addEventListener("error", () => {
          tesseractLoadPromise = null;
          reject(new Error("OCR kütüphanesi indirilemedi (internet bağlantısını kontrol edin)"));
        });
        return;
      }
      const script = document.createElement("script");
      script.src = TESSERACT_CDN_URL;
      script.async = true;
      script.setAttribute("data-kasa-tesseract", "1");
      script.onload = () => {
        if (global.Tesseract && typeof global.Tesseract.recognize === "function") {
          resolve(global.Tesseract);
        } else {
          tesseractLoadPromise = null;
          reject(new Error("OCR motoru başlatılamadı"));
        }
      };
      script.onerror = () => {
        tesseractLoadPromise = null;
        reject(new Error("OCR kütüphanesi indirilemedi (internet bağlantısını kontrol edin)"));
      };
      (document.head || document.documentElement).appendChild(script);
    });
    return tesseractLoadPromise;
  }

  async function preprocessReceiptImage(dataUrl) {
    const img = await loadImageElement(dataUrl);
    const MAX = 1600;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w > MAX || h > MAX) {
      if (w >= h) {
        h = Math.round((h * MAX) / w);
        w = MAX;
      } else {
        w = Math.round((w * MAX) / h);
        h = MAX;
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    // Grayscale + contrast enhancement for crisp thermal receipt reading
    const contrast = 1.45;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      let enhanced = (lum - 128) * contrast + 128;
      if (enhanced < 0) enhanced = 0;
      else if (enhanced > 255) enhanced = 255;
      d[i] = enhanced;
      d[i + 1] = enhanced;
      d[i + 2] = enhanced;
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  function parseTurkishNumber(rawToken) {
    if (!rawToken) return null;
    let s = String(rawToken)
      .replace(/[₺€*]/g, "")
      .replace(/\b(?:TL|TRY|PLN|ZŁ|ZL|EUR)\b/gi, "")
      .replace(/\s+/g, "")
      .trim();
    if (!s) return null;

    // Reject date-like or time-like tokens
    if (/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(s)) return null;
    if (/^\d{1,2}:\d{2}/.test(s)) return null;

    // Turkish/Polish format with both dot and comma: 1.250,50
    if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(s)) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(s)) {
      // English format: 1,250.50
      s = s.replace(/,/g, "");
    } else if (/^\d+,\d{1,2}$/.test(s)) {
      // Turkish/Polish decimal: 45,90
      s = s.replace(",", ".");
    } else if (/^\d+\.\d{2}$/.test(s)) {
      // Dot decimal: 45.90
    } else if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) {
      // Integer thousands: 1.250
      s = s.replace(/\./g, "");
    } else if (/^\d{1,6}$/.test(s)) {
      // Plain integer
    } else {
      return null;
    }

    const num = Number(s);
    if (!isFinite(num) || num <= 0 || num > 1000000) return null;
    return round2(num);
  }

  function extractNumbersFromLine(line, requireDecimal) {
    // Strip dates, times, and Polish/Turkish VAT percentages
    const cleaned = String(line || "")
      .replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g, " ")
      .replace(/\b\d{4}[./-]\d{1,2}[./-]\d{1,2}\b/g, " ")
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
      .replace(/%\s*\d{1,2}(?:[.,]\d{1,2})?/g, " ")
      .replace(/\b\d{1,2}(?:[.,]\d{1,2})?\s*%/g, " ")
      // Normalize Polish space-separated thousands: "1 250,50" -> "1250,50"
      .replace(/(\d{1,3})\s(\d{3})([.,]\d{2})/g, "$1$2$3");

    const pattern = requireDecimal
      ? /(?:[₺€*]\s*)?\d{1,3}(?:[.,]\d{3})*[.,]\d{2}(?:\s*(?:TL|TRY|PLN|ZŁ|ZL|EUR|₺|€))?/gi
      : /(?:[₺€*]\s*)?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?(?:\s*(?:TL|TRY|PLN|ZŁ|ZL|EUR|₺|€))?/gi;

    const results = [];
    let m;
    while ((m = pattern.exec(cleaned)) !== null) {
      const val = parseTurkishNumber(m[0]);
      if (val !== null) results.push(val);
    }
    return results;
  }

  function extractDateFromText(lines) {
    const parseMatch = (str) => {
      // YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
      let m = /\b(20\d{2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\b/.exec(str);
      if (m) {
        const y = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const d = parseInt(m[3], 10);
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
          return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        }
      }
      // DD.MM.YYYY / DD/MM/YYYY / DD-MM-YYYY
      m = /\b(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(20\d{2})\b/.exec(str);
      if (m) {
        const d = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const y = parseInt(m[3], 10);
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
          return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        }
      }
      // DD.MM.YY
      m = /\b(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{2})\b/.exec(str);
      if (m) {
        const d = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const y = 2000 + parseInt(m[3], 10);
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
          return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        }
      }
      return "";
    };

    // Prioritize lines explicitly mentioning TARIH / DATE / DATA (Polish)
    for (let i = 0; i < lines.length; i++) {
      const f = foldTR(lines[i]);
      if (/\b(?:tarih|date|data|dnia)\b/.test(f)) {
        const found = parseMatch(lines[i]);
        if (found) return found;
      }
    }
    for (let i = 0; i < lines.length; i++) {
      const found = parseMatch(lines[i]);
      if (found) return found;
    }
    return "";
  }

  function extractReceiptNoFromText(lines) {
    const patterns = [
      /(?:fis|belge|fatura|sira|eku|makbuz|islem|paragon\w*|wydruk\w*|dok\w*|transakcj\w*|faktura)\s*(?:no|numarasi|nr|#)\s*[:.#№\-]*\s*([a-z0-9][a-z0-9\-/]{1,24})/i,
      /\bnr\s*(?:paragonu|wydruku|dok|sys|transakcji|faktury)\s*[:.#№\-]*\s*([a-z0-9][a-z0-9\-/]{2,24})/i,
      /\bz\s*no\s*[:.#№\-]*\s*([a-z0-9][a-z0-9\-/]{1,18})/i,
      /(?:fis|belge|fatura|paragon)\s*#\s*([a-z0-9][a-z0-9\-/]{1,24})/i
    ];
    for (let i = 0; i < lines.length; i++) {
      const folded = foldTR(lines[i]);
      if (/\b(?:nip|bdo|regon|krs)\b/.test(folded)) continue;
      for (let p = 0; p < patterns.length; p++) {
        const m = patterns[p].exec(folded);
        if (m && m[1]) {
          const rawCode = m[1].replace(/^[:.#№\-\s]+|[:.,;\s]+$/g, "").toUpperCase();
          if (rawCode && /\d/.test(rawCode)) {
            return rawCode;
          }
        }
      }
    }
    return "";
  }

  function extractMerchantFromText(lines) {
    const skipPattern = /\b(?:tesekkur\w*|hosgeldin\w*|musteri\w*|tarih|saat|fis\s*no|belge\s*no|fatura\s*no|mersis|v\.?\s*d\.?|vergi|vkn|tckn|tel|telefon|fax|www\.|http|adres|mah\.|mahallesi|cad\.|caddesi|sok\.|sokak|bilgi\s*fisi|satis\s*fisi|mali\s*degeri|yazarkasa|e-arsiv|e-fatura|toplam|topkdv|kdv|kredi\s*karti|nakit|paragon\s*fiskalny|niefiskalny|nip|regon|bdo|ul\.|al\.|os\.|kasa|kasjer|sprzedaz\s*opodat\w*|ptu|suma\s*pln|razem|do\s*zaplaty|gotowka|karta\s*platnicza|blik|reszta|dziekujemy|zapraszamy|nr\s*wydruku)\b/;
    const limit = Math.min(lines.length, 10);
    for (let i = 0; i < limit; i++) {
      const line = lines[i].replace(/^[*=\-_#\s]+|[*=\-_#\s]+$/g, "").trim();
      if (!line || line.length < 2) continue;
      const letters = (line.match(/[A-Za-zÇĞİÖŞÜçğıöşüĄĆĘŁŃÓŚŹŻąćęłńóśźż]/g) || []).length;
      if (letters < 2) continue;
      const digits = (line.match(/\d/g) || []).length;
      if (digits > letters * 2) continue;
      const folded = foldTR(line);
      if (skipPattern.test(folded)) continue;
      return line.replace(/\s+/g, " ").slice(0, 64);
    }
    return "";
  }

  function inferReceiptCategory(merchant, text, categories) {
    const avail = Array.isArray(categories) && categories.length > 0
      ? categories
      : DEFAULT_CATEGORIES;
    const hay = foldTR((merchant || "") + " " + (text || ""));

    const groups = [
      {
        catHints: ["market", "gida"],
        keywords: [
          "biedronka", "jeronimo martins", "lidl", "zabka", "dino", "auchan",
          "kaufland", "netto", "lewiatan", "stokrotka", "polomarket", "delikatesy",
          "intermarche", "aldi", "piekarnia", "cukiernia", "spozywcz", "warzywniak",
          "chleb", "mleko", "maslo",
          "bim", "a101", "sok market", "migros", "carrefour", "metro gross",
          "file market", "macrocenter", "hakmar", "tarim kredi",
          "supermarket", "bakkal", "manav", "kasap", "firin", "ekmek", "gida",
          "sarkuteri", "kuruyemis", "cerez"
        ]
      },
      {
        catHints: ["ofis", "malzeme", "ev"],
        keywords: [
          "castorama", "leroy merlin", "obi ", "bricomarche", "action", "pepco",
          "tedi", "kik", "dealz", "rossmann", "hebe", "empik", "rtv euro",
          "media expert", "media markt", "jysk", "chemia",
          "kirtasiye", "ofis", "koctas", "bauhaus", "ikea", "tekzen", "yapi market",
          "mediamarkt", "teknosa", "vatan bilgisayar", "hirdavat", "malzeme",
          "temizlik", "deterjan", "toner", "kartus"
        ]
      },
      {
        catHints: ["ulasim", "yakit"],
        keywords: [
          "orlen", "pkn orlen", "lotos", "circle k", "moya", "amic", "paliwo",
          "benzyna", "diesel", "stacja paliw", "parking", "pkp", "intercity",
          "mpk", "ztm", "jakdojade", "bolt", "freenow", "autostrada",
          "opet", "shell", "petrol ofisi", "petrol", "akaryakit", "benzin",
          "motorin", "lpg", "aytemiz", "totalenergies", "bp ", "otopark",
          "taksi", "uber", "bitaksi", "hgs", "ogs", "kopru", "otobus",
          "bilet", "thy", "pegasus", "ulasim", "yakit"
        ]
      },
      {
        catHints: ["fatura", "kira", "aidat"],
        keywords: [
          "pge", "tauron", "enea", "energa", "pgnig", "orange", "play", "plus",
          "t-mobile", "vectra", "upc", "netia", "czynsz", "rachunek", "prad", "energia",
          "elektrik", "su faturasi", "iski", "igdas", "dogalgaz", "enerjisa",
          "ck bogazici", "bedas", "turkcell", "vodafone", "turk telekom",
          "superonline", "internet", "fatura", "aidat", "kira", "site yonetim"
        ]
      },
      {
        catHints: ["yemek", "ikram", "kafe"],
        keywords: [
          "kebab", "pizzeria", "bistro", "kawiarnia", "bar mleczny", "restauracja",
          "kuchnia", "kfc", "burger king", "wolt", "glovo", "pyszne", "uber eats",
          "costa", "green caffe", "kawa", "obiad", "lody",
          "starbucks", "kahve", "cafe", "kafe", "restoran", "restaurant",
          "lokanta", "kebap", "pide", "lahmacun", "doner", "burger",
          "mcdonald", "popeyes", "dominos", "pizza", "pastane", "simit",
          "borek", "yemek", "ikram", "cay ocagi"
        ]
      },
      {
        catHints: ["bakim", "onarim"],
        keywords: [
          "warsztat", "mechanik", "myjnia", "serwis", "naprawa", "wulkanizacja",
          "tamir", "bakim", "onarim", "oto yikama", "lastik",
          "sanayi", "tesisat", "boyaci", "marangoz", "elektrikci", "yedek parca"
        ]
      },
      {
        catHints: ["saglik"],
        keywords: [
          "apteka", "doz", "gemini", "super-pharm", "leki", "przychodnia",
          "lux med", "medicover", "stomatolog", "optyk",
          "eczane", "hastane", "klinik", "doktor", "saglik", "medikal", "optik", "ilac"
        ]
      },
      {
        catHints: ["market", "gida"],
        keywords: ["market", "sklep", "sut", "peynir", "yumurta"]
      }
    ];

    for (let g = 0; g < groups.length; g++) {
      const grp = groups[g];
      let matched = false;
      for (let k = 0; k < grp.keywords.length; k++) {
        if (hay.includes(grp.keywords[k])) {
          matched = true;
          break;
        }
      }
      if (matched) {
        // Find best matching category in available categories list
        for (let h = 0; h < grp.catHints.length; h++) {
          const hint = grp.catHints[h];
          const found = avail.find((c) => foldTR(c).includes(hint));
          if (found) return found;
        }
      }
    }
    return "";
  }

  function parseTurkishReceiptText(text, categories) {
    const raw = String(text || "");
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const kdvOrSkipLine = /\b(?:topkdv|top\s*kdv|kdv\s*toplam|kdv\s*tutari|kdv\s*matrah|para\s*ustu|indirim|iskonto|puan|sprzedaz\s*opodat\w*|ptu|suma\s*ptu|vat|podatek|reszta|rabat|opust|oszczedzasz|zaokraglenie|nip)\b/;

    const tier1 = []; // SUMA PLN, DO ZAPLATY, RAZEM PLN, GENEL TOPLAM, ODENECEK
    const tier2 = []; // SUMA, RAZEM, TOPLAM, TOP, TUTAR, KWOTA
    const tier3 = []; // KARTA, GOTOWKA, BLIK, KREDI KARTI, NAKIT, POS
    const tier4 = []; // *123,45 or 123,45 PLN/zł/TL/₺/€
    const fallbackNums = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const f = foldTR(line);

      if (kdvOrSkipLine.test(f)) continue;

      const lineNums = extractNumbersFromLine(line, false);
      const nextNums = (lineNums.length === 0 && i + 1 < lines.length && !kdvOrSkipLine.test(foldTR(lines[i + 1])))
        ? extractNumbersFromLine(lines[i + 1], true)
        : [];
      const candidateNums = lineNums.length > 0 ? lineNums : nextNums;

      if (/\b(?:suma\s*pln|do\s*zaplaty|razem\s*pln|razem\s*do\s*zaplaty|wartosc\s*brutto|kwota\s*do\s*zaplaty|genel\s*toplam|odenecek\s*tutar|odenecek|net\s*toplam|toplam\s*tutar)\b/.test(f)) {
        candidateNums.forEach((n) => tier1.push(n));
      } else if (/\b(?:suma|razem|kwota|naleznosc|toplam|top|tutar|yekun)\b/.test(f)) {
        candidateNums.forEach((n) => tier2.push(n));
      } else if (/\b(?:karta\s*platnicza|karta|gotowka|blik|platnosc|zaplacono|przelew|kredi\s*karti|k\.?\s*karti|kart|nakit|pos|odeme)\b/.test(f)) {
        candidateNums.forEach((n) => tier3.push(n));
      } else if (/[*₺€]|\b(?:pln|zł|zl|tl|try|eur)\b/i.test(line)) {
        const decNums = extractNumbersFromLine(line, true);
        decNums.forEach((n) => tier4.push(n));
      }

      const decFallback = extractNumbersFromLine(line, true);
      decFallback.forEach((n) => fallbackNums.push(n));
    }

    let amount = null;
    const pickBest = (arr) => (arr.length > 0 ? round2(Math.max.apply(null, arr)) : null);
    if (tier1.length > 0) amount = pickBest(tier1);
    else if (tier2.length > 0) amount = pickBest(tier2);
    else if (tier3.length > 0) amount = pickBest(tier3);
    else if (tier4.length > 0) amount = pickBest(tier4);
    else if (fallbackNums.length > 0) amount = pickBest(fallbackNums);

    const date = extractDateFromText(lines);
    const receiptNo = extractReceiptNoFromText(lines);
    const merchant = extractMerchantFromText(lines);
    const category = inferReceiptCategory(merchant, raw, categories);

    let suggestedNote = "";
    if (merchant && receiptNo) {
      suggestedNote = `${merchant} (Fiş #${receiptNo})`;
    } else if (merchant) {
      suggestedNote = merchant;
    } else if (receiptNo) {
      suggestedNote = `Fiş #${receiptNo}`;
    }

    return {
      amount,
      date,
      merchant,
      receiptNo,
      category,
      suggestedNote
    };
  }

  async function scanReceiptPhoto(fileOrDataUrl, onProgress, categories) {
    const notify = (status, progress) => {
      if (typeof onProgress === "function") {
        try {
          onProgress({ status: String(status || ""), progress: Number(progress) || 0 });
        } catch (_) {}
      }
    };

    let fingerprint = { dHash: "", sha256: "", dataUrl: "" };
    try {
      fingerprint = await computeImageFingerprint(fileOrDataUrl);
      notify("OCR motoru hazırlanıyor", 0.05);
      const Tesseract = await loadTesseractScript();
      notify("Fiş görüntüsü netleştiriliyor", 0.12);
      const canvas = await preprocessReceiptImage(fingerprint.dataUrl);
      const result = await Tesseract.recognize(canvas, "pol+tur+eng", {
        logger: (m) => {
          if (m && typeof m.progress === "number") {
            const scaled = 0.15 + m.progress * 0.85;
            notify(m.status || "Fiş okunuyor", Math.min(1, scaled));
          }
        }
      });

      const rawText = (result && result.data && result.data.text) ? String(result.data.text) : "";
      const availCats = Array.isArray(categories) && categories.length > 0
        ? categories
        : (loadLocalData().categories || DEFAULT_CATEGORIES);
      const parsed = parseTurkishReceiptText(rawText, availCats);

      return {
        ok: true,
        rawText,
        amount: parsed.amount,
        date: parsed.date,
        merchant: parsed.merchant,
        receiptNo: parsed.receiptNo,
        category: parsed.category,
        suggestedNote: parsed.suggestedNote,
        fingerprint
      };
    } catch (err) {
      return {
        ok: false,
        error: err && err.message ? err.message : String(err),
        rawText: "",
        amount: null,
        date: "",
        merchant: "",
        receiptNo: "",
        category: "",
        suggestedNote: "",
        fingerprint
      };
    }
  }

  function normReceiptNo(no) {
    const cleaned = foldTR(no).replace(/[^a-z0-9]/g, "");
    if (!cleaned) return "";
    return cleaned.replace(/^0+(?=\d)/, "");
  }

  function merchantsSimilar(a, b) {
    const clean = (s) => foldTR(s).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    const ca = clean(a);
    const cb = clean(b);
    if (ca.length < 3 || cb.length < 3) return false;
    if (ca === cb) return true;
    if (ca.includes(cb) || cb.includes(ca)) return true;
    const stopWords = new Set(["ltd", "sti", "tic", "san", "as", "sube", "subesi", "magaza", "fis", "market"]);
    const tokensA = ca.split(" ").filter((t) => t.length >= 3 && !stopWords.has(t));
    const tokensB = new Set(cb.split(" ").filter((t) => t.length >= 3 && !stopWords.has(t)));
    for (let i = 0; i < tokensA.length; i++) {
      if (tokensB.has(tokensA[i])) return true;
    }
    return false;
  }

  function findDuplicateReceipt(data, candidate, excludeTxId) {
    if (!candidate || typeof candidate !== "object") return null;
    const txs = data && Array.isArray(data.transactions) ? data.transactions : [];
    const candSha = String(candidate.sha256 || "").trim().toLowerCase();
    const candHash = String(candidate.dHash || "").trim().toLowerCase();
    const candNo = normReceiptNo(candidate.receiptNo);
    const candDate = String(candidate.date || "").slice(0, 10);
    const candAmount = round2(Math.abs(Number(candidate.amount) || 0));
    const candMerchant = String(candidate.merchant || "").trim();

    for (let i = 0; i < txs.length; i++) {
      const tx = txs[i];
      if (!tx || typeof tx !== "object") continue;
      if (excludeTxId && tx.id === excludeTxId) continue;

      const txSha = String(tx.receiptSha256 || "").trim().toLowerCase();
      const txHash = String(tx.receiptHash || "").trim().toLowerCase();
      const txNo = normReceiptNo(tx.receiptNo);
      const txDate = String(tx.date || "").slice(0, 10);
      const txAmount = round2(Math.abs(Number(tx.amount) || 0));
      const txMerchant = String(tx.receiptMerchant || tx.note || "").trim();

      // 1. Exact Match (SHA-256)
      if (txSha && candSha && txSha === candSha) {
        return {
          duplicate: true,
          reason: "Aynı fiş fotoğrafı daha önce yüklenmiş",
          existingTx: tx
        };
      }

      // 2. Visual Match (64-bit dHash Hamming Distance <= 6)
      if (txHash && candHash && hammingDistanceHex(txHash, candHash) <= 6) {
        return {
          duplicate: true,
          reason: "Bu fişin fotoğrafı daha önce yüklenmiş (görsel eşleşme)",
          existingTx: tx
        };
      }

      // 3. Receipt No Match (same receiptNo AND (same date OR same amount))
      if (txNo && candNo && txNo === candNo) {
        const sameDate = Boolean(txDate && candDate && txDate === candDate);
        const sameAmount = txAmount > 0 && candAmount > 0 && Math.abs(txAmount - candAmount) <= 0.01;
        if (sameDate || sameAmount) {
          return {
            duplicate: true,
            reason: "Aynı Fiş No daha önce kaydedilmiş",
            existingTx: tx
          };
        }
      }

      // 4. Same Receipt Different Angle Match (photo-backed tx + same date + same amount ±0.01 + similar merchant)
      const hasPhoto = Boolean(tx.photoUrl || tx.photoName || txHash || txSha);
      if (hasPhoto && candDate && candAmount > 0 && candMerchant) {
        const sameDate = txDate === candDate;
        const sameAmount = Math.abs(txAmount - candAmount) <= 0.01;
        if (sameDate && sameAmount && merchantsSimilar(txMerchant, candMerchant)) {
          return {
            duplicate: true,
            reason: "Aynı tarih, tutar ve işletmeye ait fiş zaten kayıtlı",
            existingTx: tx
          };
        }
      }
    }

    return null;
  }

  // Auto-configure Google Apps Script URL if opened via ?gas=... invite link
  applyGasParamFromUrl();

  global.KasaApp = {
    STORAGE_KEY,
    GOOGLE_URL_KEY,
    escapeHtml,
    formatCurrency,
    formatDateTR,
    formatDateTimeTR,
    generateId,
    getDefaultData,
    normalizeData,
    loadLocalData,
    saveLocalData,
    getGoogleScriptUrl,
    setGoogleScriptUrl,
    buildInviteLink,
    isLocalServerHost,
    syncFromRemote,
    pushToRemote,
    uploadPhoto,
    createMonthlyGoogleDoc,
    computeBalances,
    computeMonthlyReport,
    openWhatsApp,
    openGmail,
    playBeep,
    notifyBrowser,
    exportCSV,
    exportJSON,
    hammingDistanceHex,
    computeImageFingerprint,
    scanReceiptPhoto,
    parseTurkishReceiptText,
    findDuplicateReceipt
  };
})(window);
