/**
 * Ortak Kasa & Harcama Takip — Ana Takipçi (Yönetici) Paneli (yonetici.js)
 * window.KasaApp (shared.js) sözleşmesini kullanır.
 */
(function () {
  "use strict";

  const App = window.KasaApp;
  if (!App) {
    console.error("shared.js yüklenemedi (window.KasaApp eksik).");
    return;
  }

  const AUTH_KEY = "ortak_kasa_admin_auth";

  const TYPE_LABELS = {
    expense: "Gider",
    income: "Gelir",
    settlement: "Borç Ödemesi"
  };

  const POOL_LABELS = {
    shared: "Ortak Havuz",
    personal: "Kişisel"
  };

  const state = {
    data: App.loadLocalData(),
    syncMode: "offline",
    activeTab: "ledger",
    reportMonth: getTodayISO().slice(0, 7),
    filters: {
      search: "",
      personId: "",
      type: "",
      pool: "",
      category: "",
      month: ""
    },
    txPhotoFile: null,
    txPhotoUrl: "",
    txPhotoName: "",
    duplicateBlocked: false,
    duplicateInfo: null,
    txReceiptHash: "",
    txReceiptSha256: "",
    txReceiptNo: "",
    txReceiptMerchant: "",
    ocrToken: 0,
    isScanningOcr: false,
    chatParticipantId: "",
    chatPhotoFile: null,
    detailParticipantId: "",
    lastNotifTotal: -1,
    pollTimer: null
  };

  // --------------------------------------------------------------------------
  // Helpers
  // --------------------------------------------------------------------------
  function $(id) {
    return document.getElementById(id);
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function sanitizeHexColor(color) {
    const c = String(color || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#0F3D3E";
  }

  function sanitizePhotoUrl(url) {
    const u = String(url || "").trim();
    if (!u) return "";
    if (
      u.startsWith("data:image/") ||
      u.startsWith("/uploads/") ||
      u.startsWith("./") ||
      u.startsWith("https://") ||
      u.startsWith("http://")
    ) {
      return u;
    }
    return "";
  }

  function getInitials(name) {
    const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getPersonMap() {
    const map = {};
    (state.data.participants || []).forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }

  function showToast(message, type) {
    const container = $("toastContainer");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = "toast toast-" + (type || "info");
    toast.innerHTML = `<span>${App.escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s";
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  function openModal(id) {
    const el = $(id);
    if (el) el.classList.add("open");
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.remove("open");
  }

  function openDrawer() {
    renderNotificationDrawer();
    $("notifDrawerBackdrop").classList.add("open");
  }

  function closeDrawer() {
    $("notifDrawerBackdrop").classList.remove("open");
  }

  function openLightbox(url, caption) {
    const safeUrl = sanitizePhotoUrl(url);
    if (!safeUrl) return;
    $("lightboxImg").src = safeUrl;
    $("lightboxMeta").textContent = caption || "Fiş Fotoğrafı";
    $("lightboxBackdrop").classList.add("open");
  }

  function closeLightbox() {
    $("lightboxBackdrop").classList.remove("open");
    $("lightboxImg").src = "";
  }

  function setSyncPill(mode, textOverride) {
    const pill = $("syncStatusPill");
    const txt = $("syncStatusText");
    if (!pill || !txt) return;
    pill.className = "sync-pill";
    if (mode === "syncing") {
      pill.classList.add("is-syncing");
      txt.textContent = textOverride || "Eşitleniyor...";
    } else if (mode === "google") {
      pill.classList.add("is-cloud");
      txt.textContent = textOverride || "Google Docs & Sheets";
    } else if (mode === "local") {
      pill.classList.add("is-local");
      txt.textContent = textOverride || "Yerel Sunucu";
    } else {
      pill.classList.add("is-offline");
      txt.textContent = textOverride || "Çevrimdışı";
    }
  }

  async function persistAndSync(silent) {
    state.data = App.saveLocalData(state.data);
    renderAll();
    setSyncPill("syncing");
    try {
      const res = await App.pushToRemote(state.data);
      state.syncMode = res.mode || "offline";
      setSyncPill(state.syncMode);
      if (!silent && res.error && state.syncMode === "offline") {
        showToast("Yerel olarak kaydedildi (uzak eşitleme beklemede).", "warning");
      }
      return res;
    } catch (_) {
      state.syncMode = "offline";
      setSyncPill("offline");
      return { ok: true, mode: "offline" };
    }
  }

  async function refreshFromRemote(isBackground) {
    if (!isBackground) setSyncPill("syncing");
    try {
      const res = await App.syncFromRemote();
      if (res && res.data) {
        state.data = App.normalizeData(res.data);
        state.syncMode = res.mode || "offline";
        setSyncPill(state.syncMode);
        checkNewNotifications(isBackground);
        renderAll();
        if (!isBackground) {
          const modeName =
            state.syncMode === "google"
              ? "Google Sheets"
              : state.syncMode === "local"
              ? "Yerel Sunucu"
              : "Yerel Depolama";
          showToast("Veriler güncellendi (" + modeName + ").", "success");
        }
      }
    } catch (_) {
      state.syncMode = "offline";
      setSyncPill("offline");
    }
  }

  function checkNewNotifications(isBackground) {
    const balances = App.computeBalances(state.data);
    const total = (balances.totals.unseenTxCount || 0) + (balances.totals.unreadAdminMsgs || 0);
    if (isBackground && state.lastNotifTotal >= 0 && total > state.lastNotifTotal) {
      const diff = total - state.lastNotifTotal;
      App.playBeep("alert");
      App.notifyBrowser(
        state.data.appName || "Ortak Kasa",
        `${diff} yeni katılımcı bildirimi / fiş kaydı var.`
      );
      showToast(`${diff} yeni katılımcı bildirimi geldi!`, "warning");
    }
    state.lastNotifTotal = total;
  }

  // --------------------------------------------------------------------------
  // Auth Gate
  // --------------------------------------------------------------------------
  function isAuthenticated() {
    try {
      return (
        sessionStorage.getItem(AUTH_KEY) === "1" ||
        localStorage.getItem(AUTH_KEY) === "1"
      );
    } catch (_) {
      return false;
    }
  }

  function setAuthenticated(remember) {
    try {
      sessionStorage.setItem(AUTH_KEY, "1");
      if (remember) {
        localStorage.setItem(AUTH_KEY, "1");
      } else {
        localStorage.removeItem(AUTH_KEY);
      }
    } catch (_) {}
  }

  function clearAuthentication() {
    try {
      sessionStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(AUTH_KEY);
    } catch (_) {}
  }

  function showAuthGate() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
    $("authAppTitle").textContent = state.data.appName || "Ortak Kasa & Harcama Takip";
    $("adminApp").classList.add("hidden");
    $("adminAuthGate").classList.remove("hidden");
    $("adminPasswordInput").value = "";
    $("authError").classList.add("hidden");
    setTimeout(() => $("adminPasswordInput").focus(), 60);
  }

  function showMainApp() {
    $("adminAuthGate").classList.add("hidden");
    $("adminApp").classList.remove("hidden");
    pickInitialReportMonth();
    renderAll();
    if (!state.pollTimer) {
      state.pollTimer = setInterval(() => {
        if (!document.hidden && isAuthenticated()) {
          refreshFromRemote(true);
        }
      }, 35000);
    }
  }

  function pickInitialReportMonth() {
    const todayMonth = getTodayISO().slice(0, 7);
    const months = getAvailableMonths();
    if (months.includes(todayMonth)) {
      state.reportMonth = todayMonth;
    } else if (months.length > 0) {
      state.reportMonth = months[0];
    } else {
      state.reportMonth = todayMonth;
    }
    $("reportMonthInput").value = state.reportMonth;
  }

  function getAvailableMonths() {
    const set = new Set();
    (state.data.transactions || []).forEach((tx) => {
      if (tx.date && /^\d{4}-\d{2}/.test(tx.date)) {
        set.add(tx.date.slice(0, 7));
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }

  // --------------------------------------------------------------------------
  // Rendering: Header, KPIs, Badges
  // --------------------------------------------------------------------------
  function renderAll() {
    const balances = App.computeBalances(state.data);
    renderHeaderAndKpis(balances);
    populateFilterOptions();
    renderLedger();
    renderPeople(balances);
    renderReport();
    if ($("notifDrawerBackdrop").classList.contains("open")) {
      renderNotificationDrawer();
    }
    if ($("chatModalBackdrop").classList.contains("open") && state.chatParticipantId) {
      renderChatMessages(state.chatParticipantId);
    }
  }

  function renderHeaderAndKpis(balances) {
    const d = state.data;
    const t = balances.totals;

    $("headerAppName").textContent = d.appName || "Ortak Kasa & Harcama Takip";
    $("headerAdminName").textContent = (d.adminName || "Ana Takipçi") + " • Yönetici Paneli";

    $("kpiTotalIncome").textContent = App.formatCurrency(t.totalIncome, d.currency);
    $("kpiTotalExpense").textContent = App.formatCurrency(t.totalExpense, d.currency);
    $("kpiNetCash").textContent = App.formatCurrency(t.netCash, d.currency);
    $("kpiSharedPool").textContent = App.formatCurrency(t.sharedPoolTotal, d.currency);
    $("kpiTotalDebt").textContent = App.formatCurrency(t.totalDebt, d.currency);
    $("kpiDebtorCountBadge").textContent = `${t.debtorCount} Kişi`;

    const notifTotal = (t.unseenTxCount || 0) + (t.unreadAdminMsgs || 0);
    const notifBadge = $("notifBadgeCount");
    if (notifTotal > 0) {
      notifBadge.textContent = notifTotal > 99 ? "99+" : String(notifTotal);
      notifBadge.classList.remove("hidden");
    } else {
      notifBadge.classList.add("hidden");
    }

    const peopleUnread = t.unreadAdminMsgs || 0;
    const peopleBadge = $("tabPeopleUnreadBadge");
    if (peopleUnread > 0) {
      peopleBadge.textContent = String(peopleUnread);
      peopleBadge.classList.remove("hidden");
    } else {
      peopleBadge.classList.add("hidden");
    }
  }

  // --------------------------------------------------------------------------
  // Rendering: Notification Drawer
  // --------------------------------------------------------------------------
  function renderNotificationDrawer() {
    const container = $("notifList");
    const personMap = getPersonMap();

    const unseenTxs = (state.data.transactions || [])
      .filter((tx) => !tx.adminSeen)
      .sort((a, b) => (b.createdAt || b.date || "").localeCompare(a.createdAt || a.date || ""));

    const unreadMsgs = (state.data.privateMessages || [])
      .filter((m) => m.from === "participant" && !m.readByAdmin)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

    if (unseenTxs.length === 0 && unreadMsgs.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">✅</div>
          <p class="empty-state-title">Tüm bildirimler incelendi</p>
          <p>Yeni katılımcı fişi veya okunmamış özel mesaj bulunmuyor.</p>
        </div>
      `;
      return;
    }

    let html = "";

    unseenTxs.forEach((tx) => {
      const p = personMap[tx.personId];
      const pName = p ? p.name : "Katılımcı";
      const safePhoto = sanitizePhotoUrl(tx.photoUrl);
      const typeLabel = TYPE_LABELS[tx.type] || tx.type;
      const poolLabel = POOL_LABELS[tx.pool] || tx.pool;
      const caption = `${pName} • ${App.formatDateTR(tx.date)} • ${App.formatCurrency(tx.amount, state.data.currency)}`;

      html += `
        <div class="notif-item unread">
          <div class="flex items-center justify-between gap-2">
            <strong>${App.escapeHtml(pName)}</strong>
            <span class="badge ${tx.type === "income" ? "badge-income" : tx.type === "settlement" ? "badge-payment" : "badge-expense"}">
              ${App.escapeHtml(typeLabel)} • ${App.escapeHtml(poolLabel)}
            </span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span style="font-size:0.85rem;color:var(--text-secondary);">
              ${App.escapeHtml(tx.category || "Diğer")}${tx.note ? " — " + App.escapeHtml(tx.note) : ""}
            </span>
            <strong class="mono">${App.escapeHtml(App.formatCurrency(tx.amount, state.data.currency))}</strong>
          </div>
          ${
            safePhoto
              ? `<div class="flex items-center gap-2">
                  <img src="${App.escapeHtml(safePhoto)}" alt="Fiş" class="receipt-thumb" data-lightbox-url="${App.escapeHtml(safePhoto)}" data-lightbox-caption="${App.escapeHtml(caption)}">
                  <button type="button" class="btn btn-outline btn-sm" data-lightbox-url="${App.escapeHtml(safePhoto)}" data-lightbox-caption="${App.escapeHtml(caption)}">🔍 Fişi Büyüt</button>
                 </div>`
              : ""
          }
          <div class="flex items-center justify-between gap-2 mt-2">
            <span class="text-muted" style="font-size:0.75rem;">${App.escapeHtml(App.formatDateTimeTR(tx.createdAt || tx.date))}</span>
            <button type="button" class="btn btn-success btn-sm" data-mark-tx-seen="${App.escapeHtml(tx.id)}">✓ Görüldü</button>
          </div>
        </div>
      `;
    });

    unreadMsgs.forEach((msg) => {
      const p = personMap[msg.participantId];
      const pName = p ? p.name : "Katılımcı";
      const safePhoto = sanitizePhotoUrl(msg.photoUrl);

      html += `
        <div class="notif-item unread">
          <div class="flex items-center justify-between gap-2">
            <strong>💬 ${App.escapeHtml(pName)}</strong>
            <span class="badge badge-warning">Özel Mesaj</span>
          </div>
          <p style="margin:0;font-size:0.86rem;">${App.escapeHtml(msg.text || "(Fotoğraflı mesaj)")}</p>
          ${
            safePhoto
              ? `<img src="${App.escapeHtml(safePhoto)}" alt="Mesaj Fotoğrafı" class="receipt-thumb" data-lightbox-url="${App.escapeHtml(safePhoto)}" data-lightbox-caption="${App.escapeHtml(pName + " — Özel Mesaj")}">`
              : ""
          }
          <div class="flex items-center justify-between gap-2 mt-2">
            <span class="text-muted" style="font-size:0.75rem;">${App.escapeHtml(App.formatDateTimeTR(msg.createdAt))}</span>
            <div class="flex gap-1">
              <button type="button" class="btn btn-primary btn-sm" data-reply-msg="${App.escapeHtml(msg.participantId)}">Yanıtla</button>
              <button type="button" class="btn btn-secondary btn-sm" data-mark-msg-read="${App.escapeHtml(msg.id)}">Okundu</button>
            </div>
          </div>
        </div>
      `;
    });

    container.innerHTML = html;
  }

  // --------------------------------------------------------------------------
  // Rendering: Tab 1 — Ledger
  // --------------------------------------------------------------------------
  function populateFilterOptions() {
    const personSel = $("filterPerson");
    const catSel = $("filterCategory");
    const prevPerson = personSel.value;
    const prevCat = catSel.value;

    personSel.innerHTML =
      `<option value="">Tüm Kişiler</option>` +
      (state.data.participants || [])
        .map((p) => `<option value="${App.escapeHtml(p.id)}">${App.escapeHtml(p.name)}</option>`)
        .join("");
    personSel.value = prevPerson;

    catSel.innerHTML =
      `<option value="">Tüm Kategoriler</option>` +
      (state.data.categories || [])
        .map((c) => `<option value="${App.escapeHtml(c)}">${App.escapeHtml(c)}</option>`)
        .join("");
    catSel.value = prevCat;
  }

  function getFilteredTransactions() {
    const f = state.filters;
    const q = f.search.trim().toLowerCase();
    const personMap = getPersonMap();

    return (state.data.transactions || [])
      .filter((tx) => {
        if (f.personId && tx.personId !== f.personId && tx.recipientId !== f.personId) return false;
        if (f.type && tx.type !== f.type) return false;
        if (f.pool && tx.pool !== f.pool) return false;
        if (f.category && tx.category !== f.category) return false;
        if (f.month && !String(tx.date || "").startsWith(f.month)) return false;
        if (q) {
          const pName = (personMap[tx.personId] ? personMap[tx.personId].name : "").toLowerCase();
          const recName = (personMap[tx.recipientId] ? personMap[tx.recipientId].name : "").toLowerCase();
          const hay = `${tx.note || ""} ${tx.category || ""} ${pName} ${recName} ${tx.date || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));
  }

  function renderLedger() {
    const list = getFilteredTransactions();
    const personMap = getPersonMap();
    const tbody = $("ledgerTableBody");
    const mobileList = $("ledgerMobileList");
    const emptyEl = $("ledgerEmptyState");

    let fIncome = 0;
    let fExpense = 0;
    let fSettlement = 0;

    list.forEach((tx) => {
      if (tx.type === "income") fIncome += tx.amount;
      else if (tx.type === "settlement") fSettlement += tx.amount;
      else fExpense += tx.amount;
    });

    $("ledgerCountText").textContent = `${list.length} işlem listeleniyor`;
    $("ledgerFilteredTotals").innerHTML = `
      <span class="text-income fw-600 mono">Gelir: ${App.escapeHtml(App.formatCurrency(fIncome, state.data.currency))}</span>
      <span class="text-expense fw-600 mono">Gider: ${App.escapeHtml(App.formatCurrency(fExpense, state.data.currency))}</span>
      ${fSettlement > 0 ? `<span class="text-primary fw-600 mono">Ödeme: ${App.escapeHtml(App.formatCurrency(fSettlement, state.data.currency))}</span>` : ""}
    `;

    if (list.length === 0) {
      tbody.innerHTML = "";
      mobileList.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");

    let tableHtml = "";
    let mobileHtml = "";

    list.forEach((tx) => {
      const p = personMap[tx.personId];
      const pName = p ? p.name : "Bilinmeyen";
      const rec = tx.recipientId ? personMap[tx.recipientId] : null;
      const safePhoto = sanitizePhotoUrl(tx.photoUrl);

      const typeBadgeClass =
        tx.type === "income" ? "badge-income" : tx.type === "settlement" ? "badge-payment" : "badge-expense";
      const poolBadgeClass = tx.pool === "shared" ? "badge-pool" : "badge-personal";
      const amountClass =
        tx.type === "income" ? "text-income" : tx.type === "settlement" ? "text-primary" : "text-expense";
      const sign = tx.type === "income" ? "+" : tx.type === "expense" ? "-" : "";

      const splitInfo =
        tx.type === "expense" && tx.pool === "shared"
          ? `<div class="text-muted" style="font-size:0.74rem;">Paylaşım: ${
              tx.splitWith && tx.splitWith.length > 0
                ? App.escapeHtml(tx.splitWith.map((id) => (personMap[id] ? personMap[id].name.split(" ")[0] : id)).join(", "))
                : "Tüm aktif katılımcılar"
            }</div>`
          : "";

      const recInfo = rec
        ? `<div class="text-muted" style="font-size:0.74rem;">Alıcı: ${App.escapeHtml(rec.name)}</div>`
        : "";

      const unseenBadge = !tx.adminSeen
        ? `<span class="badge badge-warning" title="Yeni katılımcı bildirimi">Yeni</span>`
        : "";

      const caption = `${pName} • ${App.formatDateTR(tx.date)} • ${tx.category} • ${App.formatCurrency(tx.amount, state.data.currency)}`;

      const photoCell = safePhoto
        ? `<img src="${App.escapeHtml(safePhoto)}" alt="Fiş" class="receipt-thumb" data-lightbox-url="${App.escapeHtml(safePhoto)}" data-lightbox-caption="${App.escapeHtml(caption)}">`
        : `<span class="text-muted" style="font-size:0.78rem;">—</span>`;

      tableHtml += `
        <tr>
          <td class="mono" style="white-space:nowrap;">${App.escapeHtml(App.formatDateTR(tx.date))}</td>
          <td>
            <div class="fw-600">${App.escapeHtml(pName)} ${unseenBadge}</div>
            ${recInfo}
          </td>
          <td>
            <div class="flex flex-wrap gap-1">
              <span class="badge ${typeBadgeClass}">${App.escapeHtml(TYPE_LABELS[tx.type] || tx.type)}</span>
              <span class="badge ${poolBadgeClass}">${App.escapeHtml(POOL_LABELS[tx.pool] || tx.pool)}</span>
            </div>
          </td>
          <td>
            <div class="fw-600">${App.escapeHtml(tx.category || "Diğer")}</div>
            ${tx.note ? `<div class="text-muted" style="font-size:0.8rem;">${App.escapeHtml(tx.note)}</div>` : ""}
            ${splitInfo}
          </td>
          <td>${photoCell}</td>
          <td class="text-right mono fw-700 ${amountClass}" style="white-space:nowrap;">
            ${sign}${App.escapeHtml(App.formatCurrency(tx.amount, state.data.currency))}
          </td>
          <td class="text-right no-print" style="white-space:nowrap;">
            ${
              !tx.adminSeen
                ? `<button type="button" class="btn btn-success btn-sm" data-mark-tx-seen="${App.escapeHtml(tx.id)}" title="Görüldü İşaretle">✓</button>`
                : ""
            }
            <button type="button" class="btn btn-secondary btn-sm" data-edit-tx="${App.escapeHtml(tx.id)}">Düzenle</button>
            <button type="button" class="btn btn-danger-soft btn-sm" data-delete-tx="${App.escapeHtml(tx.id)}">Sil</button>
          </td>
        </tr>
      `;

      mobileHtml += `
        <article class="tx-mobile-card">
          <div class="tx-mobile-top">
            <div>
              <div class="fw-700">${App.escapeHtml(tx.category || "Diğer")} ${unseenBadge}</div>
              <div class="tx-mobile-meta">
                <span>${App.escapeHtml(pName)}</span> •
                <span class="mono">${App.escapeHtml(App.formatDateTR(tx.date))}</span>
              </div>
            </div>
            <div class="mono fw-700 ${amountClass}" style="font-size:1rem;">
              ${sign}${App.escapeHtml(App.formatCurrency(tx.amount, state.data.currency))}
            </div>
          </div>
          <div class="flex items-center gap-1 flex-wrap">
            <span class="badge ${typeBadgeClass}">${App.escapeHtml(TYPE_LABELS[tx.type] || tx.type)}</span>
            <span class="badge ${poolBadgeClass}">${App.escapeHtml(POOL_LABELS[tx.pool] || tx.pool)}</span>
          </div>
          ${tx.note ? `<div style="font-size:0.84rem;color:var(--text-secondary);">${App.escapeHtml(tx.note)}</div>` : ""}
          ${recInfo}
          ${splitInfo}
          <div class="flex items-center justify-between gap-2 mt-2">
            <div>${safePhoto ? photoCell : ""}</div>
            <div class="flex gap-1 no-print">
              ${
                !tx.adminSeen
                  ? `<button type="button" class="btn btn-success btn-sm" data-mark-tx-seen="${App.escapeHtml(tx.id)}">Görüldü</button>`
                  : ""
              }
              <button type="button" class="btn btn-secondary btn-sm" data-edit-tx="${App.escapeHtml(tx.id)}">Düzenle</button>
              <button type="button" class="btn btn-danger-soft btn-sm" data-delete-tx="${App.escapeHtml(tx.id)}">Sil</button>
            </div>
          </div>
        </article>
      `;
    });

    tbody.innerHTML = tableHtml;
    mobileList.innerHTML = mobileHtml;
  }

  // --------------------------------------------------------------------------
  // Rendering: Tab 2 — People Debt & Girdi-Çıktı
  // --------------------------------------------------------------------------
  function renderPeople(balances) {
    const grid = $("personCardsGrid");
    const emptyEl = $("peopleEmptyState");
    const list = balances.list || [];

    if (list.length === 0) {
      grid.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");

    grid.innerHTML = list
      .map((p) => {
        let statusBadge = `<span class="badge badge-neutral">Dengede</span>`;
        if (p.debtAmount > 0) {
          statusBadge = `<span class="badge badge-debt">Borçlu: ${App.escapeHtml(App.formatCurrency(p.debtAmount, state.data.currency))}</span>`;
        } else if (p.creditAmount > 0) {
          statusBadge = `<span class="badge badge-credit">Alacaklı: ${App.escapeHtml(App.formatCurrency(p.creditAmount, state.data.currency))}</span>`;
        }

        const contactBits = p.phone || "";
        const unreadTag =
          p.unreadFromParticipant > 0
            ? ` <span class="tab-badge" style="margin-left:4px;">${p.unreadFromParticipant}</span>`
            : "";

        return `
          <article class="person-card">
            <div class="person-card-head">
              <div class="person-identity">
                <div class="person-avatar" style="background:${sanitizeHexColor(p.color)}1A;color:${sanitizeHexColor(p.color)};">
                  ${App.escapeHtml(getInitials(p.name))}
                </div>
                <div>
                  <div class="person-name">${App.escapeHtml(p.name)}</div>
                  <div class="person-contact">${App.escapeHtml(contactBits || "İletişim bilgisi yok")}</div>
                </div>
              </div>
              ${statusBadge}
            </div>

            <div class="person-stats">
              <div>
                <div class="person-stat-label">Toplam Girdi</div>
                <div class="person-stat-value text-income">${App.escapeHtml(App.formatCurrency(p.totalIn, state.data.currency))}</div>
              </div>
              <div>
                <div class="person-stat-label">Toplam Çıktı</div>
                <div class="person-stat-value text-expense">${App.escapeHtml(App.formatCurrency(p.totalOut, state.data.currency))}</div>
              </div>
              <div>
                <div class="person-stat-label">Ortak Havuz Payı</div>
                <div class="person-stat-value">${App.escapeHtml(App.formatCurrency(p.sharedShare, state.data.currency))}</div>
              </div>
              <div>
                <div class="person-stat-label">İşlem Sayısı</div>
                <div class="person-stat-value">${p.txCount} kayıt</div>
              </div>
            </div>

            <div class="person-actions no-print">
              <button type="button" class="btn btn-secondary btn-sm" data-person-detail="${App.escapeHtml(p.id)}">
                📋 Detay / Ekstre
              </button>
              <button type="button" class="btn btn-outline btn-sm" data-person-settle="${App.escapeHtml(p.id)}">
                💳 Borç Kapat
              </button>
              <button type="button" class="btn btn-primary btn-sm" data-person-chat="${App.escapeHtml(p.id)}">
                💬 Özelden Yaz${unreadTag}
              </button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // --------------------------------------------------------------------------
  // Rendering: Tab 3 — Monthly Report
  // --------------------------------------------------------------------------
  function renderReport() {
    const report = App.computeMonthlyReport(state.data, state.reportMonth);
    const cur = state.data.currency;

    $("reportMonthSubtitle").textContent = `${report.monthLabel} dönemi özet, kategori dağılımı ve kişi tablosu (${report.kpis.txCount} işlem).`;
    $("reportMonthInput").value = report.month;

    // Quick months pills
    const months = getAvailableMonths();
    const pillsWrap = $("reportQuickMonths");
    if (months.length > 0) {
      pillsWrap.innerHTML = months
        .slice(0, 8)
        .map((m) => {
          const r = App.computeMonthlyReport(state.data, m);
          const sel = m === report.month ? "selected" : "";
          return `<button type="button" class="chip ${sel}" data-report-month="${App.escapeHtml(m)}">${App.escapeHtml(r.monthLabel)}</button>`;
        })
        .join("");
    } else {
      pillsWrap.innerHTML = "";
    }

    // Monthly KPIs
    $("reportKpiGrid").innerHTML = `
      <article class="kpi-card is-income">
        <div class="kpi-label">Aylık Gelir</div>
        <div class="kpi-value text-income">${App.escapeHtml(App.formatCurrency(report.kpis.totalIncome, cur))}</div>
      </article>
      <article class="kpi-card is-expense">
        <div class="kpi-label">Aylık Gider</div>
        <div class="kpi-value text-expense">${App.escapeHtml(App.formatCurrency(report.kpis.totalExpense, cur))}</div>
      </article>
      <article class="kpi-card is-primary">
        <div class="kpi-label">Aylık Net</div>
        <div class="kpi-value">${App.escapeHtml(App.formatCurrency(report.kpis.netCash, cur))}</div>
      </article>
      <article class="kpi-card is-pool">
        <div class="kpi-label">Ortak Havuz</div>
        <div class="kpi-value">${App.escapeHtml(App.formatCurrency(report.kpis.sharedPoolTotal, cur))}</div>
      </article>
    `;

    // Category Horizontal Bar Chart
    const catWrap = $("reportCategoryChart");
    const expenseCats = report.byCategory.filter((c) => c.expense > 0);
    if (expenseCats.length === 0) {
      catWrap.innerHTML = `<div class="empty-state" style="padding:20px;"><p>Bu ayda gider kaydı bulunmuyor.</p></div>`;
    } else {
      const maxVal = Math.max(...expenseCats.map((c) => c.expense), 1);
      catWrap.innerHTML = expenseCats
        .map((c) => {
          const widthPct = Math.max(4, Math.round((c.expense / maxVal) * 100));
          return `
            <div class="bar-chart-row">
              <div class="bar-chart-head">
                <span class="bar-chart-label">${App.escapeHtml(c.category)} <span class="text-muted" style="font-weight:500;font-size:0.78rem;">(${c.count} işlem • %${c.sharePct})</span></span>
                <span class="bar-chart-value">${App.escapeHtml(App.formatCurrency(c.expense, cur))}</span>
              </div>
              <div class="bar-chart-track">
                <div class="bar-chart-fill is-expense" style="width:${widthPct}%;"></div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    // Per-person monthly summary
    const personTbody = $("reportPersonTableBody");
    if (report.byPerson.length === 0) {
      personTbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted">Katılımcı yok</td></tr>`;
    } else {
      personTbody.innerHTML = report.byPerson
        .map((p) => {
          const netCls = p.netBalance > 0 ? "text-income" : p.netBalance < 0 ? "text-expense" : "text-muted";
          const netLabel =
            p.netBalance > 0
              ? "+" + App.formatCurrency(p.netBalance, cur) + " (Alacaklı)"
              : p.netBalance < 0
              ? "-" + App.formatCurrency(Math.abs(p.netBalance), cur) + " (Borçlu)"
              : App.formatCurrency(0, cur);
          return `
            <tr>
              <td class="fw-600">${App.escapeHtml(p.name)}</td>
              <td class="text-right mono text-income">${App.escapeHtml(App.formatCurrency(p.totalIn, cur))}</td>
              <td class="text-right mono text-expense">${App.escapeHtml(App.formatCurrency(p.totalOut, cur))}</td>
              <td class="text-right mono">${App.escapeHtml(App.formatCurrency(p.sharedShare, cur))}</td>
              <td class="text-right mono fw-700 ${netCls}">${App.escapeHtml(netLabel)}</td>
              <td class="text-center mono">${p.txCount}</td>
            </tr>
          `;
        })
        .join("");
    }

    // Daily breakdown
    const dailyTbody = $("reportDailyTableBody");
    if (report.byDay.length === 0) {
      dailyTbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted">Bu ayda işlem kaydı bulunmuyor.</td></tr>`;
    } else {
      dailyTbody.innerHTML = report.byDay
        .map((day) => {
          const netCls = day.net > 0 ? "text-income" : day.net < 0 ? "text-expense" : "text-muted";
          return `
            <tr>
              <td class="mono fw-600">${App.escapeHtml(day.dateLabel)}</td>
              <td class="text-center mono">${day.count}</td>
              <td class="text-right mono text-income">${App.escapeHtml(App.formatCurrency(day.income, cur))}</td>
              <td class="text-right mono text-expense">${App.escapeHtml(App.formatCurrency(day.expense, cur))}</td>
              <td class="text-right mono text-primary">${App.escapeHtml(App.formatCurrency(day.settlement, cur))}</td>
              <td class="text-right mono fw-700 ${netCls}">${App.escapeHtml(App.formatCurrency(day.net, cur))}</td>
            </tr>
          `;
        })
        .join("");
    }
  }

  // --------------------------------------------------------------------------
  // Modal 1: Add / Edit Transaction
  // --------------------------------------------------------------------------
  function populateTxModalSelects() {
    const participants = state.data.participants || [];
    $("txPerson").innerHTML = participants
      .map((p) => `<option value="${App.escapeHtml(p.id)}">${App.escapeHtml(p.name)}</option>`)
      .join("");

    $("txRecipient").innerHTML =
      `<option value="">Ortak Kasa (Belirli bir kişi yok)</option>` +
      participants
        .map((p) => `<option value="${App.escapeHtml(p.id)}">${App.escapeHtml(p.name)}</option>`)
        .join("");

    $("txCategory").innerHTML = (state.data.categories || [])
      .map((c) => `<option value="${App.escapeHtml(c)}">${App.escapeHtml(c)}</option>`)
      .join("");
  }

  function renderSplitChips(selectedIds) {
    const selSet = new Set(selectedIds || []);
    const active = (state.data.participants || []).filter((p) => p.active !== false);
    const list = active.length > 0 ? active : state.data.participants || [];

    $("txSplitChips").innerHTML = list
      .map((p) => {
        const isSel = selSet.has(p.id) ? "selected" : "";
        return `<button type="button" class="chip ${isSel}" data-split-id="${App.escapeHtml(p.id)}">${App.escapeHtml(p.name)}</button>`;
      })
      .join("");
  }

  function updateTxFormVisibility() {
    const type = $("txType").value;
    const pool = $("txPool").value;

    $("txRecipientWrap").classList.toggle("hidden", type !== "settlement");
    $("txPoolWrap").classList.toggle("hidden", type === "settlement");
    $("txSplitWrap").classList.toggle("hidden", !(type === "expense" && pool === "shared"));
  }

  // --------------------------------------------------------------------------
  // Receipt OCR Auto-Fill & Duplicate Blocker (Admin Modal)
  // --------------------------------------------------------------------------
  function parseOcrProgress(p, msg) {
    let pct = 0;
    let label = "";
    if (typeof p === "object" && p !== null) {
      const raw = typeof p.progress === "number" ? p.progress : (typeof p.pct === "number" ? p.pct : 0);
      pct = raw > 0 && raw <= 1 ? Math.round(raw * 100) : Math.round(raw);
      label = p.label || p.message || p.status || "";
    } else if (typeof p === "number") {
      pct = p > 0 && p <= 1 ? Math.round(p * 100) : Math.round(p);
      label = typeof msg === "string" ? msg : "";
    }
    pct = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
    return { pct, label };
  }

  function resetTxOcrState() {
    state.ocrToken += 1;
    state.duplicateBlocked = false;
    state.duplicateInfo = null;
    state.txReceiptHash = "";
    state.txReceiptSha256 = "";
    state.txReceiptNo = "";
    state.txReceiptMerchant = "";
    state.isScanningOcr = false;

    const actionsEl = $("txOcrActions");
    const rescanBtn = $("txRescanBtn");
    const statusEl = $("txOcrStatus");
    const dupEl = $("txDuplicateAlert");
    const saveBtn = $("btnSaveTx");

    if (actionsEl) actionsEl.classList.add("hidden");
    if (rescanBtn) rescanBtn.disabled = false;
    if (statusEl) {
      statusEl.className = "ocr-status-box hidden";
      statusEl.innerHTML = "";
    }
    if (dupEl) {
      dupEl.className = "ocr-status-box is-duplicate hidden";
      dupEl.innerHTML = "";
    }
    if (saveBtn) saveBtn.disabled = false;
  }

  function setTxOcrStatus(modeClass, html) {
    const dupEl = $("txDuplicateAlert");
    const statusEl = $("txOcrStatus");
    if (dupEl) dupEl.classList.add("hidden");
    if (!statusEl) return;
    statusEl.className = "ocr-status-box " + modeClass;
    statusEl.innerHTML = html;
  }

  function showTxDuplicateAlert(dup) {
    state.duplicateBlocked = true;
    state.duplicateInfo = dup || { duplicate: true, reason: "Bu fiş daha önce yüklenmiş." };

    const statusEl = $("txOcrStatus");
    const dupEl = $("txDuplicateAlert");
    const saveBtn = $("btnSaveTx");
    if (statusEl) statusEl.classList.add("hidden");

    if (dupEl) {
      const existing = (dup && dup.existingTx) || null;
      const personMap = getPersonMap();
      const reasonText = (dup && dup.reason) || "Bu fiş daha önce sisteme yüklenmiş.";
      let detailsHtml = "";

      if (existing) {
        const pName = (personMap[existing.personId] && personMap[existing.personId].name) || "Bilinmeyen";
        const dateStr = existing.date ? App.formatDateTR(existing.date) : "—";
        const amountStr = App.formatCurrency(existing.amount || 0, state.data.currency);
        const noteStr = existing.note || existing.category || "—";
        detailsHtml = `
          <div class="ocr-duplicate-details">
            <div><strong>Önceki Kayıt Tarihi:</strong> <span class="mono">${App.escapeHtml(dateStr)}</span></div>
            <div><strong>Tutar:</strong> <span class="mono fw-700">${App.escapeHtml(amountStr)}</span></div>
            <div><strong>Ekleyen Kişi:</strong> ${App.escapeHtml(pName)}</div>
            <div><strong>Açıklama:</strong> ${App.escapeHtml(noteStr)}</div>
          </div>
        `;
      }

      dupEl.className = "ocr-status-box is-duplicate";
      dupEl.innerHTML = `
        <div class="ocr-status-title">🚫 Mükerrer Fiş Engellendi!</div>
        <div class="ocr-status-meta">${App.escapeHtml(reasonText)}</div>
        ${detailsHtml}
        <div class="ocr-status-meta"><strong>Kayıt engellendi:</strong> Aynı fiş ikinci kez eklenemez. Farklı bir fiş seçin veya fotoğrafı kaldırın.</div>
      `;
    }
    if (saveBtn) saveBtn.disabled = true;
  }

  function selectMatchingTxCategory(catName) {
    if (!catName) return false;
    const sel = $("txCategory");
    if (!sel) return false;
    const target = String(catName).trim();
    const targetLower = target.toLocaleLowerCase("tr-TR");
    const opts = Array.from(sel.options);
    const exact = opts.find((o) => o.value === target);
    if (exact) {
      sel.value = exact.value;
      return true;
    }
    const fuzzy = opts.find((o) => o.value.toLocaleLowerCase("tr-TR") === targetLower);
    if (fuzzy) {
      sel.value = fuzzy.value;
      return true;
    }
    return false;
  }

  async function runAdminReceiptFingerprintAndOcr(file) {
    if (!file) return;
    const token = ++state.ocrToken;
    const editingTxId = ($("txId").value || "").trim() || null;

    state.duplicateBlocked = false;
    state.duplicateInfo = null;
    state.txReceiptHash = "";
    state.txReceiptSha256 = "";
    state.txReceiptNo = "";
    state.txReceiptMerchant = "";
    state.isScanningOcr = true;

    const saveBtn = $("btnSaveTx");
    const actionsEl = $("txOcrActions");
    const rescanBtn = $("txRescanBtn");
    const dupEl = $("txDuplicateAlert");

    if (saveBtn) saveBtn.disabled = false;
    if (dupEl) dupEl.classList.add("hidden");
    if (actionsEl) actionsEl.classList.remove("hidden");
    if (rescanBtn) rescanBtn.disabled = true;

    try {
      // Step 1: Immediate Fingerprint & Layer 1 Duplicate Check
      if (typeof App.computeImageFingerprint === "function") {
        setTxOcrStatus(
          "is-scanning",
          `<div class="ocr-status-title">🔍 Fiş parmak izi kontrol ediliyor...</div>
           <div class="ocr-progress-track"><div class="ocr-progress-fill" style="width:12%;"></div></div>`
        );
        const fp = await App.computeImageFingerprint(file);
        if (token !== state.ocrToken) return;

        if (fp) {
          state.txReceiptHash = fp.dHash || "";
          state.txReceiptSha256 = fp.sha256 || "";
        }

        if (typeof App.findDuplicateReceipt === "function") {
          const dup1 = App.findDuplicateReceipt(
            state.data,
            { dHash: state.txReceiptHash, sha256: state.txReceiptSha256 },
            editingTxId
          );
          if (dup1 && dup1.duplicate) {
            showTxDuplicateAlert(dup1);
            showToast("Mükerrer fiş engellendi! Bu fiş daha önce yüklenmiş.", "error");
            return;
          }
        }
      }

      // Step 2: Automatic OCR Scan
      if (typeof App.scanReceiptPhoto !== "function") {
        setTxOcrStatus("is-warn", `<div class="ocr-status-title">ℹ️ Otomatik fiş okuma şu an kullanılamıyor.</div>`);
        return;
      }

      setTxOcrStatus(
        "is-scanning",
        `<div class="ocr-status-title">🔍 Fiş okunuyor... %0</div>
         <div class="ocr-progress-track"><div class="ocr-progress-fill" style="width:5%;"></div></div>`
      );

      const res = await App.scanReceiptPhoto(file, (p, msg) => {
        if (token !== state.ocrToken) return;
        const { pct } = parseOcrProgress(p, msg);
        setTxOcrStatus(
          "is-scanning",
          `<div class="ocr-status-title">🔍 Fiş okunuyor... %${pct}</div>
           <div class="ocr-progress-track"><div class="ocr-progress-fill" style="width:${Math.max(6, pct)}%;"></div></div>`
        );
      });

      if (token !== state.ocrToken) return;

      if (res && res.fingerprint) {
        if (!state.txReceiptHash && res.fingerprint.dHash) state.txReceiptHash = res.fingerprint.dHash;
        if (!state.txReceiptSha256 && res.fingerprint.sha256) state.txReceiptSha256 = res.fingerprint.sha256;
      }

      if (res) {
        state.txReceiptNo = res.receiptNo || "";
        state.txReceiptMerchant = res.merchant || "";

        // Auto-fill form fields (admin can still review/adjust)
        if (res.amount && Number(res.amount) > 0) {
          $("txAmount").value = Number(res.amount).toFixed(2);
        }
        if (res.date && /^\d{4}-\d{2}-\d{2}$/.test(res.date)) {
          $("txDate").value = res.date;
        }
        if (res.category) {
          selectMatchingTxCategory(res.category);
        }
        const autoNote =
          (res.suggestedNote && String(res.suggestedNote).trim()) ||
          [res.merchant, res.receiptNo ? `(Fiş #${res.receiptNo})` : ""].filter(Boolean).join(" ").trim();
        if (autoNote) {
          $("txNote").value = autoNote;
        }
      }

      // Step 3: Layer 2 Duplicate Check (Fiş No / Date+Amount+Merchant)
      if (typeof App.findDuplicateReceipt === "function") {
        const candidate = {
          dHash: state.txReceiptHash,
          sha256: state.txReceiptSha256,
          receiptNo: state.txReceiptNo,
          amount: (res && Number(res.amount)) || parseFloat(String($("txAmount").value || "").replace(",", ".")) || 0,
          date: (res && res.date) || $("txDate").value || "",
          merchant: state.txReceiptMerchant
        };
        const dup2 = App.findDuplicateReceipt(state.data, candidate, editingTxId);
        if (dup2 && dup2.duplicate) {
          showTxDuplicateAlert(dup2);
          showToast("Mükerrer fiş tespit edildi ve engellendi!", "error");
          return;
        }
      }

      // Step 4: Crisp Summary Badge
      const summaryParts = [];
      if (res && res.amount > 0) {
        summaryParts.push(App.formatCurrency(res.amount, state.data.currency));
      }
      if (res && res.date) {
        summaryParts.push(App.formatDateTR(res.date));
      }
      if (res && res.merchant && res.receiptNo) {
        summaryParts.push(`${res.merchant} (Fiş #${res.receiptNo})`);
      } else if (res && res.merchant) {
        summaryParts.push(res.merchant);
      } else if (res && res.receiptNo) {
        summaryParts.push(`Fiş #${res.receiptNo}`);
      }

      if (res && res.ok && summaryParts.length > 0) {
        setTxOcrStatus(
          "is-success",
          `<div class="ocr-status-title">✅ Fiş okundu: ${App.escapeHtml(summaryParts.join(" · "))}</div>
           <div class="ocr-status-meta">Bilgiler otomatik dolduruldu; kaydetmeden önce düzenleyebilirsiniz.</div>`
        );
      } else {
        setTxOcrStatus(
          "is-warn",
          `<div class="ocr-status-title">⚠️ Fişten otomatik bilgi okunamadı</div>
           <div class="ocr-status-meta">Tutar, tarih ve açıklamayı elle girebilir veya "Fişi Tekrar Oku" deneyebilirsiniz.</div>`
        );
      }
    } catch (err) {
      if (token !== state.ocrToken) return;
      setTxOcrStatus(
        "is-warn",
        `<div class="ocr-status-title">⚠️ Fiş okunurken sorun oluştu</div>
         <div class="ocr-status-meta">${App.escapeHtml((err && err.message) || "Bilgileri elle girebilirsiniz.")}</div>`
      );
    } finally {
      if (token === state.ocrToken) {
        state.isScanningOcr = false;
        if (rescanBtn) rescanBtn.disabled = false;
      }
    }
  }

  function openTxModal(options) {
    const opts = options || {};
    populateTxModalSelects();
    state.txPhotoFile = null;
    state.txPhotoUrl = "";
    state.txPhotoName = "";
    resetTxOcrState();
    $("txPhotoInput").value = "";
    if ($("txPhotoCameraInput")) $("txPhotoCameraInput").value = "";

    const activeIds = (state.data.participants || []).filter((p) => p.active !== false).map((p) => p.id);

    if (opts.tx) {
      const tx = opts.tx;
      $("txModalTitle").textContent = "İşlemi Düzenle";
      $("txId").value = tx.id;
      $("txAmount").value = tx.amount;
      $("txDate").value = tx.date || getTodayISO();
      $("txType").value = tx.type || "expense";
      $("txPerson").value = tx.personId || (activeIds[0] || "");
      $("txRecipient").value = tx.recipientId || "";
      $("txPool").value = tx.pool || "shared";
      $("txCategory").value = tx.category || (state.data.categories[0] || "Diğer");
      $("txNote").value = tx.note || "";
      renderSplitChips(tx.splitWith && tx.splitWith.length > 0 ? tx.splitWith : activeIds);

      const safePhoto = sanitizePhotoUrl(tx.photoUrl);
      if (safePhoto) {
        state.txPhotoUrl = safePhoto;
        state.txPhotoName = tx.photoName || "";
        state.txReceiptHash = tx.receiptHash || "";
        state.txReceiptSha256 = tx.receiptSha256 || "";
        state.txReceiptNo = tx.receiptNo || "";
        state.txReceiptMerchant = tx.receiptMerchant || "";
        $("txPhotoPreviewImg").src = safePhoto;
        $("txPhotoPreviewWrap").classList.remove("hidden");
      } else {
        $("txPhotoPreviewWrap").classList.add("hidden");
      }
    } else {
      $("txModalTitle").textContent = opts.title || "Yeni İşlem / Fotoğraf Ekle";
      $("txId").value = "";
      $("txAmount").value = opts.amount || "";
      $("txDate").value = getTodayISO();
      $("txType").value = opts.type || "expense";
      $("txPerson").value = opts.personId || (activeIds[0] || "");
      $("txRecipient").value = opts.recipientId || "";
      $("txPool").value = opts.pool || "shared";
      $("txCategory").value = opts.category || (state.data.categories[0] || "Diğer");
      $("txNote").value = opts.note || "";
      renderSplitChips(activeIds);
      $("txPhotoPreviewWrap").classList.add("hidden");
    }

    updateTxFormVisibility();
    openModal("txModalBackdrop");
  }

  async function handleSaveTransaction(e) {
    e.preventDefault();
    const btn = $("btnSaveTx");

    // Hard Duplicate Guard #1: Check blocked flag
    if (state.duplicateBlocked) {
      showTxDuplicateAlert(state.duplicateInfo);
      showToast("Mükerrer fiş kaydedilemez! Lütfen farklı bir fiş seçin veya fotoğrafı kaldırın.", "error");
      return;
    }

    const amount = parseFloat($("txAmount").value);
    if (!amount || amount <= 0) {
      showToast("Geçerli bir tutar girin.", "error");
      return;
    }

    const id = $("txId").value.trim();
    const editingTxId = id || null;
    const dateVal = $("txDate").value || getTodayISO();

    btn.disabled = true;
    btn.textContent = "Kaydediliyor...";

    try {
      // Hard Duplicate Guard #2: Re-verify fingerprint & duplicate check before saving
      if (state.txPhotoFile) {
        if (!state.txReceiptHash && !state.txReceiptSha256 && typeof App.computeImageFingerprint === "function") {
          const fp = await App.computeImageFingerprint(state.txPhotoFile);
          if (fp) {
            state.txReceiptHash = fp.dHash || "";
            state.txReceiptSha256 = fp.sha256 || "";
          }
        }
        if (typeof App.findDuplicateReceipt === "function") {
          const dupCheck = App.findDuplicateReceipt(
            state.data,
            {
              dHash: state.txReceiptHash,
              sha256: state.txReceiptSha256,
              receiptNo: state.txReceiptNo,
              amount,
              date: dateVal,
              merchant: state.txReceiptMerchant
            },
            editingTxId
          );
          if (dupCheck && dupCheck.duplicate) {
            showTxDuplicateAlert(dupCheck);
            showToast("Mükerrer fiş engellendi! Kayıt yapılmadı.", "error");
            return;
          }
        }
      }

      let photoUrl = state.txPhotoUrl;
      let photoName = state.txPhotoName;

      if (state.txPhotoFile) {
        const up = await App.uploadPhoto(state.txPhotoFile, {
          personId: $("txPerson").value,
          date: dateVal
        });
        if (up && up.ok && up.photoUrl) {
          photoUrl = up.photoUrl;
          photoName = up.photoName || state.txPhotoFile.name;
        }
      }

      const type = $("txType").value;
      const pool = type === "settlement" ? "shared" : $("txPool").value;
      const splitIds = Array.from($("txSplitChips").querySelectorAll(".chip.selected")).map(
        (el) => el.dataset.splitId
      );
      const hasPhoto = Boolean(photoUrl || state.txPhotoFile);
      const receiptHash = hasPhoto ? state.txReceiptHash : "";
      const receiptSha256 = hasPhoto ? state.txReceiptSha256 : "";
      const receiptNo = hasPhoto ? state.txReceiptNo : "";
      const receiptMerchant = hasPhoto ? state.txReceiptMerchant : "";

      if (id) {
        const idx = state.data.transactions.findIndex((t) => t.id === id);
        if (idx >= 0) {
          const prev = state.data.transactions[idx];
          state.data.transactions[idx] = Object.assign({}, prev, {
            date: dateVal,
            personId: $("txPerson").value,
            type,
            pool,
            splitWith: type === "expense" && pool === "shared" ? splitIds : [],
            recipientId: type === "settlement" ? $("txRecipient").value : "",
            category: $("txCategory").value,
            amount,
            note: $("txNote").value.trim(),
            photoUrl,
            photoName,
            receiptHash,
            receiptSha256,
            receiptNo,
            receiptMerchant,
            adminSeen: true
          });
        }
        showToast("İşlem güncellendi.", "success");
      } else {
        state.data.transactions.unshift({
          id: App.generateId("tx"),
          date: dateVal,
          createdAt: new Date().toISOString(),
          personId: $("txPerson").value,
          type,
          pool,
          splitWith: type === "expense" && pool === "shared" ? splitIds : [],
          recipientId: type === "settlement" ? $("txRecipient").value : "",
          category: $("txCategory").value,
          amount,
          note: $("txNote").value.trim(),
          photoUrl,
          photoName,
          receiptHash,
          receiptSha256,
          receiptNo,
          receiptMerchant,
          createdBy: "admin",
          notifiedAdmin: false,
          adminSeen: true
        });
        showToast("Yeni işlem eklendi.", "success");
      }

      resetTxOcrState();
      closeModal("txModalBackdrop");
      await persistAndSync(false);
    } catch (err) {
      showToast("Kayıt sırasında hata: " + err.message, "error");
    } finally {
      btn.disabled = Boolean(state.duplicateBlocked);
      btn.textContent = "Kaydet";
    }
  }

  // --------------------------------------------------------------------------
  // Modal 2: Person Detail / Ekstre
  // --------------------------------------------------------------------------
  function openPersonDetail(personId) {
    const balances = App.computeBalances(state.data);
    const p = balances.byPerson[personId];
    if (!p) return;

    state.detailParticipantId = personId;
    const cur = state.data.currency;
    const activeIds = state.data.participants.filter((x) => x.active !== false).map((x) => x.id);
    const fallbackIds = activeIds.length > 0 ? activeIds : state.data.participants.map((x) => x.id);

    $("personDetailTitle").textContent = `${p.name} — Hesap Ekstresi`;
    $("personDetailSub").textContent = p.phone || "Katılımcı girdi/çıktı hareketleri";

    const netText =
      p.debtAmount > 0
        ? `Borçlu: ${App.formatCurrency(p.debtAmount, cur)}`
        : p.creditAmount > 0
        ? `Alacaklı: ${App.formatCurrency(p.creditAmount, cur)}`
        : "Dengede (0,00 ₺)";

    $("personDetailStats").innerHTML = `
      <div class="kpi-card is-income">
        <div class="kpi-label">Toplam Girdi</div>
        <div class="kpi-value text-income" style="font-size:1.15rem;">${App.escapeHtml(App.formatCurrency(p.totalIn, cur))}</div>
      </div>
      <div class="kpi-card is-expense">
        <div class="kpi-label">Toplam Çıktı</div>
        <div class="kpi-value text-expense" style="font-size:1.15rem;">${App.escapeHtml(App.formatCurrency(p.totalOut, cur))}</div>
      </div>
      <div class="kpi-card is-pool">
        <div class="kpi-label">Ortak Havuz Payı</div>
        <div class="kpi-value" style="font-size:1.15rem;">${App.escapeHtml(App.formatCurrency(p.sharedShare, cur))}</div>
      </div>
      <div class="kpi-card ${p.debtAmount > 0 ? "is-debt" : "is-primary"}">
        <div class="kpi-label">Net Durum</div>
        <div class="kpi-value" style="font-size:1.05rem;">${App.escapeHtml(netText)}</div>
      </div>
    `;

    const related = (state.data.transactions || [])
      .filter((tx) => {
        if (tx.personId === personId || tx.recipientId === personId) return true;
        if (tx.type === "expense" && tx.pool === "shared") {
          const targets = tx.splitWith && tx.splitWith.length > 0 ? tx.splitWith : fallbackIds;
          return targets.includes(personId);
        }
        return false;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    const tbody = $("personDetailTableBody");
    if (related.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Bu katılımcıya ait hareket bulunmuyor.</td></tr>`;
    } else {
      tbody.innerHTML = related
        .map((tx) => {
          const safePhoto = sanitizePhotoUrl(tx.photoUrl);
          const photoHtml = safePhoto
            ? `<img src="${App.escapeHtml(safePhoto)}" alt="Fiş" class="receipt-thumb" data-lightbox-url="${App.escapeHtml(safePhoto)}" data-lightbox-caption="${App.escapeHtml(p.name + " • " + App.formatDateTR(tx.date))}">`
            : `<span class="text-muted">—</span>`;

          let roleNote = TYPE_LABELS[tx.type] || tx.type;
          let impactHtml = "";

          if (tx.type === "income" && tx.personId === personId) {
            impactHtml = `<span class="text-income fw-700">+${App.escapeHtml(App.formatCurrency(tx.amount, cur))}</span>`;
          } else if (tx.type === "settlement") {
            if (tx.personId === personId) {
              roleNote = "Borç Ödedi";
              impactHtml = `<span class="text-income fw-700">+${App.escapeHtml(App.formatCurrency(tx.amount, cur))}</span>`;
            } else {
              roleNote = "Ödeme Aldı";
              impactHtml = `<span class="text-expense fw-700">-${App.escapeHtml(App.formatCurrency(tx.amount, cur))}</span>`;
            }
          } else if (tx.type === "expense" && tx.pool === "personal") {
            roleNote = "Kişisel Gider";
            impactHtml = `<span class="text-expense fw-700">-${App.escapeHtml(App.formatCurrency(tx.amount, cur))}</span>`;
          } else if (tx.type === "expense" && tx.pool === "shared") {
            const targets = tx.splitWith && tx.splitWith.length > 0 ? tx.splitWith : fallbackIds;
            const share = targets.length > 0 ? tx.amount / targets.length : 0;
            const paid = tx.personId === personId ? tx.amount : 0;
            const inSplit = targets.includes(personId);
            const parts = [];
            if (paid > 0) parts.push(`<div class="text-income">Ödedi: +${App.escapeHtml(App.formatCurrency(paid, cur))}</div>`);
            if (inSplit) parts.push(`<div class="text-expense">Payı: -${App.escapeHtml(App.formatCurrency(share, cur))}</div>`);
            roleNote = "Ortak Havuz";
            impactHtml = parts.join("");
          }

          return `
            <tr>
              <td class="mono" style="white-space:nowrap;">${App.escapeHtml(App.formatDateTR(tx.date))}</td>
              <td><span class="badge badge-pool">${App.escapeHtml(roleNote)}</span></td>
              <td>
                <div class="fw-600">${App.escapeHtml(tx.category || "Diğer")}</div>
                ${tx.note ? `<div class="text-muted" style="font-size:0.78rem;">${App.escapeHtml(tx.note)}</div>` : ""}
              </td>
              <td>${photoHtml}</td>
              <td class="text-right mono" style="font-size:0.84rem;">${impactHtml}</td>
            </tr>
          `;
        })
        .join("");
    }

    openModal("personDetailBackdrop");
  }

  // --------------------------------------------------------------------------
  // Modal 3: Private Chat (Özelden Yaz + WhatsApp / Gmail)
  // --------------------------------------------------------------------------
  async function openPrivateChat(participantId) {
    const balances = App.computeBalances(state.data);
    const p = balances.byPerson[participantId];
    if (!p) return;

    state.chatParticipantId = participantId;
    state.chatPhotoFile = null;
    $("chatPhotoInput").value = "";
    $("chatPhotoPreviewWrap").classList.add("hidden");
    $("chatMessageInput").value = "";

    $("chatModalTitle").textContent = `💬 ${p.name} — Özel Mesaj`;
    const cur = state.data.currency;
    const statusText =
      p.debtAmount > 0
        ? `Güncel Borç: ${App.formatCurrency(p.debtAmount, cur)}`
        : p.creditAmount > 0
        ? `Güncel Alacak: ${App.formatCurrency(p.creditAmount, cur)}`
        : "Hesap Dengede";
    $("chatModalSub").textContent = statusText;

    // Mark unread messages from this participant as read by admin
    let changed = false;
    (state.data.privateMessages || []).forEach((m) => {
      if (m.participantId === participantId && m.from === "participant" && !m.readByAdmin) {
        m.readByAdmin = true;
        changed = true;
      }
    });

    renderChatMessages(participantId);
    openModal("chatModalBackdrop");

    if (changed) {
      await persistAndSync(true);
    }
  }

  function renderChatMessages(participantId) {
    const listEl = $("chatMessagesList");
    const person = getPersonMap()[participantId];
    const pName = person ? person.name : "Katılımcı";
    const msgs = (state.data.privateMessages || [])
      .filter((m) => m.participantId === participantId)
      .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));

    if (msgs.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state" style="padding:20px;">
          <p class="empty-state-title">Henüz özel mesaj yok</p>
          <p>Aşağıdan uygulama içi özel mesaj gönderebilir veya WhatsApp kullanabilirsiniz.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = msgs
      .map((m) => {
        const isMe = m.from === "admin";
        const safePhoto = sanitizePhotoUrl(m.photoUrl);
        return `
          <div class="chat-bubble ${isMe ? "from-me" : "from-other"}">
            <div class="chat-sender">${App.escapeHtml(isMe ? (state.data.adminName || "Ana Takipçi") : pName)}</div>
            ${m.text ? `<div>${App.escapeHtml(m.text)}</div>` : ""}
            ${
              safePhoto
                ? `<img src="${App.escapeHtml(safePhoto)}" alt="Ek" class="chat-photo" data-lightbox-url="${App.escapeHtml(safePhoto)}" data-lightbox-caption="${App.escapeHtml((isMe ? "Ana Takipçi" : pName) + " • " + App.formatDateTimeTR(m.createdAt))}">`
                : ""
            }
            <div class="chat-meta">${App.escapeHtml(App.formatDateTimeTR(m.createdAt))}</div>
          </div>
        `;
      })
      .join("");

    listEl.scrollTop = listEl.scrollHeight;
  }

  async function handleSendChat(e) {
    e.preventDefault();
    const pid = state.chatParticipantId;
    if (!pid) return;
    const text = $("chatMessageInput").value.trim();
    if (!text && !state.chatPhotoFile) {
      showToast("Mesaj yazın veya fotoğraf seçin.", "warning");
      return;
    }

    const btn = $("btnSendChat");
    btn.disabled = true;

    try {
      let photoUrl = "";
      let photoName = "";
      if (state.chatPhotoFile) {
        const up = await App.uploadPhoto(state.chatPhotoFile, { type: "chat", participantId: pid });
        if (up && up.ok && up.photoUrl) {
          photoUrl = up.photoUrl;
          photoName = up.photoName || state.chatPhotoFile.name;
        }
      }

      state.data.privateMessages.push({
        id: App.generateId("msg"),
        participantId: pid,
        from: "admin",
        text,
        photoUrl,
        photoName,
        createdAt: new Date().toISOString(),
        readByAdmin: true,
        readByParticipant: false
      });

      $("chatMessageInput").value = "";
      state.chatPhotoFile = null;
      $("chatPhotoInput").value = "";
      $("chatPhotoPreviewWrap").classList.add("hidden");

      renderChatMessages(pid);
      await persistAndSync(true);
      showToast("Özel mesaj gönderildi.", "success");
    } catch (err) {
      showToast("Mesaj gönderilemedi: " + err.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  function buildExternalMessageText(participantId) {
    const balances = App.computeBalances(state.data);
    const p = balances.byPerson[participantId];
    const custom = $("chatMessageInput").value.trim();
    if (!p) return custom;
    const cur = state.data.currency;
    const summary =
      p.debtAmount > 0
        ? `Güncel borç durumunuz: ${App.formatCurrency(p.debtAmount, cur)}`
        : p.creditAmount > 0
        ? `Güncel alacak durumunuz: ${App.formatCurrency(p.creditAmount, cur)}`
        : `Hesabınız şu an dengededir (0,00 ₺).`;
    return custom
      ? `Merhaba ${p.name},\n\n${custom}\n\n(${state.data.appName} — ${summary})`
      : `Merhaba ${p.name},\n\n${state.data.appName} güncel özetiniz:\n• Toplam Girdi: ${App.formatCurrency(p.totalIn, cur)}\n• Toplam Çıktı: ${App.formatCurrency(p.totalOut, cur)}\n• ${summary}`;
  }

  // --------------------------------------------------------------------------
  // Modal 4: Manage Participants
  // --------------------------------------------------------------------------
  function resetParticipantForm() {
    $("partId").value = "";
    $("partName").value = "";
    $("partPin").value = "";
    $("partPhone").value = "";
    if ($("partEmail")) $("partEmail").value = "";
    $("partColor").value = "#0F3D3E";
    $("partFormHeading").textContent = "Yeni Katılımcı Ekle";
    $("btnSaveParticipant").textContent = "Katılımcıyı Kaydet";
    $("btnPartFormReset").classList.add("hidden");
  }

  function renderParticipantsTable() {
    const tbody = $("participantsTableBody");
    const list = state.data.participants || [];
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Henüz katılımcı yok.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((p) => {
        const contact = p.phone || "—";
        return `
          <tr>
            <td>
              <div class="flex items-center gap-2">
                <span style="width:12px;height:12px;border-radius:50%;background:${sanitizeHexColor(p.color)};display:inline-block;"></span>
                <strong>${App.escapeHtml(p.name)}</strong>
              </div>
            </td>
            <td class="mono">${App.escapeHtml(p.pin || "0000")}</td>
            <td style="font-size:0.82rem;color:var(--text-secondary);">${App.escapeHtml(contact)}</td>
            <td class="text-right" style="white-space:nowrap;">
              <button type="button" class="btn btn-secondary btn-sm" data-edit-part="${App.escapeHtml(p.id)}">Düzenle</button>
              <button type="button" class="btn btn-danger-soft btn-sm" data-delete-part="${App.escapeHtml(p.id)}">Sil</button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  async function handleSaveParticipant(e) {
    e.preventDefault();
    const id = $("partId").value.trim();
    const name = $("partName").value.trim();
    const pin = $("partPin").value.trim();
    const phone = $("partPhone").value.trim();
    const email = $("partEmail") ? $("partEmail").value.trim() : "";
    const color = $("partColor").value || "#0F3D3E";

    if (!name || !pin) {
      showToast("Ad Soyad ve PIN zorunludur.", "error");
      return;
    }

    if (id) {
      const idx = state.data.participants.findIndex((p) => p.id === id);
      if (idx >= 0) {
        state.data.participants[idx] = Object.assign({}, state.data.participants[idx], {
          name,
          pin,
          phone,
          email,
          color
        });
      }
      showToast("Katılımcı bilgileri güncellendi.", "success");
    } else {
      state.data.participants.push({
        id: App.generateId("p"),
        name,
        pin,
        phone,
        email,
        color,
        active: true,
        createdAt: new Date().toISOString()
      });
      showToast("Yeni katılımcı eklendi.", "success");
    }

    resetParticipantForm();
    renderParticipantsTable();
    await persistAndSync(true);
  }

  // --------------------------------------------------------------------------
  // Modal 5: Settings & Google Integration
  // --------------------------------------------------------------------------
  function openSettingsModal(initialSubTab) {
    $("googleScriptUrlInput").value = App.getGoogleScriptUrl();
    $("googleTestStatus").classList.add("hidden");

    $("setAppName").value = state.data.appName || "";
    $("setAdminName").value = state.data.adminName || "";
    $("setAdminPhone").value = state.data.adminPhone || "";
    if ($("setAdminEmail")) $("setAdminEmail").value = state.data.adminEmail || "";
    $("setAdminPassword").value = "";

    renderCategoriesSettings();
    switchSettingsTab(initialSubTab || "google");
    openModal("settingsModalBackdrop");
  }

  function switchSettingsTab(tabName) {
    document.querySelectorAll("[data-settings-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.settingsTab === tabName);
    });
    document.querySelectorAll(".settings-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== "settings-tab-" + tabName);
    });
  }

  function renderCategoriesSettings() {
    const wrap = $("categoriesList");
    wrap.innerHTML = (state.data.categories || [])
      .map(
        (c) => `
        <span class="chip">
          ${App.escapeHtml(c)}
          <button type="button" data-remove-cat="${App.escapeHtml(c)}" style="border:none;background:none;color:var(--danger);font-weight:800;padding:0 2px;" title="Kategoriyi Sil">×</button>
        </span>
      `
      )
      .join("");
  }

  // --------------------------------------------------------------------------
  // Event Listeners
  // --------------------------------------------------------------------------
  function bindEvents() {
    // Auth Gate Login
    $("adminLoginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const entered = $("adminPasswordInput").value;
      const expected = String(state.data.adminPassword || "1978");
      if (entered === expected) {
        setAuthenticated($("adminRememberMe").checked);
        showMainApp();
        showToast("Ana Takipçi paneline hoş geldiniz.", "success");
      } else {
        const err = $("authError");
        err.textContent = "Yönetici şifresi hatalı. Lütfen tekrar deneyin.";
        err.classList.remove("hidden");
      }
    });

    // Logout
    $("btnAdminLogout").addEventListener("click", () => {
      clearAuthentication();
      showAuthGate();
      showToast("Oturum kapatıldı.", "info");
    });

    // Manual Sync
    $("btnManualSync").addEventListener("click", () => {
      refreshFromRemote(false);
    });

    // Notification Drawer
    $("btnOpenNotifDrawer").addEventListener("click", openDrawer);
    document.querySelectorAll("[data-close-drawer]").forEach((btn) => {
      btn.addEventListener("click", closeDrawer);
    });
    $("notifDrawerBackdrop").addEventListener("click", (e) => {
      if (e.target === $("notifDrawerBackdrop")) closeDrawer();
    });

    $("btnMarkAllSeen").addEventListener("click", async () => {
      let changed = false;
      state.data.transactions.forEach((tx) => {
        if (!tx.adminSeen) {
          tx.adminSeen = true;
          changed = true;
        }
      });
      state.data.privateMessages.forEach((m) => {
        if (m.from === "participant" && !m.readByAdmin) {
          m.readByAdmin = true;
          changed = true;
        }
      });
      if (changed) {
        await persistAndSync(true);
        showToast("Tüm bildirimler görüldü olarak işaretlendi.", "success");
      }
      closeDrawer();
    });

    // Tabs
    document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        state.activeTab = target;
        document.querySelectorAll(".tab-btn[data-tab]").forEach((b) => {
          const isAct = b.dataset.tab === target;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-selected", String(isAct));
        });
        document.querySelectorAll(".tab-panel").forEach((p) => {
          p.classList.toggle("hidden", p.id !== "tab-" + target);
        });
      });
    });

    // Filter Bar
    $("filterSearch").addEventListener("input", (e) => {
      state.filters.search = e.target.value;
      renderLedger();
    });
    $("filterPerson").addEventListener("change", (e) => {
      state.filters.personId = e.target.value;
      renderLedger();
    });
    $("filterType").addEventListener("change", (e) => {
      state.filters.type = e.target.value;
      renderLedger();
    });
    $("filterPool").addEventListener("change", (e) => {
      state.filters.pool = e.target.value;
      renderLedger();
    });
    $("filterCategory").addEventListener("change", (e) => {
      state.filters.category = e.target.value;
      renderLedger();
    });
    $("filterMonth").addEventListener("change", (e) => {
      state.filters.month = e.target.value;
      renderLedger();
    });
    $("btnResetFilters").addEventListener("click", () => {
      state.filters = { search: "", personId: "", type: "", pool: "", category: "", month: "" };
      $("filterSearch").value = "";
      $("filterPerson").value = "";
      $("filterType").value = "";
      $("filterPool").value = "";
      $("filterCategory").value = "";
      $("filterMonth").value = "";
      renderLedger();
    });

    // Add Transaction Modal
    $("btnAddTx").addEventListener("click", () => openTxModal());
    $("txType").addEventListener("change", updateTxFormVisibility);
    $("txPool").addEventListener("change", updateTxFormVisibility);
    $("txForm").addEventListener("submit", handleSaveTransaction);

    $("txSplitChips").addEventListener("click", (e) => {
      const chip = e.target.closest(".chip[data-split-id]");
      if (chip) chip.classList.toggle("selected");
    });

    $("btnToggleSplitAll").addEventListener("click", () => {
      const chips = Array.from($("txSplitChips").querySelectorAll(".chip"));
      const allSelected = chips.every((c) => c.classList.contains("selected"));
      chips.forEach((c) => c.classList.toggle("selected", !allSelected));
    });

    function handleAdminTxPhotoChange(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      state.txPhotoFile = file;
      const reader = new FileReader();
      reader.onload = () => {
        $("txPhotoPreviewImg").src = String(reader.result || "");
        $("txPhotoPreviewWrap").classList.remove("hidden");
      };
      reader.readAsDataURL(file);
      runAdminReceiptFingerprintAndOcr(file);
    }
    $("txPhotoInput").addEventListener("change", handleAdminTxPhotoChange);
    if ($("txPhotoCameraInput")) {
      $("txPhotoCameraInput").addEventListener("change", handleAdminTxPhotoChange);
    }
    if ($("txRescanBtn")) {
      $("txRescanBtn").addEventListener("click", () => {
        if (state.txPhotoFile) {
          runAdminReceiptFingerprintAndOcr(state.txPhotoFile);
        }
      });
    }

    $("btnRemoveTxPhoto").addEventListener("click", () => {
      state.txPhotoFile = null;
      state.txPhotoUrl = "";
      state.txPhotoName = "";
      $("txPhotoInput").value = "";
      if ($("txPhotoCameraInput")) $("txPhotoCameraInput").value = "";
      $("txPhotoPreviewWrap").classList.add("hidden");
      resetTxOcrState();
    });

    // Person Detail Footer Shortcuts
    $("btnDetailSettle").addEventListener("click", () => {
      const pid = state.detailParticipantId;
      closeModal("personDetailBackdrop");
      openSettleModalForPerson(pid);
    });
    $("btnDetailChat").addEventListener("click", () => {
      const pid = state.detailParticipantId;
      closeModal("personDetailBackdrop");
      openPrivateChat(pid);
    });

    // Private Chat
    $("chatForm").addEventListener("submit", handleSendChat);
    $("chatPhotoInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      state.chatPhotoFile = file;
      const reader = new FileReader();
      reader.onload = () => {
        $("chatPhotoPreviewImg").src = String(reader.result || "");
        $("chatPhotoPreviewWrap").classList.remove("hidden");
      };
      reader.readAsDataURL(file);
    });
    $("btnRemoveChatPhoto").addEventListener("click", () => {
      state.chatPhotoFile = null;
      $("chatPhotoInput").value = "";
      $("chatPhotoPreviewWrap").classList.add("hidden");
    });

    $("btnChatWhatsApp").addEventListener("click", () => {
      const pid = state.chatParticipantId;
      const p = getPersonMap()[pid];
      const msg = buildExternalMessageText(pid);
      App.openWhatsApp(p ? p.phone : "", msg);
    });

    if ($("btnChatGmail")) {
      $("btnChatGmail").addEventListener("click", () => {
        const pid = state.chatParticipantId;
        const p = getPersonMap()[pid];
        const msg = buildExternalMessageText(pid);
        App.openGmail(p ? p.email : "", `${state.data.appName} — Güncel Bakiye & Bilgilendirme`, msg);
      });
    }

    // Manage Participants Modal
    $("btnManageParticipants").addEventListener("click", () => {
      resetParticipantForm();
      renderParticipantsTable();
      openModal("participantsModalBackdrop");
    });
    $("participantForm").addEventListener("submit", handleSaveParticipant);
    $("btnPartFormReset").addEventListener("click", resetParticipantForm);

    // Monthly Report Actions
    $("reportMonthInput").addEventListener("change", (e) => {
      if (e.target.value) {
        state.reportMonth = e.target.value;
        $("googleDocResultBanner").classList.add("hidden");
        renderReport();
      }
    });

    $("reportQuickMonths").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-report-month]");
      if (chip) {
        state.reportMonth = chip.dataset.reportMonth;
        $("googleDocResultBanner").classList.add("hidden");
        renderReport();
      }
    });

    $("btnCreateGoogleDoc").addEventListener("click", async () => {
      if (!App.getGoogleScriptUrl()) {
        showToast("Önce Ayarlar'dan Google Apps Script Web App URL bağlantısını ekleyin.", "warning");
        openSettingsModal("google");
        return;
      }

      const btn = $("btnCreateGoogleDoc");
      btn.disabled = true;
      btn.textContent = "⏳ Google Docs Oluşturuluyor...";
      $("googleDocResultBanner").classList.add("hidden");

      try {
        const res = await App.createMonthlyGoogleDoc(state.data, state.reportMonth);
        if (res && res.ok && res.docUrl) {
          $("googleDocResultText").textContent = `${state.reportMonth} aylık raporu Google Drive (OrtakKasa_Raporlar) klasörüne kaydedildi.`;
          $("googleDocOpenLink").href = res.docUrl;
          $("googleDocResultBanner").classList.remove("hidden");
          window.open(res.docUrl, "_blank", "noopener,noreferrer");
          showToast("Google Docs aylık raporu oluşturuldu!", "success");
        } else {
          showToast((res && res.error) || "Google Docs raporu oluşturulamadı.", "error");
        }
      } catch (err) {
        showToast("Hata: " + err.message, "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "📄 Google Docs'ta Aylık Rapor Oluştur";
      }
    });

    $("btnExportCsv").addEventListener("click", () => {
      App.exportCSV(state.data, state.reportMonth);
      showToast(`${state.reportMonth} CSV raporu indirildi.`, "success");
    });

    $("btnPrintPdf").addEventListener("click", () => {
      window.print();
    });

    // Settings Modal
    $("btnOpenSettings").addEventListener("click", () => openSettingsModal("google"));
    document.querySelectorAll("[data-settings-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchSettingsTab(btn.dataset.settingsTab));
    });

    $("btnSaveAndSyncGoogle").addEventListener("click", async () => {
      const url = $("googleScriptUrlInput").value.trim();
      const statusEl = $("googleTestStatus");
      if (!url || !url.startsWith("https://")) {
        statusEl.textContent = "Lütfen geçerli bir https://script.google.com/... Web App URL'si girin.";
        statusEl.className = "form-error";
        statusEl.classList.remove("hidden");
        return;
      }

      App.setGoogleScriptUrl(url);
      statusEl.textContent = "Bağlantı test ediliyor ve veriler Google Sheets ile eşitleniyor...";
      statusEl.className = "form-error";
      statusEl.style.background = "var(--info-soft)";
      statusEl.style.color = "var(--info)";
      statusEl.classList.remove("hidden");

      const pushRes = await persistAndSync(true);
      if (pushRes && pushRes.googleOk) {
        statusEl.textContent = "✅ Bağlantı başarılı! Veriler Google Sheets ile eşitlendi.";
        statusEl.style.background = "var(--success-soft)";
        statusEl.style.color = "var(--success-dark)";
        showToast("Google Docs & Sheets bağlantısı aktif!", "success");
      } else {
        statusEl.textContent =
          "⚠ Google Apps Script'e ulaşılamadı. Dağıtım ayarlarında 'Erişimi olan kullanıcılar: Herkes' seçili olduğundan emin olun.";
        statusEl.style.background = "var(--danger-soft)";
        statusEl.style.color = "var(--danger)";
      }
    });

    $("btnClearGoogleUrl").addEventListener("click", () => {
      App.setGoogleScriptUrl("");
      $("googleScriptUrlInput").value = "";
      $("googleTestStatus").classList.add("hidden");
      setSyncPill("offline");
      showToast("Google Apps Script bağlantısı kaldırıldı.", "info");
    });

    $("btnCopyGasCode").addEventListener("click", async () => {
      try {
        const res = await fetch("./google-apps-script.gs");
        if (!res.ok) throw new Error("Dosya okunamadı");
        const code = await res.text();
        await navigator.clipboard.writeText(code);
        showToast("google-apps-script.gs kodu panoya kopyalandı!", "success");
      } catch (_) {
        showToast("Panoya kopyalanamadı. 'Kodu İndir' butonunu kullanabilirsiniz.", "warning");
      }
    });

    function getParticipantInviteLink() {
      const GAS_PREFIX = "https://script.google.com/macros/s/";
      let gasUrl = App.getGoogleScriptUrl();
      if (!gasUrl) {
        const inputVal = ($("googleScriptUrlInput").value || "").trim();
        if (inputVal.startsWith(GAS_PREFIX)) {
          gasUrl = App.setGoogleScriptUrl(inputVal);
        }
      }
      if (!gasUrl || !gasUrl.startsWith(GAS_PREFIX)) {
        showToast("Önce geçerli bir Google Apps Script Web App URL'si kaydedin.", "warning");
        $("googleScriptUrlInput").focus();
        return "";
      }
      return App.buildInviteLink("index.html");
    }

    $("btnCopyInviteLink").addEventListener("click", async () => {
      const inviteUrl = getParticipantInviteLink();
      if (!inviteUrl) return;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          await navigator.clipboard.writeText(inviteUrl);
        } else {
          const ta = document.createElement("textarea");
          ta.value = inviteUrl;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
        }
        showToast("Katılımcı kurulum linki panoya kopyalandı!", "success");
      } catch (_) {
        showToast("Link panoya kopyalanamadı.", "warning");
      }
    });

    $("btnShareInviteWhatsApp").addEventListener("click", () => {
      const inviteUrl = getParticipantInviteLink();
      if (!inviteUrl) return;
      const appTitle = state.data.appName || "Ortak Kasa & Harcama Takip";
      const msg =
        `Merhaba!\n\n${appTitle} uygulamasına tek tıkla bağlanmak için aşağıdaki linke dokunun (Google Sheets bağlantısı telefonunuzda otomatik kurulur):\n\n${inviteUrl}\n\nAçıldıktan sonra "Katılımcı" sekmesinden adınızı ve PIN kodunuzu girerek harcama ve fiş fotoğrafı ekleyebilirsiniz.`;
      App.openWhatsApp("", msg);
    });

    $("adminSettingsForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      state.data.appName = $("setAppName").value.trim() || "Ortak Kasa & Harcama Takip";
      state.data.adminName = $("setAdminName").value.trim() || "Ana Takipçi";
      state.data.adminPhone = $("setAdminPhone").value.trim();
      if ($("setAdminEmail")) state.data.adminEmail = $("setAdminEmail").value.trim();
      const newPass = $("setAdminPassword").value.trim();
      if (newPass) {
        state.data.adminPassword = newPass;
      }
      await persistAndSync(false);
      $("setAdminPassword").value = "";
      showToast("Yönetici ayarları kaydedildi.", "success");
    });

    $("btnAddCategory").addEventListener("click", async () => {
      const val = $("newCategoryInput").value.trim();
      if (!val) return;
      if (!state.data.categories.includes(val)) {
        state.data.categories.push(val);
        $("newCategoryInput").value = "";
        renderCategoriesSettings();
        await persistAndSync(true);
        showToast("Kategori eklendi.", "success");
      } else {
        showToast("Bu kategori zaten mevcut.", "warning");
      }
    });

    $("categoriesList").addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-remove-cat]");
      if (!btn) return;
      const cat = btn.dataset.removeCat;
      if (state.data.categories.length <= 1) {
        showToast("En az bir kategori kalmalıdır.", "warning");
        return;
      }
      state.data.categories = state.data.categories.filter((c) => c !== cat);
      renderCategoriesSettings();
      await persistAndSync(true);
      showToast("Kategori silindi.", "info");
    });

    $("btnExportJson").addEventListener("click", () => {
      App.exportJSON(state.data);
      showToast("JSON yedeği indirildi.", "success");
    });

    $("importJsonInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(String(reader.result || "{}"));
          if (!parsed || typeof parsed !== "object") throw new Error("Geçersiz JSON");
          if (!confirm("Mevcut veriler yedek dosyasındaki verilerle değiştirilecek. Devam edilsin mi?")) {
            return;
          }
          state.data = App.normalizeData(parsed);
          await persistAndSync(false);
          closeModal("settingsModalBackdrop");
          showToast("Yedek başarıyla geri yüklendi!", "success");
        } catch (err) {
          showToast("Yedek dosyası okunamadı: " + err.message, "error");
        } finally {
          $("importJsonInput").value = "";
        }
      };
      reader.readAsText(file, "utf-8");
    });

    // Delegated clicks across modals, tables, cards, drawer, lightbox
    document.addEventListener("click", async (e) => {
      // Close modals
      const closeBtn = e.target.closest("[data-close-modal]");
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }
      if (e.target.classList.contains("modal-backdrop")) {
        e.target.classList.remove("open");
        return;
      }

      // Lightbox trigger
      const lbEl = e.target.closest("[data-lightbox-url]");
      if (lbEl) {
        openLightbox(lbEl.dataset.lightboxUrl, lbEl.dataset.lightboxCaption);
        return;
      }

      // Mark transaction seen
      const seenBtn = e.target.closest("[data-mark-tx-seen]");
      if (seenBtn) {
        const tx = state.data.transactions.find((t) => t.id === seenBtn.dataset.markTxSeen);
        if (tx) {
          tx.adminSeen = true;
          await persistAndSync(true);
          showToast("İşlem görüldü olarak işaretlendi.", "success");
        }
        return;
      }

      // Mark single message read
      const readMsgBtn = e.target.closest("[data-mark-msg-read]");
      if (readMsgBtn) {
        const m = state.data.privateMessages.find((x) => x.id === readMsgBtn.dataset.markMsgRead);
        if (m) {
          m.readByAdmin = true;
          await persistAndSync(true);
        }
        return;
      }

      // Reply to message from drawer
      const replyBtn = e.target.closest("[data-reply-msg]");
      if (replyBtn) {
        closeDrawer();
        openPrivateChat(replyBtn.dataset.replyMsg);
        return;
      }

      // Edit transaction
      const editTxBtn = e.target.closest("[data-edit-tx]");
      if (editTxBtn) {
        const tx = state.data.transactions.find((t) => t.id === editTxBtn.dataset.editTx);
        if (tx) openTxModal({ tx });
        return;
      }

      // Delete transaction
      const delTxBtn = e.target.closest("[data-delete-tx]");
      if (delTxBtn) {
        const id = delTxBtn.dataset.deleteTx;
        if (!confirm("Bu işlemi silmek istediğinize emin misiniz?")) return;
        state.data.transactions = state.data.transactions.filter((t) => t.id !== id);
        await persistAndSync(true);
        showToast("İşlem silindi.", "info");
        return;
      }

      // Person Card Actions
      const detailBtn = e.target.closest("[data-person-detail]");
      if (detailBtn) {
        openPersonDetail(detailBtn.dataset.personDetail);
        return;
      }
      const settleBtn = e.target.closest("[data-person-settle]");
      if (settleBtn) {
        openSettleModalForPerson(settleBtn.dataset.personSettle);
        return;
      }
      const chatBtn = e.target.closest("[data-person-chat]");
      if (chatBtn) {
        openPrivateChat(chatBtn.dataset.personChat);
        return;
      }

      // Participants Modal Actions
      const editPartBtn = e.target.closest("[data-edit-part]");
      if (editPartBtn) {
        const p = state.data.participants.find((x) => x.id === editPartBtn.dataset.editPart);
        if (p) {
          $("partId").value = p.id;
          $("partName").value = p.name;
          $("partPin").value = p.pin || "";
          $("partPhone").value = p.phone || "";
          if ($("partEmail")) $("partEmail").value = p.email || "";
          $("partColor").value = p.color || "#0F3D3E";
          $("partFormHeading").textContent = `Katılımcıyı Düzenle: ${p.name}`;
          $("btnSaveParticipant").textContent = "Değişiklikleri Kaydet";
          $("btnPartFormReset").classList.remove("hidden");
        }
        return;
      }
      const delPartBtn = e.target.closest("[data-delete-part]");
      if (delPartBtn) {
        const id = delPartBtn.dataset.deletePart;
        const p = getPersonMap()[id];
        if (!confirm(`"${p ? p.name : "Katılımcı"}" silinsin mi? (Geçmiş işlemler korunur.)`)) return;
        state.data.participants = state.data.participants.filter((x) => x.id !== id);
        renderParticipantsTable();
        await persistAndSync(true);
        showToast("Katılımcı silindi.", "info");
        return;
      }
    });

    // Lightbox Close
    $("btnCloseLightbox").addEventListener("click", closeLightbox);
    $("lightboxBackdrop").addEventListener("click", (e) => {
      if (e.target === $("lightboxBackdrop")) closeLightbox();
    });

    // Escape key closes lightbox / modals / drawer
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if ($("lightboxBackdrop").classList.contains("open")) {
          closeLightbox();
        } else {
          document.querySelectorAll(".modal-backdrop.open").forEach((m) => m.classList.remove("open"));
          closeDrawer();
        }
      }
    });
  }

  function openSettleModalForPerson(personId) {
    const balances = App.computeBalances(state.data);
    const p = balances.byPerson[personId];
    openTxModal({
      title: p ? `${p.name} — Borç Kapat / Ödeme Ekle` : "Borç Ödemesi Ekle",
      type: "settlement",
      personId,
      amount: p && p.debtAmount > 0 ? p.debtAmount : "",
      category: state.data.categories.includes("Borç Ödemesi")
        ? "Borç Ödemesi"
        : state.data.categories[0] || "Diğer",
      note: p ? `${p.name} borç kapatma / mahsuplaşma ödemesi` : "Borç ödemesi"
    });
  }

  // --------------------------------------------------------------------------
  // Bootstrap
  // --------------------------------------------------------------------------
  async function init() {
    bindEvents();

    // Register Service Worker if supported
    if ("serviceWorker" in navigator && (location.protocol === "http:" || location.protocol === "https:")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    // Initial sync from local server / Google Sheets
    try {
      const res = await App.syncFromRemote();
      if (res && res.data) {
        state.data = App.normalizeData(res.data);
        state.syncMode = res.mode || "offline";
        setSyncPill(state.syncMode);
      }
    } catch (_) {}

    const balances = App.computeBalances(state.data);
    state.lastNotifTotal =
      (balances.totals.unseenTxCount || 0) + (balances.totals.unreadAdminMsgs || 0);

    if (isAuthenticated()) {
      showMainApp();
    } else {
      showAuthGate();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
