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
    exportJSON
  };
})(window);
