/**
 * Ortak Kasa & Harcama Takip — Giriş Portalı (index.js)
 */
(function () {
  "use strict";

  const ADMIN_AUTH_KEY = "ortak_kasa_admin_auth";
  const PART_AUTH_KEY = "ortak_kasa_participant_id";

  const PARTICIPANT_COLORS = [
    "#0F3D3E", "#C84B31", "#D97706", "#15803D",
    "#1D4ED8", "#7C3AED", "#BE185D", "#0E7490"
  ];

  let appData = KasaApp.loadLocalData();
  let deferredInstallPrompt = null;

  // DOM Elements
  const portalAppName = document.getElementById("portalAppName");
  const syncStatusPill = document.getElementById("syncStatusPill");
  const syncStatusText = document.getElementById("syncStatusText");
  const pwaInstallBtn = document.getElementById("pwaInstallBtn");
  const portalError = document.getElementById("portalError");
  const portalSummaryInfo = document.getElementById("portalSummaryInfo");

  const roleTabAdmin = document.getElementById("roleTabAdmin");
  const roleTabParticipant = document.getElementById("roleTabParticipant");
  const adminLoginForm = document.getElementById("adminLoginForm");
  const participantSection = document.getElementById("participantSection");

  const adminPasswordInput = document.getElementById("adminPasswordInput");
  const adminRememberCheck = document.getElementById("adminRememberCheck");

  const partModeLoginBtn = document.getElementById("partModeLoginBtn");
  const partModeRegisterBtn = document.getElementById("partModeRegisterBtn");
  const participantLoginForm = document.getElementById("participantLoginForm");
  const participantRegisterForm = document.getElementById("participantRegisterForm");

  const participantSelect = document.getElementById("participantSelect");
  const participantPinInput = document.getElementById("participantPinInput");
  const participantRememberCheck = document.getElementById("participantRememberCheck");

  const regNameInput = document.getElementById("regNameInput");
  const regPinInput = document.getElementById("regPinInput");
  const regPhoneInput = document.getElementById("regPhoneInput");
  const regEmailInput = document.getElementById("regEmailInput");
  const regRememberCheck = document.getElementById("regRememberCheck");
  const participantRegisterBtn = document.getElementById("participantRegisterBtn");

  function showError(msg) {
    if (!msg) {
      portalError.textContent = "";
      portalError.classList.add("hidden");
      return;
    }
    portalError.textContent = msg;
    portalError.classList.remove("hidden");
  }

  function showToast(message, type) {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast toast-" + (type || "info");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3400);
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
      syncStatusText.textContent = "Bağlanıyor...";
    } else {
      syncStatusPill.classList.add("is-offline");
      syncStatusText.textContent = "Çevrimdışı (Yerel)";
    }
  }

  function renderParticipantOptions() {
    const activeList = (appData.participants || []).filter((p) => p.active !== false);
    const prevValue = participantSelect.value;

    if (activeList.length === 0) {
      participantSelect.innerHTML = '<option value="">Henüz katılımcı yok — Yeni Kayıt oluşturun</option>';
      return;
    }

    participantSelect.innerHTML =
      '<option value="">Katılımcı seçin...</option>' +
      activeList
        .map((p) => `<option value="${KasaApp.escapeHtml(p.id)}">${KasaApp.escapeHtml(p.name)}</option>`)
        .join("");

    if (prevValue && activeList.some((p) => p.id === prevValue)) {
      participantSelect.value = prevValue;
    } else if (activeList.length > 0) {
      // Pre-select remembered participant if any
      const remembered = localStorage.getItem(PART_AUTH_KEY) || sessionStorage.getItem(PART_AUTH_KEY);
      if (remembered && activeList.some((p) => p.id === remembered)) {
        participantSelect.value = remembered;
      }
    }
  }

  function updateSummaryUI() {
    if (appData.appName) {
      portalAppName.textContent = appData.appName;
      document.title = "Giriş Portalı — " + appData.appName;
    }
    const pCount = (appData.participants || []).filter((p) => p.active !== false).length;
    const tCount = (appData.transactions || []).length;
    portalSummaryInfo.textContent = `${pCount} aktif katılımcı • ${tCount} kayıtlı işlem`;
    renderParticipantOptions();
  }

  function switchRole(role) {
    showError("");
    const isAdmin = role === "admin";
    roleTabAdmin.classList.toggle("active", isAdmin);
    roleTabAdmin.setAttribute("aria-selected", String(isAdmin));
    roleTabParticipant.classList.toggle("active", !isAdmin);
    roleTabParticipant.setAttribute("aria-selected", String(!isAdmin));

    adminLoginForm.classList.toggle("hidden", !isAdmin);
    participantSection.classList.toggle("hidden", isAdmin);

    if (isAdmin) {
      adminPasswordInput.focus();
    }
  }

  function switchParticipantMode(mode) {
    showError("");
    const isLogin = mode === "login";
    partModeLoginBtn.classList.toggle("active", isLogin);
    partModeRegisterBtn.classList.toggle("active", !isLogin);
    participantLoginForm.classList.toggle("hidden", !isLogin);
    participantRegisterForm.classList.toggle("hidden", isLogin);
  }

  // Auto-redirect if user already chose "Beni Hatırla" (unless ?logout=1 or ?switch=1)
  function checkExistingSession() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("switch") === "1" || params.get("logout") === "1") {
      if (params.get("logout") === "1") {
        localStorage.removeItem(ADMIN_AUTH_KEY);
        sessionStorage.removeItem(ADMIN_AUTH_KEY);
        localStorage.removeItem(PART_AUTH_KEY);
        sessionStorage.removeItem(PART_AUTH_KEY);
      }
      if (params.get("role") === "participant") {
        switchRole("participant");
      }
      return;
    }

    if (params.get("role") === "participant") {
      switchRole("participant");
      return;
    }

    if (localStorage.getItem(ADMIN_AUTH_KEY) === "1") {
      window.location.href = "./yonetici.html";
      return;
    }
    const savedPartId = localStorage.getItem(PART_AUTH_KEY);
    if (savedPartId && (appData.participants || []).some((p) => p.id === savedPartId && p.active !== false)) {
      window.location.href = "./katilimci.html";
    }
  }

  // Event: Role Tabs
  roleTabAdmin.addEventListener("click", () => switchRole("admin"));
  roleTabParticipant.addEventListener("click", () => switchRole("participant"));

  // Event: Participant Sub-Tabs
  partModeLoginBtn.addEventListener("click", () => switchParticipantMode("login"));
  partModeRegisterBtn.addEventListener("click", () => switchParticipantMode("register"));

  // Event: Admin Login
  adminLoginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    showError("");
    const entered = (adminPasswordInput.value || "").trim();
    const expected = String(appData.adminPassword || "1978");

    if (!entered) {
      showError("Lütfen yönetici şifresini girin.");
      adminPasswordInput.focus();
      return;
    }
    if (entered !== expected) {
      showError("Yönetici şifresi hatalı. Varsayılan şifre: 1978");
      adminPasswordInput.select();
      return;
    }

    sessionStorage.setItem(ADMIN_AUTH_KEY, "1");
    if (adminRememberCheck.checked) {
      localStorage.setItem(ADMIN_AUTH_KEY, "1");
    } else {
      localStorage.removeItem(ADMIN_AUTH_KEY);
    }

    window.location.href = "./yonetici.html";
  });

  // Event: Participant Login
  participantLoginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    showError("");
    const pid = participantSelect.value;
    const pin = (participantPinInput.value || "").trim();

    if (!pid) {
      showError("Lütfen listeden adınızı seçin.");
      participantSelect.focus();
      return;
    }
    const person = (appData.participants || []).find((p) => p.id === pid && p.active !== false);
    if (!person) {
      showError("Seçilen katılımcı bulunamadı.");
      return;
    }
    if (!pin || pin !== String(person.pin || "")) {
      showError("PIN kodu hatalı. Lütfen tekrar deneyin.");
      participantPinInput.select();
      return;
    }

    sessionStorage.setItem(PART_AUTH_KEY, person.id);
    if (participantRememberCheck.checked) {
      localStorage.setItem(PART_AUTH_KEY, person.id);
    } else {
      localStorage.removeItem(PART_AUTH_KEY);
    }

    window.location.href = "./katilimci.html";
  });

  // Event: Participant Self-Registration
  participantRegisterForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("");

    const name = (regNameInput.value || "").trim();
    const pin = (regPinInput.value || "").trim();
    const phone = (regPhoneInput.value || "").trim();
    const email = (regEmailInput.value || "").trim();

    if (name.length < 2) {
      showError("Lütfen geçerli bir Ad Soyad girin.");
      regNameInput.focus();
      return;
    }
    if (pin.length < 4) {
      showError("PIN kodu en az 4 karakter olmalıdır.");
      regPinInput.focus();
      return;
    }

    const exists = (appData.participants || []).some(
      (p) => p.active !== false && p.name.toLocaleLowerCase("tr-TR") === name.toLocaleLowerCase("tr-TR")
    );
    if (exists) {
      showError("Bu isimle kayıtlı bir katılımcı zaten var. Giriş Yap sekmesini kullanın.");
      return;
    }

    participantRegisterBtn.disabled = true;
    participantRegisterBtn.textContent = "Kaydediliyor...";

    try {
      const colorIdx = (appData.participants || []).length % PARTICIPANT_COLORS.length;
      const newParticipant = {
        id: KasaApp.generateId("p"),
        name,
        pin,
        phone,
        email,
        color: PARTICIPANT_COLORS[colorIdx],
        active: true,
        createdAt: new Date().toISOString()
      };

      appData.participants = (appData.participants || []).concat([newParticipant]);
      const res = await KasaApp.pushToRemote(appData);
      appData = res.data || appData;
      setSyncPill(res.mode);

      sessionStorage.setItem(PART_AUTH_KEY, newParticipant.id);
      if (regRememberCheck.checked) {
        localStorage.setItem(PART_AUTH_KEY, newParticipant.id);
      } else {
        localStorage.removeItem(PART_AUTH_KEY);
      }

      showToast("Kaydınız oluşturuldu, yönlendiriliyorsunuz...", "success");
      setTimeout(() => {
        window.location.href = "./katilimci.html";
      }, 450);
    } catch (err) {
      showError("Kayıt sırasında hata oluştu: " + (err.message || err));
      participantRegisterBtn.disabled = false;
      participantRegisterBtn.textContent = "Kayıt Ol ve Giriş Yap →";
    }
  });

  // PWA Install Prompt
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    pwaInstallBtn.classList.remove("hidden");
  });

  pwaInstallBtn.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch (_) {}
    deferredInstallPrompt = null;
    pwaInstallBtn.classList.add("hidden");
  });

  // Register Service Worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  // Initial sync & render
  async function init() {
    updateSummaryUI();
    setSyncPill("syncing");
    try {
      const res = await KasaApp.syncFromRemote();
      if (res && res.data) {
        appData = res.data;
      }
      setSyncPill(res ? res.mode : "offline");
      updateSummaryUI();
    } catch (_) {
      setSyncPill("offline");
    }
    checkExistingSession();
  }

  init();
})();
