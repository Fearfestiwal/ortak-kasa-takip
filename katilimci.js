/**
 * Ortak Kasa & Harcama Takip — Katılımcı Paneli (katilimci.js)
 */
(function () {
  "use strict";

  const PART_AUTH_KEY = "ortak_kasa_participant_id";

  let appData = KasaApp.loadLocalData();
  let currentParticipant = null;
  let activeTab = "add";
  let pendingTxPhotoFile = null;
  let pendingChatPhotoFile = null;
  let lastSavedTx = null;
  let selectedSplitIds = new Set();
  let lastKnownUnreadAdminCount = 0;

  const receiptState = {
    duplicateBlocked: false,
    duplicateInfo: null,
    dHash: "",
    sha256: "",
    receiptNo: "",
    merchant: "",
    ocrToken: 0,
    isScanning: false
  };

  // DOM References
  const pinGateSection = document.getElementById("pinGateSection");
  const gateLoginForm = document.getElementById("gateLoginForm");
  const gateParticipantSelect = document.getElementById("gateParticipantSelect");
  const gatePinInput = document.getElementById("gatePinInput");
  const gateRememberCheck = document.getElementById("gateRememberCheck");
  const gateError = document.getElementById("gateError");

  const appShell = document.getElementById("appShell");
  const headerAppName = document.getElementById("headerAppName");
  const syncStatusPill = document.getElementById("syncStatusPill");
  const syncStatusText = document.getElementById("syncStatusText");
  const syncNowBtn = document.getElementById("syncNowBtn");
  const userAvatar = document.getElementById("userAvatar");
  const userNameLabel = document.getElementById("userNameLabel");
  const logoutBtn = document.getElementById("logoutBtn");

  // KPI elements
  const kpiNetBadge = document.getElementById("kpiNetBadge");
  const kpiNetValue = document.getElementById("kpiNetValue");
  const kpiNetSub = document.getElementById("kpiNetSub");
  const kpiTotalIn = document.getElementById("kpiTotalIn");
  const kpiTotalOut = document.getElementById("kpiTotalOut");
  const kpiSharedShare = document.getElementById("kpiSharedShare");
  const kpiSharedPaidSub = document.getElementById("kpiSharedPaidSub");
  const unreadMsgBadge = document.getElementById("unreadMsgBadge");

  // Tabs
  const tabButtons = document.querySelectorAll(".tab-btn[data-tab]");
  const tabPanels = document.querySelectorAll(".tab-panel");

  // Transaction Form
  const txForm = document.getElementById("txForm");
  const txAmount = document.getElementById("txAmount");
  const txType = document.getElementById("txType");
  const txPoolGroup = document.getElementById("txPoolGroup");
  const txPool = document.getElementById("txPool");
  const txRecipientGroup = document.getElementById("txRecipientGroup");
  const txRecipient = document.getElementById("txRecipient");
  const txCategory = document.getElementById("txCategory");
  const txDate = document.getElementById("txDate");
  const txSplitGroup = document.getElementById("txSplitGroup");
  const txSplitChips = document.getElementById("txSplitChips");
  const txNote = document.getElementById("txNote");
  const txPhotoInput = document.getElementById("txPhotoInput");
  const txPhotoCameraInput = document.getElementById("txPhotoCameraInput");
  const txPhotoPreviewWrap = document.getElementById("txPhotoPreviewWrap");
  const txPhotoPreviewImg = document.getElementById("txPhotoPreviewImg");
  const txPhotoRemoveBtn = document.getElementById("txPhotoRemoveBtn");
  const txOcrActions = document.getElementById("txOcrActions");
  const txRescanBtn = document.getElementById("txRescanBtn");
  const txOcrStatus = document.getElementById("txOcrStatus");
  const txDuplicateAlert = document.getElementById("txDuplicateAlert");
  const txSubmitBtn = document.getElementById("txSubmitBtn");

  // Notify Banner
  const postSaveNotifyBanner = document.getElementById("postSaveNotifyBanner");
  const postSaveNotifyTitle = document.getElementById("postSaveNotifyTitle");
  const notifyAdminWaBtn = document.getElementById("notifyAdminWaBtn");
  const notifyAdminGmailBtn = document.getElementById("notifyAdminGmailBtn");
  const dismissNotifyBannerBtn = document.getElementById("dismissNotifyBannerBtn");

  // History
  const myHistoryCountBadge = document.getElementById("myHistoryCountBadge");
  const myHistoryTableBody = document.getElementById("myHistoryTableBody");
  const myHistoryMobileList = document.getElementById("myHistoryMobileList");

  // Shared Pool
  const poolSearchInput = document.getElementById("poolSearchInput");
  const poolTypeFilter = document.getElementById("poolTypeFilter");
  const poolMonthFilter = document.getElementById("poolMonthFilter");
  const poolClearFiltersBtn = document.getElementById("poolClearFiltersBtn");
  const poolTotalBadge = document.getElementById("poolTotalBadge");
  const poolTableBody = document.getElementById("poolTableBody");
  const poolMobileList = document.getElementById("poolMobileList");

  // Private Chat
  const adminNameInChat = document.getElementById("adminNameInChat");
  const chatQuickWaBtn = document.getElementById("chatQuickWaBtn");
  const chatQuickGmailBtn = document.getElementById("chatQuickGmailBtn");
  const chatMessagesList = document.getElementById("chatMessagesList");
  const chatForm = document.getElementById("chatForm");
  const chatPhotoInput = document.getElementById("chatPhotoInput");
  const chatPhotoPreviewWrap = document.getElementById("chatPhotoPreviewWrap");
  const chatPhotoPreviewImg = document.getElementById("chatPhotoPreviewImg");
  const chatPhotoRemoveBtn = document.getElementById("chatPhotoRemoveBtn");
  const chatTextInput = document.getElementById("chatTextInput");
  const chatSendBtn = document.getElementById("chatSendBtn");

  // Lightbox
  const lightboxBackdrop = document.getElementById("lightboxBackdrop");
  const lightboxCloseBtn = document.getElementById("lightboxCloseBtn");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxMeta = document.getElementById("lightboxMeta");

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function showToast(message, type) {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast toast-" + (type || "info");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function setSyncPill(mode) {
    syncStatusPill.classList.remove("is-local", "is-cloud", "is-offline", "is-syncing");
    if (mode === "google") {
      syncStatusPill.classList.add("is-cloud");
      syncStatusText.textContent = "Google Docs & Sheets";
    } else if (mode === "local") {
      syncStatusPill.classList.add("is-local");
      syncStatusText.textContent = "Yerel Sunucu";
    } else if (mode === "syncing") {
      syncStatusPill.classList.add("is-syncing");
      syncStatusText.textContent = "Senkronize...";
    } else {
      syncStatusPill.classList.add("is-offline");
      syncStatusText.textContent = "Çevrimdışı";
    }
  }

  function getPersonMap() {
    const map = {};
    (appData.participants || []).forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }

  function getTypeMeta(type) {
    if (type === "income") return { label: "Gelir / Katkı", badge: "badge-income", sign: "+", cls: "text-income" };
    if (type === "settlement") return { label: "Borç Ödemesi", badge: "badge-payment", sign: "", cls: "text-primary" };
    return { label: "Gider", badge: "badge-expense", sign: "-", cls: "text-expense" };
  }

  function getPoolMeta(pool) {
    return pool === "shared"
      ? { label: "Ortak Havuz", badge: "badge-pool" }
      : { label: "Kişisel", badge: "badge-personal" };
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

  function openLightbox(photoUrl, caption) {
    const safeUrl = sanitizePhotoUrl(photoUrl);
    if (!safeUrl) return;
    lightboxImg.src = safeUrl;
    lightboxMeta.textContent = caption || "Fiş Fotoğrafı";
    lightboxBackdrop.classList.add("open");
  }

  function closeLightbox() {
    lightboxBackdrop.classList.remove("open");
    lightboxImg.src = "";
  }

  lightboxCloseBtn.addEventListener("click", closeLightbox);
  lightboxBackdrop.addEventListener("click", (e) => {
    if (e.target === lightboxBackdrop) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lightboxBackdrop.classList.contains("open")) {
      closeLightbox();
    }
  });

  // Delegated click handler for any .receipt-thumb or .chat-photo
  document.addEventListener("click", (e) => {
    const img = e.target.closest("[data-lightbox-src]");
    if (img) {
      openLightbox(img.getAttribute("data-lightbox-src"), img.getAttribute("data-lightbox-caption") || "");
    }
  });

  // =========================================================================
  // Auth & PIN Gate
  // =========================================================================
  function getStoredParticipantId() {
    return sessionStorage.getItem(PART_AUTH_KEY) || localStorage.getItem(PART_AUTH_KEY) || "";
  }

  function renderPinGate() {
    const activeList = (appData.participants || []).filter((p) => p.active !== false);
    gateParticipantSelect.innerHTML =
      '<option value="">Katılımcı seçin...</option>' +
      activeList
        .map((p) => `<option value="${KasaApp.escapeHtml(p.id)}">${KasaApp.escapeHtml(p.name)}</option>`)
        .join("");

    pinGateSection.classList.remove("hidden");
    appShell.classList.add("hidden");
  }

  function tryAuthenticateSession() {
    const pid = getStoredParticipantId();
    const found = (appData.participants || []).find((p) => p.id === pid && p.active !== false);
    if (found) {
      currentParticipant = found;
      pinGateSection.classList.add("hidden");
      appShell.classList.remove("hidden");
      setupFormDefaults();
      renderAll();
      return true;
    }
    currentParticipant = null;
    renderPinGate();
    return false;
  }

  gateLoginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    gateError.classList.add("hidden");
    const pid = gateParticipantSelect.value;
    const pin = (gatePinInput.value || "").trim();
    const person = (appData.participants || []).find((p) => p.id === pid && p.active !== false);

    if (!person) {
      gateError.textContent = "Lütfen adınızı seçin.";
      gateError.classList.remove("hidden");
      return;
    }
    if (!pin || pin !== String(person.pin || "")) {
      gateError.textContent = "PIN kodu hatalı.";
      gateError.classList.remove("hidden");
      gatePinInput.select();
      return;
    }

    sessionStorage.setItem(PART_AUTH_KEY, person.id);
    if (gateRememberCheck.checked) {
      localStorage.setItem(PART_AUTH_KEY, person.id);
    } else {
      localStorage.removeItem(PART_AUTH_KEY);
    }

    tryAuthenticateSession();
  });

  logoutBtn.addEventListener("click", () => {
    sessionStorage.removeItem(PART_AUTH_KEY);
    localStorage.removeItem(PART_AUTH_KEY);
    window.location.href = "./index.html?logout=1&role=participant";
  });

  // =========================================================================
  // Tabs
  // =========================================================================
  function switchTab(tabName) {
    activeTab = tabName;
    tabButtons.forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== "tab-" + tabName);
    });

    if (tabName === "messages") {
      markAdminMessagesAsRead();
      scrollChatToBottom();
    }
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // =========================================================================
  // Form Setup & Dynamic Fields
  // =========================================================================
  function setupFormDefaults() {
    if (!txDate.value) {
      txDate.value = todayISO();
    }
    renderCategoryOptions();
    renderRecipientOptions();
    initSplitSelection();
    updateFormFieldVisibility();
  }

  function renderCategoryOptions() {
    const prev = txCategory.value;
    const cats = appData.categories && appData.categories.length > 0 ? appData.categories : ["Diğer"];
    txCategory.innerHTML = cats
      .map((c) => `<option value="${KasaApp.escapeHtml(c)}">${KasaApp.escapeHtml(c)}</option>`)
      .join("");
    if (prev && cats.includes(prev)) {
      txCategory.value = prev;
    }
  }

  function renderRecipientOptions() {
    const others = (appData.participants || []).filter(
      (p) => p.active !== false && (!currentParticipant || p.id !== currentParticipant.id)
    );
    txRecipient.innerHTML =
      '<option value="">Ortak Kasa / Genel Borç Ödemesi</option>' +
      others
        .map((p) => `<option value="${KasaApp.escapeHtml(p.id)}">${KasaApp.escapeHtml(p.name)}</option>`)
        .join("");
  }

  function initSplitSelection() {
    const active = (appData.participants || []).filter((p) => p.active !== false);
    if (selectedSplitIds.size === 0) {
      active.forEach((p) => selectedSplitIds.add(p.id));
    }
    renderSplitChips();
  }

  function renderSplitChips() {
    const active = (appData.participants || []).filter((p) => p.active !== false);
    txSplitChips.innerHTML = active
      .map((p) => {
        const sel = selectedSplitIds.has(p.id) ? "selected" : "";
        return `<button type="button" class="chip ${sel}" data-split-id="${KasaApp.escapeHtml(p.id)}">${KasaApp.escapeHtml(p.name)}</button>`;
      })
      .join("");
  }

  txSplitChips.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-split-id]");
    if (!chip) return;
    const pid = chip.getAttribute("data-split-id");
    if (selectedSplitIds.has(pid)) {
      if (selectedSplitIds.size > 1) selectedSplitIds.delete(pid);
    } else {
      selectedSplitIds.add(pid);
    }
    renderSplitChips();
  });

  function updateFormFieldVisibility() {
    const type = txType.value;
    const pool = txPool.value;

    if (type === "settlement") {
      txPoolGroup.classList.add("hidden");
      txRecipientGroup.classList.remove("hidden");
      txSplitGroup.classList.add("hidden");
      if (Array.from(txCategory.options).some((o) => o.value === "Borç Ödemesi")) {
        txCategory.value = "Borç Ödemesi";
      }
    } else if (type === "income") {
      txPoolGroup.classList.remove("hidden");
      txRecipientGroup.classList.add("hidden");
      txSplitGroup.classList.add("hidden");
      if (Array.from(txCategory.options).some((o) => o.value === "Gelir / Katkı")) {
        txCategory.value = "Gelir / Katkı";
      }
    } else {
      txPoolGroup.classList.remove("hidden");
      txRecipientGroup.classList.add("hidden");
      txSplitGroup.classList.toggle("hidden", pool !== "shared");
    }
  }

  txType.addEventListener("change", updateFormFieldVisibility);
  txPool.addEventListener("change", updateFormFieldVisibility);

  // =========================================================================
  // Receipt OCR Auto-Fill & Duplicate Blocker
  // =========================================================================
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

  function resetReceiptOcrState() {
    receiptState.ocrToken += 1;
    receiptState.duplicateBlocked = false;
    receiptState.duplicateInfo = null;
    receiptState.dHash = "";
    receiptState.sha256 = "";
    receiptState.receiptNo = "";
    receiptState.merchant = "";
    receiptState.isScanning = false;

    if (txOcrActions) txOcrActions.classList.add("hidden");
    if (txRescanBtn) txRescanBtn.disabled = false;
    if (txOcrStatus) {
      txOcrStatus.className = "ocr-status-box hidden";
      txOcrStatus.innerHTML = "";
    }
    if (txDuplicateAlert) {
      txDuplicateAlert.className = "ocr-status-box is-duplicate hidden";
      txDuplicateAlert.innerHTML = "";
    }
    txSubmitBtn.disabled = false;
  }

  function setOcrStatusBox(modeClass, html) {
    if (txDuplicateAlert) txDuplicateAlert.classList.add("hidden");
    if (!txOcrStatus) return;
    txOcrStatus.className = "ocr-status-box " + modeClass;
    txOcrStatus.innerHTML = html;
  }

  function showDuplicateAlert(dup) {
    receiptState.duplicateBlocked = true;
    receiptState.duplicateInfo = dup || { duplicate: true, reason: "Bu fiş daha önce yüklenmiş." };

    if (txOcrStatus) txOcrStatus.classList.add("hidden");
    if (txDuplicateAlert) {
      const existing = (dup && dup.existingTx) || null;
      const personMap = getPersonMap();
      const reasonText = (dup && dup.reason) || "Bu fiş daha önce sisteme yüklenmiş.";
      let detailsHtml = "";

      if (existing) {
        const pName = (personMap[existing.personId] && personMap[existing.personId].name) || "Bilinmeyen";
        const dateStr = existing.date ? KasaApp.formatDateTR(existing.date) : "—";
        const amountStr = KasaApp.formatCurrency(existing.amount || 0, appData.currency);
        const noteStr = existing.note || existing.category || "—";
        detailsHtml = `
          <div class="ocr-duplicate-details">
            <div><strong>Önceki Kayıt Tarihi:</strong> <span class="mono">${KasaApp.escapeHtml(dateStr)}</span></div>
            <div><strong>Tutar:</strong> <span class="mono fw-700">${KasaApp.escapeHtml(amountStr)}</span></div>
            <div><strong>Ekleyen Kişi:</strong> ${KasaApp.escapeHtml(pName)}</div>
            <div><strong>Açıklama:</strong> ${KasaApp.escapeHtml(noteStr)}</div>
          </div>
        `;
      }

      txDuplicateAlert.className = "ocr-status-box is-duplicate";
      txDuplicateAlert.innerHTML = `
        <div class="ocr-status-title">🚫 Mükerrer Fiş Engellendi!</div>
        <div class="ocr-status-meta">${KasaApp.escapeHtml(reasonText)}</div>
        ${detailsHtml}
        <div class="ocr-status-meta"><strong>Kayıt engellendi:</strong> Aynı fiş ikinci kez eklenemez. Farklı bir fiş seçin veya fotoğrafı kaldırın.</div>
      `;
    }
    txSubmitBtn.disabled = true;
  }

  function selectMatchingCategory(catName) {
    if (!catName) return false;
    const target = String(catName).trim();
    const targetLower = target.toLocaleLowerCase("tr-TR");
    const opts = Array.from(txCategory.options);
    const exact = opts.find((o) => o.value === target);
    if (exact) {
      txCategory.value = exact.value;
      return true;
    }
    const fuzzy = opts.find((o) => o.value.toLocaleLowerCase("tr-TR") === targetLower);
    if (fuzzy) {
      txCategory.value = fuzzy.value;
      return true;
    }
    return false;
  }

  async function runReceiptFingerprintAndOcr(file) {
    if (!file) return;
    const token = ++receiptState.ocrToken;
    receiptState.duplicateBlocked = false;
    receiptState.duplicateInfo = null;
    receiptState.dHash = "";
    receiptState.sha256 = "";
    receiptState.receiptNo = "";
    receiptState.merchant = "";
    receiptState.isScanning = true;
    txSubmitBtn.disabled = false;

    if (txDuplicateAlert) txDuplicateAlert.classList.add("hidden");
    if (txOcrActions) txOcrActions.classList.remove("hidden");
    if (txRescanBtn) txRescanBtn.disabled = true;

    try {
      // Step 1: Immediate Fingerprint & Layer 1 Duplicate Check
      if (typeof KasaApp.computeImageFingerprint === "function") {
        setOcrStatusBox(
          "is-scanning",
          `<div class="ocr-status-title">🔍 Fiş parmak izi kontrol ediliyor...</div>
           <div class="ocr-progress-track"><div class="ocr-progress-fill" style="width:12%;"></div></div>`
        );
        const fp = await KasaApp.computeImageFingerprint(file);
        if (token !== receiptState.ocrToken) return;

        if (fp) {
          receiptState.dHash = fp.dHash || "";
          receiptState.sha256 = fp.sha256 || "";
        }

        if (typeof KasaApp.findDuplicateReceipt === "function") {
          const dup1 = KasaApp.findDuplicateReceipt(
            appData,
            { dHash: receiptState.dHash, sha256: receiptState.sha256 },
            null
          );
          if (dup1 && dup1.duplicate) {
            showDuplicateAlert(dup1);
            showToast("Mükerrer fiş engellendi! Bu fiş daha önce yüklenmiş.", "error");
            return;
          }
        }
      }

      // Step 2: Automatic OCR Scan
      if (typeof KasaApp.scanReceiptPhoto !== "function") {
        setOcrStatusBox("is-warn", `<div class="ocr-status-title">ℹ️ Otomatik fiş okuma şu an kullanılamıyor.</div>`);
        return;
      }

      setOcrStatusBox(
        "is-scanning",
        `<div class="ocr-status-title">🔍 Fiş okunuyor... %0</div>
         <div class="ocr-progress-track"><div class="ocr-progress-fill" style="width:5%;"></div></div>`
      );

      const res = await KasaApp.scanReceiptPhoto(file, (p, msg) => {
        if (token !== receiptState.ocrToken) return;
        const { pct } = parseOcrProgress(p, msg);
        setOcrStatusBox(
          "is-scanning",
          `<div class="ocr-status-title">🔍 Fiş okunuyor... %${pct}</div>
           <div class="ocr-progress-track"><div class="ocr-progress-fill" style="width:${Math.max(6, pct)}%;"></div></div>`
        );
      });

      if (token !== receiptState.ocrToken) return;

      if (res && res.fingerprint) {
        if (!receiptState.dHash && res.fingerprint.dHash) receiptState.dHash = res.fingerprint.dHash;
        if (!receiptState.sha256 && res.fingerprint.sha256) receiptState.sha256 = res.fingerprint.sha256;
      }

      if (res) {
        receiptState.receiptNo = res.receiptNo || "";
        receiptState.merchant = res.merchant || "";

        // Auto-fill form fields (user can still review/adjust)
        if (res.amount && Number(res.amount) > 0) {
          txAmount.value = Number(res.amount).toFixed(2);
        }
        if (res.date && /^\d{4}-\d{2}-\d{2}$/.test(res.date)) {
          txDate.value = res.date;
        }
        if (res.category) {
          selectMatchingCategory(res.category);
        }
        const autoNote =
          (res.suggestedNote && String(res.suggestedNote).trim()) ||
          [res.merchant, res.receiptNo ? `(Fiş #${res.receiptNo})` : ""].filter(Boolean).join(" ").trim();
        if (autoNote) {
          txNote.value = autoNote;
        }
      }

      // Step 3: Layer 2 Duplicate Check (Fiş No / Date+Amount+Merchant)
      if (typeof KasaApp.findDuplicateReceipt === "function") {
        const candidate = {
          dHash: receiptState.dHash,
          sha256: receiptState.sha256,
          receiptNo: receiptState.receiptNo,
          amount: (res && Number(res.amount)) || parseFloat(String(txAmount.value || "").replace(",", ".")) || 0,
          date: (res && res.date) || txDate.value || "",
          merchant: receiptState.merchant
        };
        const dup2 = KasaApp.findDuplicateReceipt(appData, candidate, null);
        if (dup2 && dup2.duplicate) {
          showDuplicateAlert(dup2);
          showToast("Mükerrer fiş tespit edildi ve engellendi!", "error");
          return;
        }
      }

      // Step 4: Crisp Summary Badge
      const summaryParts = [];
      if (res && res.amount > 0) {
        summaryParts.push(KasaApp.formatCurrency(res.amount, appData.currency));
      }
      if (res && res.date) {
        summaryParts.push(KasaApp.formatDateTR(res.date));
      }
      if (res && res.merchant && res.receiptNo) {
        summaryParts.push(`${res.merchant} (Fiş #${res.receiptNo})`);
      } else if (res && res.merchant) {
        summaryParts.push(res.merchant);
      } else if (res && res.receiptNo) {
        summaryParts.push(`Fiş #${res.receiptNo}`);
      }

      if (res && res.ok && summaryParts.length > 0) {
        setOcrStatusBox(
          "is-success",
          `<div class="ocr-status-title">✅ Fiş okundu: ${KasaApp.escapeHtml(summaryParts.join(" · "))}</div>
           <div class="ocr-status-meta">Bilgiler otomatik dolduruldu; kaydetmeden önce düzenleyebilirsiniz.</div>`
        );
      } else {
        setOcrStatusBox(
          "is-warn",
          `<div class="ocr-status-title">⚠️ Fişten otomatik bilgi okunamadı</div>
           <div class="ocr-status-meta">Tutar, tarih ve açıklamayı elle girebilir veya "Fişi Tekrar Oku" deneyebilirsiniz.</div>`
        );
      }
    } catch (err) {
      if (token !== receiptState.ocrToken) return;
      setOcrStatusBox(
        "is-warn",
        `<div class="ocr-status-title">⚠️ Fiş okunurken sorun oluştu</div>
         <div class="ocr-status-meta">${KasaApp.escapeHtml((err && err.message) || "Bilgileri elle girebilirsiniz.")}</div>`
      );
    } finally {
      if (token === receiptState.ocrToken) {
        receiptState.isScanning = false;
        if (txRescanBtn) txRescanBtn.disabled = false;
      }
    }
  }

  // Transaction Photo Preview (Camera & Gallery)
  function handleTxPhotoSelected(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    pendingTxPhotoFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      txPhotoPreviewImg.src = reader.result;
      txPhotoPreviewWrap.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
    runReceiptFingerprintAndOcr(file);
  }
  txPhotoInput.addEventListener("change", () => handleTxPhotoSelected(txPhotoInput));
  if (txPhotoCameraInput) {
    txPhotoCameraInput.addEventListener("change", () => handleTxPhotoSelected(txPhotoCameraInput));
  }
  if (txRescanBtn) {
    txRescanBtn.addEventListener("click", () => {
      if (pendingTxPhotoFile) {
        runReceiptFingerprintAndOcr(pendingTxPhotoFile);
      }
    });
  }

  txPhotoRemoveBtn.addEventListener("click", () => {
    pendingTxPhotoFile = null;
    txPhotoInput.value = "";
    if (txPhotoCameraInput) txPhotoCameraInput.value = "";
    txPhotoPreviewImg.src = "";
    txPhotoPreviewWrap.classList.add("hidden");
    resetReceiptOcrState();
  });

  // Submit Transaction
  txForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentParticipant) return;

    // Hard Duplicate Guard #1: Check blocked flag
    if (receiptState.duplicateBlocked) {
      showDuplicateAlert(receiptState.duplicateInfo);
      showToast("Mükerrer fiş kaydedilemez! Lütfen farklı bir fiş seçin veya fotoğrafı kaldırın.", "error");
      return;
    }

    const amountVal = parseFloat(String(txAmount.value || "").replace(",", "."));
    if (!amountVal || amountVal <= 0) {
      showToast("Lütfen geçerli bir tutar girin.", "error");
      txAmount.focus();
      return;
    }

    const type = txType.value;
    const pool = type === "settlement" ? "shared" : txPool.value;
    const category = txCategory.value || "Diğer";
    const date = txDate.value || todayISO();
    const note = (txNote.value || "").trim();
    const recipientId = type === "settlement" ? (txRecipient.value || "") : "";
    const splitWith = type === "expense" && pool === "shared" ? Array.from(selectedSplitIds) : [];

    txSubmitBtn.disabled = true;
    txSubmitBtn.textContent = "Kaydediliyor...";

    try {
      // Hard Duplicate Guard #2: Re-verify fingerprint & duplicate check before saving
      if (pendingTxPhotoFile) {
        if (!receiptState.dHash && !receiptState.sha256 && typeof KasaApp.computeImageFingerprint === "function") {
          const fp = await KasaApp.computeImageFingerprint(pendingTxPhotoFile);
          if (fp) {
            receiptState.dHash = fp.dHash || "";
            receiptState.sha256 = fp.sha256 || "";
          }
        }
        if (typeof KasaApp.findDuplicateReceipt === "function") {
          const dupCheck = KasaApp.findDuplicateReceipt(
            appData,
            {
              dHash: receiptState.dHash,
              sha256: receiptState.sha256,
              receiptNo: receiptState.receiptNo,
              amount: amountVal,
              date,
              merchant: receiptState.merchant
            },
            null
          );
          if (dupCheck && dupCheck.duplicate) {
            showDuplicateAlert(dupCheck);
            showToast("Mükerrer fiş engellendi! Kayıt yapılmadı.", "error");
            return;
          }
        }
      }

      let photoUrl = "";
      let photoName = "";

      if (pendingTxPhotoFile) {
        txSubmitBtn.textContent = "Fotoğraf yükleniyor...";
        const up = await KasaApp.uploadPhoto(pendingTxPhotoFile, {
          personId: currentParticipant.id,
          personName: currentParticipant.name,
          date
        });
        if (up && up.ok) {
          photoUrl = up.photoUrl || "";
          photoName = up.photoName || "";
        }
      }

      const newTx = {
        id: KasaApp.generateId("tx"),
        date,
        createdAt: new Date().toISOString(),
        personId: currentParticipant.id,
        type,
        pool,
        splitWith,
        recipientId,
        category,
        amount: Math.round(amountVal * 100) / 100,
        note,
        photoUrl,
        photoName,
        receiptHash: pendingTxPhotoFile ? receiptState.dHash : "",
        receiptSha256: pendingTxPhotoFile ? receiptState.sha256 : "",
        receiptNo: pendingTxPhotoFile ? receiptState.receiptNo : "",
        receiptMerchant: pendingTxPhotoFile ? receiptState.merchant : "",
        createdBy: currentParticipant.id,
        notifiedAdmin: true,
        adminSeen: false
      };

      appData.transactions = [newTx].concat(appData.transactions || []);
      const res = await KasaApp.pushToRemote(appData);
      appData = res.data || appData;
      setSyncPill(res.mode);

      lastSavedTx = newTx;

      // Reset form inputs
      txAmount.value = "";
      txNote.value = "";
      pendingTxPhotoFile = null;
      txPhotoInput.value = "";
      if (txPhotoCameraInput) txPhotoCameraInput.value = "";
      txPhotoPreviewImg.src = "";
      txPhotoPreviewWrap.classList.add("hidden");
      resetReceiptOcrState();

      // Show one-click WhatsApp/Gmail notify banner
      const tMeta = getTypeMeta(newTx.type);
      postSaveNotifyTitle.textContent =
        `✅ ${KasaApp.formatCurrency(newTx.amount, appData.currency)} (${tMeta.label}) kaydedildi ve Ana Takipçiye bildirildi!`;
      postSaveNotifyBanner.classList.remove("hidden");

      KasaApp.playBeep();
      showToast("İşlem kaydedildi ve Ana Takipçiye bildirildi.", "success");
      renderAll();
    } catch (err) {
      showToast("Kayıt sırasında hata oluştu: " + (err.message || err), "error");
    } finally {
      txSubmitBtn.disabled = Boolean(receiptState.duplicateBlocked);
      txSubmitBtn.textContent = "💾 Kaydet ve Ana Takipçiye Bildir";
    }
  });

  function buildNotifyMessage(tx) {
    if (!tx || !currentParticipant) return "";
    const tMeta = getTypeMeta(tx.type);
    const pMeta = getPoolMeta(tx.pool);
    const lines = [
      `Merhaba ${appData.adminName || "Ana Takipçi"},`,
      `${currentParticipant.name} yeni bir kayıt ekledi:`,
      `• İşlem: ${tMeta.label} (${pMeta.label})`,
      `• Tutar: ${KasaApp.formatCurrency(tx.amount, appData.currency)}`,
      `• Kategori: ${tx.category}`,
      `• Tarih: ${KasaApp.formatDateTR(tx.date)}`
    ];
    if (tx.note) lines.push(`• Not: ${tx.note}`);
    if (tx.photoUrl && !tx.photoUrl.startsWith("data:")) {
      const fullUrl = tx.photoUrl.startsWith("http") ? tx.photoUrl : (window.location.origin + tx.photoUrl);
      lines.push(`• Fiş Fotoğrafı: ${fullUrl}`);
    } else if (tx.photoUrl) {
      lines.push(`• Fiş Fotoğrafı: Uygulama içinde yüklendi.`);
    }
    return lines.join("\n");
  }

  notifyAdminWaBtn.addEventListener("click", () => {
    KasaApp.openWhatsApp(appData.adminPhone || "", buildNotifyMessage(lastSavedTx));
  });

  if (notifyAdminGmailBtn) {
    notifyAdminGmailBtn.addEventListener("click", () => {
      const subject = `${appData.appName || "Ortak Kasa"} — Yeni Kayıt (${currentParticipant ? currentParticipant.name : ""})`;
      KasaApp.openGmail(appData.adminEmail || "", subject, buildNotifyMessage(lastSavedTx));
    });
  }

  dismissNotifyBannerBtn.addEventListener("click", () => {
    postSaveNotifyBanner.classList.add("hidden");
  });

  // =========================================================================
  // Render KPIs, Personal History, Shared Pool, Private Messages
  // =========================================================================
  function renderHeaderAndKPIs() {
    if (!currentParticipant) return;

    headerAppName.textContent = appData.appName || "Ortak Kasa & Harcama Takip";
    document.title = `${currentParticipant.name} — ${appData.appName || "Ortak Kasa"}`;
    userNameLabel.textContent = currentParticipant.name;
    userAvatar.textContent = currentParticipant.name.trim().charAt(0).toUpperCase();
    userAvatar.style.background = currentParticipant.color || "#0F3D3E";
    adminNameInChat.textContent = appData.adminName || "Ana Takipçi";

    const balances = KasaApp.computeBalances(appData);
    const me = balances.byPerson[currentParticipant.id] || {
      totalIn: 0,
      totalOut: 0,
      sharedPaid: 0,
      sharedShare: 0,
      netBalance: 0,
      debtAmount: 0,
      creditAmount: 0,
      unreadMessages: 0
    };

    const cur = appData.currency || "TRY";
    kpiTotalIn.textContent = KasaApp.formatCurrency(me.totalIn, cur);
    kpiTotalOut.textContent = KasaApp.formatCurrency(me.totalOut, cur);
    kpiSharedShare.textContent = KasaApp.formatCurrency(me.sharedShare, cur);
    kpiSharedPaidSub.textContent = `Ödediğim ortak: ${KasaApp.formatCurrency(me.sharedPaid, cur)}`;

    if (me.debtAmount > 0) {
      kpiNetValue.textContent = "-" + KasaApp.formatCurrency(me.debtAmount, cur);
      kpiNetBadge.className = "badge badge-debt";
      kpiNetBadge.textContent = "Borçlu";
      kpiNetSub.textContent = "Ödemeniz gereken net tutar";
    } else if (me.creditAmount > 0) {
      kpiNetValue.textContent = "+" + KasaApp.formatCurrency(me.creditAmount, cur);
      kpiNetBadge.className = "badge badge-credit";
      kpiNetBadge.textContent = "Alacaklı";
      kpiNetSub.textContent = "Ortak kasadan alacağınız net tutar";
    } else {
      kpiNetValue.textContent = KasaApp.formatCurrency(0, cur);
      kpiNetBadge.className = "badge badge-neutral";
      kpiNetBadge.textContent = "Dengede";
      kpiNetSub.textContent = "Borç veya alacağınız bulunmuyor";
    }

    // Unread admin messages badge
    const unread = me.unreadMessages || 0;
    if (unread > 0) {
      unreadMsgBadge.textContent = String(unread);
      unreadMsgBadge.classList.remove("hidden");
    } else {
      unreadMsgBadge.classList.add("hidden");
    }
    lastKnownUnreadAdminCount = unread;
  }

  function renderPhotoThumb(tx, personName) {
    const safePhoto = sanitizePhotoUrl(tx.photoUrl);
    if (!safePhoto) return '<span class="text-muted">—</span>';
    const caption = `${KasaApp.formatDateTR(tx.date)} • ${personName} • ${KasaApp.formatCurrency(tx.amount, appData.currency)}${tx.note ? " — " + tx.note : ""}`;
    return `<img src="${KasaApp.escapeHtml(safePhoto)}" class="receipt-thumb" alt="Fiş" data-lightbox-src="${KasaApp.escapeHtml(safePhoto)}" data-lightbox-caption="${KasaApp.escapeHtml(caption)}" loading="lazy" />`;
  }

  function renderMyHistory() {
    if (!currentParticipant) return;
    const personMap = getPersonMap();
    const myId = currentParticipant.id;
    const cur = appData.currency || "TRY";

    const list = (appData.transactions || [])
      .filter((tx) => {
        if (tx.personId === myId || tx.recipientId === myId) return true;
        if (tx.type === "expense" && tx.pool === "shared") {
          const split = Array.isArray(tx.splitWith) ? tx.splitWith : [];
          return split.length === 0 || split.includes(myId);
        }
        return false;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));

    myHistoryCountBadge.textContent = `${list.length} işlem`;

    if (list.length === 0) {
      myHistoryTableBody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><div class="empty-state-icon">📭</div><p class="empty-state-title">Henüz hareket kaydınız yok</p><span>Yukarıdaki sekmeden ilk harcamanızı veya fişinizi ekleyebilirsiniz.</span></div></td></tr>`;
      myHistoryMobileList.innerHTML = `<div class="empty-state"><div class="empty-state-icon">📭</div><p class="empty-state-title">Henüz hareket kaydınız yok</p></div>`;
      return;
    }

    myHistoryTableBody.innerHTML = list
      .map((tx) => {
        const tMeta = getTypeMeta(tx.type);
        const pMeta = getPoolMeta(tx.pool);
        const actorName = (personMap[tx.personId] && personMap[tx.personId].name) || "Bilinmeyen";
        const isMine = tx.personId === myId;
        const roleHint = !isMine
          ? `<div class="form-hint">Ödeyen: ${KasaApp.escapeHtml(actorName)}</div>`
          : (tx.recipientId && personMap[tx.recipientId]
            ? `<div class="form-hint">Kime: ${KasaApp.escapeHtml(personMap[tx.recipientId].name)}</div>`
            : "");

        const statusBadge = tx.adminSeen
          ? '<span class="badge badge-income">✓ Görüldü</span>'
          : '<span class="badge badge-warning">⏳ Bildirildi</span>';

        return `
          <tr>
            <td class="mono">${KasaApp.escapeHtml(KasaApp.formatDateTR(tx.date))}</td>
            <td>
              <span class="badge ${tMeta.badge}">${tMeta.label}</span>
              <span class="badge ${pMeta.badge}">${pMeta.label}</span>
            </td>
            <td>
              <div class="fw-600">${KasaApp.escapeHtml(tx.category)}</div>
              ${tx.note ? `<div class="form-hint">${KasaApp.escapeHtml(tx.note)}</div>` : ""}
              ${roleHint}
            </td>
            <td>${renderPhotoThumb(tx, actorName)}</td>
            <td>${statusBadge}</td>
            <td class="text-right mono fw-700 ${tMeta.cls}">${tMeta.sign}${KasaApp.escapeHtml(KasaApp.formatCurrency(tx.amount, cur))}</td>
          </tr>
        `;
      })
      .join("");

    myHistoryMobileList.innerHTML = list
      .map((tx) => {
        const tMeta = getTypeMeta(tx.type);
        const pMeta = getPoolMeta(tx.pool);
        const actorName = (personMap[tx.personId] && personMap[tx.personId].name) || "Bilinmeyen";
        const statusBadge = tx.adminSeen
          ? '<span class="badge badge-income">✓ Görüldü</span>'
          : '<span class="badge badge-warning">⏳ Bildirildi</span>';

        return `
          <article class="tx-mobile-card">
            <div class="tx-mobile-top">
              <div>
                <div class="fw-700">${KasaApp.escapeHtml(tx.category)}</div>
                <div class="tx-mobile-meta">
                  <span class="mono">${KasaApp.escapeHtml(KasaApp.formatDateTR(tx.date))}</span>
                  <span>• ${KasaApp.escapeHtml(actorName)}</span>
                </div>
              </div>
              <div class="mono fw-700 ${tMeta.cls}">${tMeta.sign}${KasaApp.escapeHtml(KasaApp.formatCurrency(tx.amount, cur))}</div>
            </div>
            ${tx.note ? `<div class="form-hint">${KasaApp.escapeHtml(tx.note)}</div>` : ""}
            <div class="flex items-center justify-between gap-2">
              <div class="flex flex-wrap gap-1">
                <span class="badge ${tMeta.badge}">${tMeta.label}</span>
                <span class="badge ${pMeta.badge}">${pMeta.label}</span>
                ${statusBadge}
              </div>
              ${tx.photoUrl ? renderPhotoThumb(tx, actorName) : ""}
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderSharedPool() {
    const personMap = getPersonMap();
    const cur = appData.currency || "TRY";
    const q = (poolSearchInput.value || "").trim().toLocaleLowerCase("tr-TR");
    const typeF = poolTypeFilter.value;
    const monthF = poolMonthFilter.value;

    const list = (appData.transactions || [])
      .filter((tx) => tx.pool === "shared")
      .filter((tx) => !typeF || tx.type === typeF)
      .filter((tx) => !monthF || String(tx.date || "").startsWith(monthF))
      .filter((tx) => {
        if (!q) return true;
        const pName = (personMap[tx.personId] && personMap[tx.personId].name) || "";
        const hay = `${pName} ${tx.category} ${tx.note}`.toLocaleLowerCase("tr-TR");
        return hay.includes(q);
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));

    const sharedExpenseSum = list
      .filter((tx) => tx.type === "expense")
      .reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0);

    poolTotalBadge.textContent = `Ortak Gider: ${KasaApp.formatCurrency(sharedExpenseSum, cur)} (${list.length})`;

    if (list.length === 0) {
      poolTableBody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><div class="empty-state-icon">🏦</div><p class="empty-state-title">Ortak havuz kaydı bulunamadı</p><span>Filtreleri temizleyebilir veya yeni ortak harcama ekleyebilirsiniz.</span></div></td></tr>`;
      poolMobileList.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🏦</div><p class="empty-state-title">Ortak havuz kaydı bulunamadı</p></div>`;
      return;
    }

    poolTableBody.innerHTML = list
      .map((tx) => {
        const tMeta = getTypeMeta(tx.type);
        const actorName = (personMap[tx.personId] && personMap[tx.personId].name) || "Bilinmeyen";
        return `
          <tr>
            <td class="mono">${KasaApp.escapeHtml(KasaApp.formatDateTR(tx.date))}</td>
            <td class="fw-600">${KasaApp.escapeHtml(actorName)}</td>
            <td><span class="badge ${tMeta.badge}">${tMeta.label}</span></td>
            <td>
              <div class="fw-600">${KasaApp.escapeHtml(tx.category)}</div>
              ${tx.note ? `<div class="form-hint">${KasaApp.escapeHtml(tx.note)}</div>` : ""}
            </td>
            <td>${renderPhotoThumb(tx, actorName)}</td>
            <td class="text-right mono fw-700 ${tMeta.cls}">${tMeta.sign}${KasaApp.escapeHtml(KasaApp.formatCurrency(tx.amount, cur))}</td>
          </tr>
        `;
      })
      .join("");

    poolMobileList.innerHTML = list
      .map((tx) => {
        const tMeta = getTypeMeta(tx.type);
        const actorName = (personMap[tx.personId] && personMap[tx.personId].name) || "Bilinmeyen";
        return `
          <article class="tx-mobile-card">
            <div class="tx-mobile-top">
              <div>
                <div class="fw-700">${KasaApp.escapeHtml(actorName)}</div>
                <div class="tx-mobile-meta">
                  <span class="mono">${KasaApp.escapeHtml(KasaApp.formatDateTR(tx.date))}</span>
                  <span>• ${KasaApp.escapeHtml(tx.category)}</span>
                </div>
              </div>
              <div class="mono fw-700 ${tMeta.cls}">${tMeta.sign}${KasaApp.escapeHtml(KasaApp.formatCurrency(tx.amount, cur))}</div>
            </div>
            ${tx.note ? `<div class="form-hint">${KasaApp.escapeHtml(tx.note)}</div>` : ""}
            <div class="flex items-center justify-between gap-2">
              <span class="badge ${tMeta.badge}">${tMeta.label}</span>
              ${tx.photoUrl ? renderPhotoThumb(tx, actorName) : ""}
            </div>
          </article>
        `;
      })
      .join("");
  }

  poolSearchInput.addEventListener("input", renderSharedPool);
  poolTypeFilter.addEventListener("change", renderSharedPool);
  poolMonthFilter.addEventListener("change", renderSharedPool);
  poolClearFiltersBtn.addEventListener("click", () => {
    poolSearchInput.value = "";
    poolTypeFilter.value = "";
    poolMonthFilter.value = "";
    renderSharedPool();
  });

  // =========================================================================
  // Private Messages with Ana Takipçi
  // =========================================================================
  function renderMessages() {
    if (!currentParticipant) return;
    const thread = (appData.privateMessages || [])
      .filter((m) => m.participantId === currentParticipant.id)
      .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));

    if (thread.length === 0) {
      chatMessagesList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">💬</div>
          <p class="empty-state-title">Henüz özel mesaj yok</p>
          <span>Ana Takipçiye özel not veya fiş fotoğrafı göndermek için aşağıdan yazabilirsiniz.</span>
        </div>
      `;
      return;
    }

    const adminLabel = appData.adminName || "Ana Takipçi";
    chatMessagesList.innerHTML = thread
      .map((msg) => {
        const isMe = msg.from === "participant";
        const sender = isMe ? currentParticipant.name : adminLabel;
        const caption = `${sender} • ${KasaApp.formatDateTimeTR(msg.createdAt)}`;
        const safePhoto = sanitizePhotoUrl(msg.photoUrl);
        return `
          <div class="chat-bubble ${isMe ? "from-me" : "from-other"}">
            <div class="chat-sender">${KasaApp.escapeHtml(sender)}</div>
            ${msg.text ? `<div>${KasaApp.escapeHtml(msg.text).replace(/\n/g, "<br>")}</div>` : ""}
            ${
              safePhoto
                ? `<img src="${KasaApp.escapeHtml(safePhoto)}" class="chat-photo" alt="Mesaj fotoğrafı" data-lightbox-src="${KasaApp.escapeHtml(safePhoto)}" data-lightbox-caption="${KasaApp.escapeHtml(caption)}" loading="lazy" />`
                : ""
            }
            <div class="chat-meta">${KasaApp.escapeHtml(KasaApp.formatDateTimeTR(msg.createdAt))}</div>
          </div>
        `;
      })
      .join("");
  }

  function scrollChatToBottom() {
    setTimeout(() => {
      chatMessagesList.scrollTop = chatMessagesList.scrollHeight;
    }, 30);
  }

  async function markAdminMessagesAsRead() {
    if (!currentParticipant) return;
    let changed = false;
    (appData.privateMessages || []).forEach((m) => {
      if (m.participantId === currentParticipant.id && m.from === "admin" && !m.readByParticipant) {
        m.readByParticipant = true;
        changed = true;
      }
    });
    if (changed) {
      renderHeaderAndKPIs();
      try {
        const res = await KasaApp.pushToRemote(appData);
        appData = res.data || appData;
        setSyncPill(res.mode);
      } catch (_) {}
    }
  }

  chatPhotoInput.addEventListener("change", () => {
    const file = chatPhotoInput.files && chatPhotoInput.files[0];
    if (!file) return;
    pendingChatPhotoFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      chatPhotoPreviewImg.src = reader.result;
      chatPhotoPreviewWrap.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
  });

  chatPhotoRemoveBtn.addEventListener("click", () => {
    pendingChatPhotoFile = null;
    chatPhotoInput.value = "";
    chatPhotoPreviewImg.src = "";
    chatPhotoPreviewWrap.classList.add("hidden");
  });

  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentParticipant) return;
    const text = (chatTextInput.value || "").trim();
    if (!text && !pendingChatPhotoFile) {
      showToast("Lütfen bir mesaj yazın veya fotoğraf seçin.", "warning");
      return;
    }

    chatSendBtn.disabled = true;
    chatSendBtn.textContent = "Gönderiliyor...";

    try {
      let photoUrl = "";
      let photoName = "";
      if (pendingChatPhotoFile) {
        const up = await KasaApp.uploadPhoto(pendingChatPhotoFile, {
          personId: currentParticipant.id,
          type: "privateMessage"
        });
        if (up && up.ok) {
          photoUrl = up.photoUrl || "";
          photoName = up.photoName || "";
        }
      }

      const newMsg = {
        id: KasaApp.generateId("msg"),
        participantId: currentParticipant.id,
        from: "participant",
        text,
        photoUrl,
        photoName,
        createdAt: new Date().toISOString(),
        readByAdmin: false,
        readByParticipant: true
      };

      appData.privateMessages = (appData.privateMessages || []).concat([newMsg]);
      const res = await KasaApp.pushToRemote(appData);
      appData = res.data || appData;
      setSyncPill(res.mode);

      chatTextInput.value = "";
      pendingChatPhotoFile = null;
      chatPhotoInput.value = "";
      chatPhotoPreviewImg.src = "";
      chatPhotoPreviewWrap.classList.add("hidden");

      renderMessages();
      scrollChatToBottom();
      showToast("Özel mesajınız Ana Takipçiye gönderildi.", "success");
    } catch (err) {
      showToast("Mesaj gönderilemedi: " + (err.message || err), "error");
    } finally {
      chatSendBtn.disabled = false;
      chatSendBtn.textContent = "Gönder →";
    }
  });

  chatQuickWaBtn.addEventListener("click", () => {
    const msg = `Merhaba ${appData.adminName || "Ana Takipçi"}, ben ${currentParticipant ? currentParticipant.name : ""}. Ortak kasa hakkında yazıyorum.`;
    KasaApp.openWhatsApp(appData.adminPhone || "", msg);
  });

  if (chatQuickGmailBtn) {
    chatQuickGmailBtn.addEventListener("click", () => {
      const subject = `${appData.appName || "Ortak Kasa"} — ${currentParticipant ? currentParticipant.name : ""} Mesajı`;
      const body = `Merhaba ${appData.adminName || "Ana Takipçi"},\n\n`;
      KasaApp.openGmail(appData.adminEmail || "", subject, body);
    });
  }

  // =========================================================================
  // Render All & Sync
  // =========================================================================
  function renderAll() {
    if (!currentParticipant) return;
    // Refresh currentParticipant reference in case admin updated name/color/phone
    const refreshed = (appData.participants || []).find((p) => p.id === currentParticipant.id && p.active !== false);
    if (!refreshed) {
      tryAuthenticateSession();
      return;
    }
    currentParticipant = refreshed;

    renderCategoryOptions();
    renderRecipientOptions();
    renderSplitChips();
    renderHeaderAndKPIs();
    renderMyHistory();
    renderSharedPool();
    renderMessages();
  }

  async function syncData(silent) {
    if (!silent) setSyncPill("syncing");
    try {
      const prevUnread = lastKnownUnreadAdminCount;
      const res = await KasaApp.syncFromRemote();
      if (res && res.data) {
        appData = res.data;
      }
      setSyncPill(res ? res.mode : "offline");

      if (currentParticipant) {
        renderAll();
        if (activeTab === "messages") {
          markAdminMessagesAsRead();
        } else if (silent && lastKnownUnreadAdminCount > prevUnread) {
          KasaApp.playBeep("alert");
          showToast("Ana Takipçiden yeni özel mesajınız var!", "info");
        }
      } else {
        tryAuthenticateSession();
      }
      if (!silent) showToast("Veriler güncellendi.", "info");
    } catch (_) {
      setSyncPill("offline");
    }
  }

  syncNowBtn.addEventListener("click", () => syncData(false));

  // Register Service Worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  // Init
  async function init() {
    tryAuthenticateSession();
    await syncData(true);

    // Gentle background refresh every 30s when page is visible
    setInterval(() => {
      if (document.visibilityState === "visible" && currentParticipant) {
        syncData(true);
      }
    }, 30000);
  }

  init();
})();
