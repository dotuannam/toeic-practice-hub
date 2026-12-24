/* ==========================================================================
   TOEIC PRACTICE HUB — Super Admin Controller
   Security:
     - Full-page lock gate on entry; zero passcodes or hashes stored in frontend.
     - Verified strictly via Google Apps Script v4.3 `action: "hubOverview"`
       (isSuperAdminPasscode). Session passcode lives ONLY in private closure
       memory and is wiped immediately on Lock.
   ========================================================================== */
(() => {
  const CFG = window.HUB_CONFIG || {};
  const PARTS_DEF = window.TOEIC_PARTS || [];
  const BASE_CATALOG = window.TOEIC_CATALOG || [];
  const STORAGE_KEY_SYNC_URL = CFG.SYNC_URL_STORAGE_KEY || "toeic_practice_hub_apps_script_url";
  const SPREADSHEET_ID = CFG.SPREADSHEET_ID || "1XXzjtG_wcGkewVJnswNJz_WLQqipMdx0dIQKAyr1S1c";

  // Private closure state (never persisted to Web Storage)
  let superUnlocked = false;
  let superSessionPasscode = "";

  // Live Cloud State
  let customCatalog = [];
  let sheetsData = {};
  let unlockedConfigs = {};
  let gradingConfigs = {};
  let ownerEmail = "";

  // UI Filter State
  let currentView = "parts"; // "parts" | "scores" | "controls" | "review"
  let selectedPartFilter = "ALL";

  // Lock Screen DOM
  const superLockScreen = document.getElementById("superLockScreen");
  const superLoginForm = document.getElementById("superLoginForm");
  const superPasscodeInput = document.getElementById("superPasscodeInput");
  const togglePassVisibilityBtn = document.getElementById("togglePassVisibilityBtn");
  const superLoginError = document.getElementById("superLoginError");
  const superLoginBtn = document.getElementById("superLoginBtn");
  const lockAppsScriptUrlInput = document.getElementById("lockAppsScriptUrlInput");
  const lockSaveUrlBtn = document.getElementById("lockSaveUrlBtn");

  // Workspace DOM
  const hubWorkspace = document.getElementById("hubWorkspace");
  const openMasterSheetLink = document.getElementById("openMasterSheetLink");
  const hubRefreshAllBtn = document.getElementById("hubRefreshAllBtn");
  const hubLockBtn = document.getElementById("hubLockBtn");
  const hubToast = document.getElementById("hubToast");

  const navPartsBtn = document.getElementById("navPartsBtn");
  const navScoresBtn = document.getElementById("navScoresBtn");
  const navControlsBtn = document.getElementById("navControlsBtn");
  const navReviewBtn = document.getElementById("navReviewBtn");

  const viewParts = document.getElementById("viewParts");
  const viewScores = document.getElementById("viewScores");
  const viewControls = document.getElementById("viewControls");
  const viewReview = document.getElementById("viewReview");

  // View 1 DOM (Parts & Apps)
  const kpiTotalApps = document.getElementById("kpiTotalApps");
  const kpiTotalTests = document.getElementById("kpiTotalTests");
  const kpiTotalSubmissions = document.getElementById("kpiTotalSubmissions");
  const kpiUniqueStudents = document.getElementById("kpiUniqueStudents");
  const kpiEmailActive = document.getElementById("kpiEmailActive");
  const kpiOwnerEmail = document.getElementById("kpiOwnerEmail");

  const listeningPartsGrid = document.getElementById("listeningPartsGrid");
  const readingPartsGrid = document.getElementById("readingPartsGrid");
  const appsCatalogSection = document.getElementById("appsCatalogSection");
  const activePartFilterLabel = document.getElementById("activePartFilterLabel");
  const partFilterPills = document.getElementById("partFilterPills");
  const catalogSearchInput = document.getElementById("catalogSearchInput");
  const hubAppsGrid = document.getElementById("hubAppsGrid");

  // View 2 DOM (Scores)
  const scoresRefreshBtn = document.getElementById("scoresRefreshBtn");
  const hubExportCsvBtn = document.getElementById("hubExportCsvBtn");
  const scoreStatCount = document.getElementById("scoreStatCount");
  const scoreStatStudents = document.getElementById("scoreStatStudents");
  const scoreStatAvgPct = document.getElementById("scoreStatAvgPct");
  const scoreStatMaxPct = document.getElementById("scoreStatMaxPct");
  const scoresPartFilter = document.getElementById("scoresPartFilter");
  const scoresAppFilter = document.getElementById("scoresAppFilter");
  const scoresTestFilter = document.getElementById("scoresTestFilter");
  const scoresSearchInput = document.getElementById("scoresSearchInput");
  const hubScoresTableBody = document.getElementById("hubScoresTableBody");

  // View 3 DOM (Unlock, Grading & Email)
  const hubUnlockCardsContainer = document.getElementById("hubUnlockCardsContainer");
  const gradingPartFilter = document.getElementById("gradingPartFilter");
  const gradingSearchInput = document.getElementById("gradingSearchInput");
  const globalGradingModeSelect = document.getElementById("globalGradingModeSelect");
  const applyGlobalGradingBtn = document.getElementById("applyGlobalGradingBtn");
  const hubGradingCardsContainer = document.getElementById("hubGradingCardsContainer");
  const bulkEmailRecipientInput = document.getElementById("bulkEmailRecipientInput");
  const bulkEnableAllEmailBtn = document.getElementById("bulkEnableAllEmailBtn");
  const bulkDisableAllEmailBtn = document.getElementById("bulkDisableAllEmailBtn");
  const bulkApplyRecipientBtn = document.getElementById("bulkApplyRecipientBtn");
  const bulkEmailStatusMsg = document.getElementById("bulkEmailStatusMsg");
  const hubEmailCardsContainer = document.getElementById("hubEmailCardsContainer");

  // View 4 DOM (Universal Teacher Review)
  const hubReviewAppSelect = document.getElementById("hubReviewAppSelect");
  const hubReviewOpenLiveLink = document.getElementById("hubReviewOpenLiveLink");

  // Add/Edit Custom App Modal DOM
  const openAddAppModalBtn = document.getElementById("openAddAppModalBtn");
  const addAppModal = document.getElementById("addAppModal");
  const addAppModalTitle = document.getElementById("addAppModalTitle");
  const closeAddAppModalBtn = document.getElementById("closeAddAppModalBtn");
  const addAppForm = document.getElementById("addAppForm");
  const customAppEditId = document.getElementById("customAppEditId");
  const customAppTitle = document.getElementById("customAppTitle");
  const customAppSubtitle = document.getElementById("customAppSubtitle");
  const customAppUrl = document.getElementById("customAppUrl");
  const customAppSheetName = document.getElementById("customAppSheetName");
  const customAppRange = document.getElementById("customAppRange");
  const customAppQCount = document.getElementById("customAppQCount");
  const customAppTestCount = document.getElementById("customAppTestCount");
  const customAppConfigKey = document.getElementById("customAppConfigKey");
  const customAppFormError = document.getElementById("customAppFormError");

  if (openMasterSheetLink && CFG.SPREADSHEET_URL) {
    openMasterSheetLink.href = CFG.SPREADSHEET_URL;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getAppsScriptUrl() {
    return localStorage.getItem(STORAGE_KEY_SYNC_URL) || CFG.APPS_SCRIPT_URL || "";
  }

  if (lockAppsScriptUrlInput) {
    lockAppsScriptUrlInput.value = getAppsScriptUrl();
  }

  let toastTimer = null;
  function showToast(msg) {
    if (!hubToast) return;
    hubToast.textContent = msg;
    hubToast.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => hubToast.classList.add("hidden"), 3200);
  }

  function getMergedCatalog() {
    const byId = new Map();
    BASE_CATALOG.forEach((item) => {
      byId.set(item.id, { ...item, isCustom: false });
    });
    (customCatalog || []).forEach((item) => {
      if (item && item.id) {
        const existing = byId.get(item.id);
        byId.set(item.id, { ...(existing || {}), ...item, isCustom: !existing });
      }
    });
    return Array.from(byId.values());
  }

  function buildSheetTabUrl(app) {
    const meta = sheetsData[app.sheetName];
    const gid = (meta && meta.sheetId != null) ? meta.sheetId : app.sheetGid;
    const base = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`;
    return gid != null ? `${base}?gid=${gid}#gid=${gid}` : base;
  }

  // ---------- Lock Screen & Super Admin Authentication ----------
  togglePassVisibilityBtn.addEventListener("click", () => {
    const isPwd = superPasscodeInput.type === "password";
    superPasscodeInput.type = isPwd ? "text" : "password";
    togglePassVisibilityBtn.textContent = isPwd ? "🙈" : "👁️";
  });

  lockSaveUrlBtn.addEventListener("click", () => {
    const val = (lockAppsScriptUrlInput.value || "").trim();
    if (val) localStorage.setItem(STORAGE_KEY_SYNC_URL, val);
    else localStorage.removeItem(STORAGE_KEY_SYNC_URL);
    lockAppsScriptUrlInput.value = getAppsScriptUrl();
    alert("Đã cập nhật URL máy chủ Google Apps Script.");
  });

  async function fetchHubOverview(passcodeToUse) {
    const baseUrl = getAppsScriptUrl();
    if (!baseUrl) {
      throw new Error("Chưa cấu hình URL Google Apps Script.");
    }
    const appsPayload = BASE_CATALOG.map((a) => ({
      id: a.id,
      sheet: a.sheetName,
      configKey: a.configKey || ""
    }));
    const res = await fetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "hubOverview",
        passcode: passcodeToUse,
        apps: appsPayload
      })
    });
    const data = await res.json();
    return data;
  }

  function applyHubOverviewData(data) {
    customCatalog = Array.isArray(data.customCatalog) ? data.customCatalog : [];
    sheetsData = (data.sheetsData && typeof data.sheetsData === "object") ? data.sheetsData : {};
    unlockedConfigs = (data.unlockedConfigs && typeof data.unlockedConfigs === "object") ? data.unlockedConfigs : {};
    ownerEmail = String(data.ownerEmail || "");
  }

  superLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const entered = superPasscodeInput.value.trim();
    if (!entered) return;

    superLoginError.classList.add("hidden");
    superLoginBtn.disabled = true;
    const origText = superLoginBtn.textContent;
    superLoginBtn.textContent = "Đang xác thực quyền Super Admin...";

    try {
      const data = await fetchHubOverview(entered);
      if (data && data.status === "ok" && data.superAdmin) {
        superUnlocked = true;
        superSessionPasscode = entered;
        superPasscodeInput.value = "";
        superPasscodeInput.type = "password";
        togglePassVisibilityBtn.textContent = "👁️";

        applyHubOverviewData(data);
        superLockScreen.classList.add("hidden");
        hubWorkspace.classList.remove("hidden");
        renderAllViews();
        fetchAllGradingConfigs();
      } else {
        superLoginError.textContent =
          "Mật khẩu không hợp lệ hoặc không có quyền Super Admin (mật khẩu trang con không thể mở Hub này).";
        superLoginError.classList.remove("hidden");
      }
    } catch (err) {
      superLoginError.textContent = `Lỗi kết nối máy chủ Google Apps Script: ${err.message}`;
      superLoginError.classList.remove("hidden");
    } finally {
      superLoginBtn.disabled = false;
      superLoginBtn.textContent = origText;
    }
  });

  function lockHubImmediately() {
    superUnlocked = false;
    superSessionPasscode = "";
    customCatalog = [];
    sheetsData = {};
    unlockedConfigs = {};
    gradingConfigs = {};
    ownerEmail = "";

    listeningPartsGrid.innerHTML = "";
    readingPartsGrid.innerHTML = "";
    hubAppsGrid.innerHTML = "";
    hubScoresTableBody.innerHTML = "";
    hubUnlockCardsContainer.innerHTML = "";
    if (hubGradingCardsContainer) hubGradingCardsContainer.innerHTML = "";
    hubEmailCardsContainer.innerHTML = "";
    if (window.ToeicHubReview) window.ToeicHubReview.wipeOnLock();

    hubWorkspace.classList.add("hidden");
    addAppModal.classList.add("hidden");
    superLockScreen.classList.remove("hidden");
    superPasscodeInput.focus();
  }

  hubLockBtn.addEventListener("click", lockHubImmediately);

  async function refreshHubFromCloud(silentToast) {
    if (!superUnlocked || !superSessionPasscode) return;
    hubRefreshAllBtn.disabled = true;
    scoresRefreshBtn.disabled = true;
    const orig = hubRefreshAllBtn.textContent;
    hubRefreshAllBtn.textContent = "Đang đồng bộ...";
    try {
      const data = await fetchHubOverview(superSessionPasscode);
      if (data && data.status === "ok" && data.superAdmin) {
        applyHubOverviewData(data);
        renderAllViews(true);
        await fetchAllGradingConfigs();
        if (!silentToast) showToast("✓ Đã đồng bộ dữ liệu mới nhất từ Google Sheets!");
      } else if (data && data.status === "unauthorized") {
        lockHubImmediately();
      }
    } catch {
      showToast("⚠ Không thể kết nối Google Sheets lúc này.");
    } finally {
      hubRefreshAllBtn.disabled = false;
      scoresRefreshBtn.disabled = false;
      hubRefreshAllBtn.textContent = orig;
    }
  }

  hubRefreshAllBtn.addEventListener("click", () => refreshHubFromCloud(false));
  scoresRefreshBtn.addEventListener("click", () => refreshHubFromCloud(false));

  // ---------- View Navigation ----------
  function switchView(viewName) {
    if (!superUnlocked) return;
    currentView = viewName;
    const navMap = [
      { id: "parts", btn: navPartsBtn, panel: viewParts },
      { id: "scores", btn: navScoresBtn, panel: viewScores },
      { id: "controls", btn: navControlsBtn, panel: viewControls },
      { id: "review", btn: navReviewBtn, panel: viewReview }
    ];
    navMap.forEach((it) => {
      const active = it.id === viewName;
      it.btn.classList.toggle("active", active);
      it.panel.classList.toggle("hidden", !active);
    });

    if (viewName === "review") {
      ensureReviewLoaded();
    }
  }

  navPartsBtn.addEventListener("click", () => switchView("parts"));
  navScoresBtn.addEventListener("click", () => switchView("scores"));
  navControlsBtn.addEventListener("click", () => switchView("controls"));
  navReviewBtn.addEventListener("click", () => switchView("review"));

  // ---------- Render Master Views ----------
  function getAppResults(app) {
    const meta = sheetsData[app.sheetName];
    return meta && Array.isArray(meta.results) ? meta.results : [];
  }

  function getAppUnlockedSet(app) {
    if (!app.configKey) return new Set(["test1"]);
    const saved = unlockedConfigs[app.configKey];
    if (Array.isArray(saved) && saved.length > 0) {
      const s = new Set(saved);
      s.add("test1");
      return s;
    }
    return new Set(["test1"]);
  }

  function getAppEmailConfig(app) {
    const meta = sheetsData[app.sheetName];
    if (meta && meta.emailConfig) return meta.emailConfig;
    return { enabled: true, recipient: "", ownerEmail, effectiveRecipient: ownerEmail };
  }

  function renderAllViews(preserveReviewState) {
    if (!superUnlocked) return;
    renderGlobalKpis();
    renderToeicPartsGrid();
    renderPartFilterPills();
    renderAppsCatalogGrid();
    populateScoreFilters();
    renderUnifiedScoreboard();
    renderRemoteUnlockManagers();
    renderGradingControlCenter();
    renderEmailControlCenter();
    populateReviewAppSelector(preserveReviewState);
  }

  function renderGlobalKpis() {
    const apps = getMergedCatalog();
    const totalTests = apps.reduce((sum, a) => sum + Number(a.testCount || 1), 0);
    let totalSubs = 0;
    const studentSet = new Set();
    let emailOnCount = 0;

    apps.forEach((a) => {
      const rows = getAppResults(a);
      totalSubs += rows.length;
      rows.forEach((r) => {
        const nm = String(r.name || "").trim().toLowerCase();
        if (nm) studentSet.add(nm);
      });
      if (getAppEmailConfig(a).enabled) emailOnCount++;
    });

    kpiTotalApps.textContent = String(apps.length);
    kpiTotalTests.textContent = `${totalTests} đề`;
    kpiTotalSubmissions.textContent = String(totalSubs);
    kpiUniqueStudents.textContent = `${studentSet.size} học viên đã nộp`;
    kpiEmailActive.textContent = `${emailOnCount} / ${apps.length} BẬT`;
    kpiOwnerEmail.textContent = ownerEmail ? `Mặc định: ${ownerEmail}` : "Google Sheets Cloud";
  }

  function renderToeicPartsGrid() {
    const apps = getMergedCatalog();
    listeningPartsGrid.innerHTML = "";
    readingPartsGrid.innerHTML = "";

    PARTS_DEF.forEach((part) => {
      const matchingApps = apps.filter((a) => Array.isArray(a.parts) && a.parts.includes(part.id));
      const testsInPart = matchingApps.reduce((s, a) => s + Number(a.testCount || 1), 0);
      const subsInPart = matchingApps.reduce((s, a) => s + getAppResults(a).length, 0);

      const card = document.createElement("div");
      card.className = `part-card${selectedPartFilter === part.id ? " is-selected" : ""}`;

      const top = document.createElement("div");
      top.className = "part-card-top";
      top.title =
        matchingApps.length === 1
          ? `Bấm để lọc hoặc mở ${matchingApps[0].title}`
          : `Bấm để lọc ${matchingApps.length} webpage của ${part.title}`;
      top.innerHTML = `
        <div class="part-card-head">
          <span class="part-badge">${part.icon} ${escapeHtml(part.title)}</span>
          <span class="part-range-tag">${escapeHtml(part.defaultRange)}</span>
        </div>
        <div class="part-en-name">${escapeHtml(part.name)}</div>
        <div class="part-vn-name">${escapeHtml(part.vnName)}</div>
        <div class="part-stats-line">
          ${matchingApps.length} webpage • ${testsInPart} đề • ${subsInPart} lượt nộp
        </div>
      `;

      top.addEventListener("click", () => {
        selectedPartFilter = selectedPartFilter === part.id ? "ALL" : part.id;
        renderToeicPartsGrid();
        renderPartFilterPills();
        renderAppsCatalogGrid();
        appsCatalogSection.scrollIntoView({ behavior: "smooth", block: "start" });
      });

      card.appendChild(top);

      const linksBox = document.createElement("div");
      linksBox.className = "part-direct-links";
      if (matchingApps.length === 0) {
        const emptySpan = document.createElement("span");
        emptySpan.className = "muted";
        emptySpan.style.fontSize = "0.8rem";
        emptySpan.textContent = "Chưa có webpage cho phần này";
        linksBox.appendChild(emptySpan);
      } else {
        matchingApps.forEach((app) => {
          const a = document.createElement("a");
          a.className = "part-direct-link";
          a.href = app.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.title = `Mở webpage: ${app.title}`;
          a.innerHTML = `
            <span>${escapeHtml(app.title)}</span>
            <span class="part-direct-arrow">&nearr;</span>
          `;
          linksBox.appendChild(a);
        });
      }
      card.appendChild(linksBox);

      if (part.section === "LISTENING") listeningPartsGrid.appendChild(card);
      else readingPartsGrid.appendChild(card);
    });
  }

  function renderPartFilterPills() {
    partFilterPills.innerHTML = "";
    const allOpts = [{ id: "ALL", label: "Tất cả (Part 1–7)" }, ...PARTS_DEF.map((p) => ({ id: p.id, label: p.title }))];
    allOpts.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `part-pill-btn${selectedPartFilter === opt.id ? " active" : ""}`;
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        selectedPartFilter = opt.id;
        renderToeicPartsGrid();
        renderPartFilterPills();
        renderAppsCatalogGrid();
      });
      partFilterPills.appendChild(btn);
    });

    if (selectedPartFilter === "ALL") {
      activePartFilterLabel.textContent = "Đang hiển thị tất cả các phần thi TOEIC (Part 1 – Part 7)";
    } else {
      const pObj = PARTS_DEF.find((p) => p.id === selectedPartFilter);
      activePartFilterLabel.textContent = pObj
        ? `Đang lọc theo ${pObj.title} — ${pObj.name} (${pObj.vnName})`
        : "";
    }
  }

  function renderAppsCatalogGrid() {
    const apps = getMergedCatalog();
    const q = (catalogSearchInput.value || "").trim().toLowerCase();

    const filtered = apps.filter((a) => {
      const matchPart = selectedPartFilter === "ALL" || (Array.isArray(a.parts) && a.parts.includes(selectedPartFilter));
      if (!matchPart) return false;
      if (!q) return true;
      const hay = `${a.title} ${a.subtitle || ""} ${a.partBadge || ""} ${a.sheetName || ""} ${a.questionRange || ""}`.toLowerCase();
      return hay.includes(q);
    });

    hubAppsGrid.innerHTML = "";
    if (!filtered.length) {
      hubAppsGrid.innerHTML = `<div class="empty-cell" style="grid-column:1/-1;">Không có webpage nào khớp bộ lọc hiện tại.</div>`;
      return;
    }

    filtered.forEach((app) => {
      const rows = getAppResults(app);
      const emailCfg = getAppEmailConfig(app);
      const isListening = app.section === "LISTENING";
      const unlockedSet = getAppUnlockedSet(app);
      const multiCount = Number(app.testCount || 1);

      const card = document.createElement("article");
      card.className = "app-card";

      const unlockBadgeHtml =
        app.configKey && multiCount > 1
          ? `<span class="mini-pill is-blue">🔓 Mở ${Math.min(multiCount, unlockedSet.size)}/${multiCount} đề</span>`
          : `<span class="mini-pill">${multiCount} đề</span>`;

      card.innerHTML = `
        <div>
          <div class="app-card-badges">
            <span class="app-part-tag ${isListening ? "is-listening" : "is-reading"}">
              ${isListening ? "🎧 LISTENING" : "📖 READING"} • ${escapeHtml(app.partBadge || "")}
            </span>
            <div class="app-live-pills">
              <span class="mini-pill is-green">📊 ${rows.length} lượt nộp</span>
              ${unlockBadgeHtml}
              <span class="mini-pill ${emailCfg.enabled ? "is-green" : ""}">
                📧 Email: ${emailCfg.enabled ? "BẬT" : "TẮT"}
              </span>
            </div>
          </div>

          <h3>${escapeHtml(app.title)}</h3>
          <p class="app-card-sub">${escapeHtml(app.subtitle || "")}</p>

          <div class="app-meta-list">
            <span><strong>Câu hỏi:</strong> ${escapeHtml(app.questionRange || "—")} (${app.questionsPerTest || "—"} câu/đề)</span>
            <span><strong>Chế độ chấm:</strong> ${escapeHtml(getAppGradingSummary(app))}</span>
            <span><strong>Sheet:</strong> <code>${escapeHtml(app.sheetName)}</code></span>
          </div>
        </div>
      `;

      const actions = document.createElement("div");
      actions.className = "app-card-actions";

      const openLink = document.createElement("a");
      openLink.href = app.url;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.className = "btn btn-primary btn-sm";
      openLink.textContent = "🚀 Mở Webpage";
      actions.appendChild(openLink);

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn btn-secondary btn-sm";
      copyBtn.textContent = "📋 Copy link học viên";
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(app.url);
          showToast(`✓ Đã sao chép link: ${app.url}`);
        } catch {
          prompt("Sao chép đường dẫn gửi học viên:", app.url);
        }
      });
      actions.appendChild(copyBtn);

      const viewScoresBtn = document.createElement("button");
      viewScoresBtn.type = "button";
      viewScoresBtn.className = "btn btn-outline btn-sm";
      viewScoresBtn.textContent = `📊 Xem điểm (${rows.length})`;
      viewScoresBtn.addEventListener("click", () => {
        scoresPartFilter.value = "ALL";
        scoresAppFilter.value = app.id;
        populateTestFilterForSelectedApp();
        renderUnifiedScoreboard();
        switchView("scores");
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      actions.appendChild(viewScoresBtn);

      const reviewBtn = document.createElement("button");
      reviewBtn.type = "button";
      reviewBtn.className = "btn btn-outline btn-sm";
      reviewBtn.textContent = "🖍️ Sửa bài & Đáp án";
      reviewBtn.addEventListener("click", () => {
        hubReviewAppSelect.value = app.id;
        syncReviewOpenLink();
        switchView("review");
        if (window.ToeicHubReview) window.ToeicHubReview.loadAppForReview(app);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      actions.appendChild(reviewBtn);

      const ctrlBtn = document.createElement("button");
      ctrlBtn.type = "button";
      ctrlBtn.className = "btn btn-outline btn-sm";
      ctrlBtn.textContent = "🎯 Đúng/Sai";
      ctrlBtn.addEventListener("click", () => {
        switchView("controls");
        const targetEl =
          document.getElementById(`grading-box-${app.id}`) ||
          document.getElementById(`unlock-box-${app.id}`) ||
          document.getElementById(`email-card-${app.id}`);
        if (targetEl) targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      actions.appendChild(ctrlBtn);

      const sheetLink = document.createElement("a");
      sheetLink.href = buildSheetTabUrl(app);
      sheetLink.target = "_blank";
      sheetLink.rel = "noopener noreferrer";
      sheetLink.className = "btn btn-outline btn-sm";
      sheetLink.textContent = "📑 Tab Sheet";
      actions.appendChild(sheetLink);

      if (app.isCustom) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-danger-outline btn-sm";
        delBtn.textContent = "🗑️ Xóa khỏi Hub";
        delBtn.addEventListener("click", () => deleteCustomCatalogApp(app.id));
        actions.appendChild(delBtn);
      }

      card.appendChild(actions);
      hubAppsGrid.appendChild(card);
    });
  }

  catalogSearchInput.addEventListener("input", renderAppsCatalogGrid);

  // ---------- View 2: Unified & Per-Page Scoreboard ----------
  function populateScoreFilters() {
    const apps = getMergedCatalog();
    const prevApp = scoresAppFilter.value || "ALL";
    scoresAppFilter.innerHTML = `<option value="ALL">Tất cả Webpage bài tập (${apps.length} trang)</option>`;
    apps.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = `${a.partBadge} — ${a.title}`;
      scoresAppFilter.appendChild(opt);
    });
    if ([...scoresAppFilter.options].some((o) => o.value === prevApp)) {
      scoresAppFilter.value = prevApp;
    }
    populateTestFilterForSelectedApp();
  }

  function populateTestFilterForSelectedApp() {
    const apps = getMergedCatalog();
    const appVal = scoresAppFilter.value;
    const prevTest = scoresTestFilter.value || "ALL";
    const testLabels = new Set();

    apps.forEach((a) => {
      if (appVal !== "ALL" && a.id !== appVal) return;
      getAppResults(a).forEach((r) => {
        if (r.testTitle) testLabels.add(String(r.testTitle));
      });
    });

    scoresTestFilter.innerHTML = `<option value="ALL">Tất cả Bài Test</option>`;
    Array.from(testLabels)
      .sort()
      .forEach((lbl) => {
        const opt = document.createElement("option");
        opt.value = lbl;
        opt.textContent = lbl;
        scoresTestFilter.appendChild(opt);
      });
    if ([...scoresTestFilter.options].some((o) => o.value === prevTest)) {
      scoresTestFilter.value = prevTest;
    }
  }

  function getFilteredScoreRows() {
    const apps = getMergedCatalog();
    const partF = scoresPartFilter.value;
    const appF = scoresAppFilter.value;
    const testF = scoresTestFilter.value;
    const q = (scoresSearchInput.value || "").trim().toLowerCase();

    const combined = [];
    apps.forEach((app) => {
      if (partF !== "ALL" && !(Array.isArray(app.parts) && app.parts.includes(partF))) return;
      if (appF !== "ALL" && app.id !== appF) return;

      getAppResults(app).forEach((r) => {
        const tLabel = String(r.testTitle || (app.testCount > 1 ? "Test 1" : "Đề chuẩn"));
        if (testF !== "ALL" && tLabel !== testF) return;
        if (q && !String(r.name || "").toLowerCase().includes(q)) return;

        const pct =
          r.percentage != null
            ? Number(r.percentage)
            : r.total
              ? Math.round((Number(r.score || 0) / Number(r.total)) * 100)
              : 0;

        combined.push({
          ...r,
          _app: app,
          _testLabel: tLabel,
          _pct: pct
        });
      });
    });

    combined.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    return combined;
  }

  function renderUnifiedScoreboard() {
    const rows = getFilteredScoreRows();
    scoreStatCount.textContent = String(rows.length);

    const uniq = new Set();
    rows.forEach((r) => {
      const nm = String(r.name || "").trim().toLowerCase();
      if (nm) uniq.add(nm);
    });
    scoreStatStudents.textContent = String(uniq.size);

    if (rows.length > 0) {
      const avg = rows.reduce((s, r) => s + r._pct, 0) / rows.length;
      const max = Math.max(...rows.map((r) => r._pct));
      scoreStatAvgPct.textContent = `${avg.toFixed(1)}%`;
      scoreStatMaxPct.textContent = `${max}%`;
    } else {
      scoreStatAvgPct.textContent = "0%";
      scoreStatMaxPct.textContent = "0%";
    }

    if (!rows.length) {
      hubScoresTableBody.innerHTML = `<tr><td colspan="10" class="empty-cell">Chưa có dữ liệu điểm phù hợp với bộ lọc.</td></tr>`;
      return;
    }

    hubScoresTableBody.innerHTML = rows
      .map((r, idx) => {
        const dt = r.timestamp ? new Date(r.timestamp).toLocaleString("vi-VN") : "—";
        const dur = r.durationFormatted || "—";
        const sheetUrl = buildSheetTabUrl(r._app);
        return `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(r._app.partBadge || "")}</strong></td>
            <td><a href="${escapeHtml(r._app.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r._app.title)}</a></td>
            <td><span class="test-pill-cell">${escapeHtml(r._testLabel)}</span></td>
            <td><strong>${escapeHtml(r.name || "")}</strong></td>
            <td><strong>${r.score} / ${r.total}</strong></td>
            <td>${r._pct}%</td>
            <td>${escapeHtml(dur)}</td>
            <td>${escapeHtml(dt)}</td>
            <td><a href="${escapeHtml(sheetUrl)}" target="_blank" rel="noopener noreferrer">Mở Sheet &nearr;</a></td>
          </tr>
        `;
      })
      .join("");
  }

  scoresPartFilter.addEventListener("change", renderUnifiedScoreboard);
  scoresAppFilter.addEventListener("change", () => {
    populateTestFilterForSelectedApp();
    renderUnifiedScoreboard();
  });
  scoresTestFilter.addEventListener("change", renderUnifiedScoreboard);
  scoresSearchInput.addEventListener("input", renderUnifiedScoreboard);

  function sanitizeCsvCell(val) {
    let s = String(val ?? "").replace(/"/g, '""');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s}"`;
  }

  hubExportCsvBtn.addEventListener("click", () => {
    const rows = getFilteredScoreRows();
    if (!rows.length) {
      alert("Chưa có dữ liệu điểm phù hợp để xuất CSV.");
      return;
    }
    const header = [
      "STT",
      "Phan TOEIC",
      "Trang Bai Tap",
      "Bai Test",
      "Ho va Ten",
      "Diem",
      "Tong Cau",
      "Ti Le (%)",
      "Thoi Luong",
      "Thoi Gian Nop",
      "Tab Sheet"
    ];
    const lines = rows.map((r, i) => [
      i + 1,
      sanitizeCsvCell(r._app.partBadge || ""),
      sanitizeCsvCell(r._app.title || ""),
      sanitizeCsvCell(r._testLabel),
      sanitizeCsvCell(r.name || ""),
      r.score,
      r.total,
      r._pct,
      sanitizeCsvCell(r.durationFormatted || ""),
      sanitizeCsvCell(r.timestamp ? new Date(r.timestamp).toLocaleString("vi-VN") : ""),
      sanitizeCsvCell(r._app.sheetName || "")
    ]);
    const csv = "\uFEFF" + [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `toeic-hub-scores-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // ---------- View 3A: Remote Sequential Test Unlocker ----------
  function getTestsListForMultiApp(app) {
    if (Array.isArray(app.tests) && app.tests.length > 0) return app.tests;
    const count = Math.max(2, Number(app.testCount || 2));
    return Array.from({ length: count }, (_, idx) => ({
      id: `test${idx + 1}`,
      title: `Test ${idx + 1}`,
      adminTitle: `Test ${idx + 1}`
    }));
  }

  async function updateRemoteUnlockState(app, newUnlockedArr) {
    if (!superUnlocked || !superSessionPasscode || !app.configKey) return;
    const clean = Array.from(new Set(["test1", ...newUnlockedArr]));
    unlockedConfigs[app.configKey] = clean;
    renderRemoteUnlockManagers();
    renderAppsCatalogGrid();

    const baseUrl = getAppsScriptUrl();
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "setConfig",
          passcode: superSessionPasscode,
          key: app.configKey,
          value: clean
        })
      });
      const data = await res.json();
      if (data && data.status === "ok") {
        showToast(`✓ Đã đồng bộ mở khóa (${clean.length} đề) cho "${app.title}"!`);
      } else if (data && data.status === "unauthorized") {
        lockHubImmediately();
      }
    } catch {
      showToast("⚠ Lỗi kết nối khi đồng bộ mở khóa đề.");
    }
  }

  function renderRemoteUnlockManagers() {
    const multiApps = getMergedCatalog().filter((a) => Boolean(a.configKey) && Number(a.testCount || 1) > 1);
    hubUnlockCardsContainer.innerHTML = "";

    if (!multiApps.length) {
      hubUnlockCardsContainer.innerHTML = `<p class="muted">Chưa có webpage nhiều đề nào cần quản lý mở khóa.</p>`;
      return;
    }

    multiApps.forEach((app) => {
      const tests = getTestsListForMultiApp(app);
      const openSet = getAppUnlockedSet(app);
      const nextLockedIdx = tests.findIndex((t) => !openSet.has(t.id));

      const box = document.createElement("div");
      box.className = "hub-unlock-box";
      box.id = `unlock-box-${app.id}`;

      const top = document.createElement("div");
      top.className = "hub-unlock-top";
      top.innerHTML = `
        <div>
          <h3>${escapeHtml(app.title)}</h3>
          <p class="muted">Khóa cấu hình: <code>${escapeHtml(app.configKey)}</code> • Đang mở <strong>${openSet.size} / ${tests.length}</strong> đề</p>
        </div>
      `;

      const quickBtns = document.createElement("div");
      quickBtns.className = "header-btn-group";

      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "btn btn-primary btn-sm";
      if (nextLockedIdx !== -1) {
        const nxt = tests[nextLockedIdx];
        nextBtn.textContent = `🔓 Mở tiếp (${nxt.adminTitle || nxt.title})`;
        nextBtn.addEventListener("click", () => {
          const arr = tests.slice(0, nextLockedIdx + 1).map((x) => x.id);
          updateRemoteUnlockState(app, arr);
        });
      } else {
        nextBtn.disabled = true;
        nextBtn.textContent = `✓ Đã mở đủ ${tests.length} đề`;
      }
      quickBtns.appendChild(nextBtn);

      const openAllBtn = document.createElement("button");
      openAllBtn.type = "button";
      openAllBtn.className = "btn btn-secondary btn-sm";
      openAllBtn.textContent = "Mở tất cả";
      openAllBtn.disabled = openSet.size >= tests.length;
      openAllBtn.addEventListener("click", () => {
        updateRemoteUnlockState(
          app,
          tests.map((x) => x.id)
        );
      });
      quickBtns.appendChild(openAllBtn);

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "btn btn-outline btn-sm";
      resetBtn.textContent = "Chỉ mở Test 1";
      resetBtn.addEventListener("click", () => updateRemoteUnlockState(app, ["test1"]));
      quickBtns.appendChild(resetBtn);

      top.appendChild(quickBtns);
      box.appendChild(top);

      const grid = document.createElement("div");
      grid.className = "hub-unlock-grid";

      tests.forEach((t, idx) => {
        const isOpen = openSet.has(t.id);
        const tile = document.createElement("div");
        tile.className = `hub-unlock-tile${isOpen ? " is-open" : ""}`;

        tile.innerHTML = `
          <div class="hub-unlock-tile-head">
            <span class="hub-unlock-status ${isOpen ? "open" : "closed"}">${isOpen ? "Đang mở" : "Đang khóa 🔒"}</span>
            <strong>${escapeHtml(t.adminTitle || t.title)}</strong>
          </div>
        `;

        const actBtn = document.createElement("button");
        actBtn.type = "button";
        if (t.id === "test1") {
          actBtn.className = "btn btn-secondary btn-sm";
          actBtn.disabled = true;
          actBtn.textContent = "Mở mặc định";
        } else if (isOpen) {
          actBtn.className = "btn btn-outline btn-sm";
          actBtn.textContent = `Khóa từ ${t.title}`;
          actBtn.addEventListener("click", () => {
            const keep = tests
              .slice(0, idx)
              .map((x) => x.id)
              .filter((id) => openSet.has(id));
            updateRemoteUnlockState(app, keep);
          });
        } else {
          actBtn.className = "btn btn-primary btn-sm";
          actBtn.textContent = `🔓 Mở đến ${t.title}`;
          actBtn.addEventListener("click", () => {
            const openToHere = tests.slice(0, idx + 1).map((x) => x.id);
            updateRemoteUnlockState(app, openToHere);
          });
        }
        tile.appendChild(actBtn);
        grid.appendChild(tile);
      });

      box.appendChild(grid);
      hubUnlockCardsContainer.appendChild(box);
    });
  }

  // ---------- View 3B: Centralized Per-Page & Per-Test Grading Mode Controller ----------
  const GRADING_MODE_META = {
    show_answers: {
      label: "👁️ Hiện đáp án đúng",
      short: "Hiện đáp án",
      pillClass: "is-show"
    },
    right_wrong_only: {
      label: "✓/✗ Chỉ báo Đúng/Sai (Ẩn đáp án)",
      short: "Chỉ Đúng/Sai",
      pillClass: "is-rw"
    },
    score_only: {
      label: "🔢 Chỉ hiện tổng điểm",
      short: "Chỉ tổng điểm",
      pillClass: "is-score"
    }
  };

  function getTestsForGradingApp(app) {
    if (Number(app.testCount || 1) > 1) {
      return getTestsListForMultiApp(app);
    }
    return [{ id: "default", title: "Đề mặc định", adminTitle: app.title }];
  }

  function getEffectiveGradingMode(app, testId) {
    const map = app.gradingConfigKey ? gradingConfigs[app.gradingConfigKey] : null;
    let val = map && typeof map === "object" ? map[testId] : null;
    if (!val && testId === "test1" && map) val = map.default;
    if (!val && testId === "default" && map) val = map.test1;
    if (val && GRADING_MODE_META[val]) return val;
    const def = app.defaultGradingMode || "show_answers";
    return GRADING_MODE_META[def] ? def : "show_answers";
  }

  function getAppGradingSummary(app) {
    if (!app.gradingConfigKey) return app.gradingMode || "Chuẩn";
    const tests = getTestsForGradingApp(app);
    const modes = new Set(tests.map((t) => getEffectiveGradingMode(app, t.id)));
    if (modes.size === 1) {
      const m = Array.from(modes)[0];
      return GRADING_MODE_META[m].short;
    }
    return `Tùy chỉnh (${modes.size} kiểu across ${tests.length} đề)`;
  }

  async function fetchAllGradingConfigs() {
    if (!superUnlocked) return;
    const baseUrl = getAppsScriptUrl();
    if (!baseUrl) return;
    const apps = getMergedCatalog().filter((a) => Boolean(a.gradingConfigKey));
    const sep = baseUrl.includes("?") ? "&" : "?";
    await Promise.all(
      apps.map(async (app) => {
        try {
          const res = await fetch(
            `${baseUrl}${sep}action=getConfig&key=${encodeURIComponent(app.gradingConfigKey)}&_t=${Date.now()}`
          );
          const data = await res.json().catch(() => null);
          if (data && data.status === "ok" && data.value && typeof data.value === "object") {
            gradingConfigs[app.gradingConfigKey] = { ...data.value };
          }
        } catch {
          // Keep existing cached config on offline/error
        }
      })
    );
    renderGradingControlCenter();
    renderAppsCatalogGrid();
  }

  async function saveRemoteGradingConfig(app, nextMap, toastLabel) {
    if (!superUnlocked || !superSessionPasscode || !app.gradingConfigKey) return false;
    gradingConfigs[app.gradingConfigKey] = { ...nextMap };
    renderGradingControlCenter();
    renderAppsCatalogGrid();

    const baseUrl = getAppsScriptUrl();
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "setConfig",
          passcode: superSessionPasscode,
          key: app.gradingConfigKey,
          value: nextMap
        })
      });
      const data = await res.json().catch(() => null);
      if (data && data.status === "ok") {
        if (toastLabel) showToast(`✓ ${toastLabel}`);
        return true;
      }
      if (data && data.status === "unauthorized") {
        lockHubImmediately();
        return false;
      }
    } catch {
      showToast(`⚠ Lỗi kết nối khi lưu chế độ Đúng/Sai cho "${app.title}".`);
    }
    return false;
  }

  function renderGradingControlCenter() {
    if (!hubGradingCardsContainer) return;
    const partVal = gradingPartFilter ? gradingPartFilter.value : "ALL";
    const q = gradingSearchInput ? gradingSearchInput.value.trim().toLowerCase() : "";

    const apps = getMergedCatalog().filter((app) => {
      if (!app.gradingConfigKey) return false;
      if (partVal === "LISTENING" && app.section !== "LISTENING") return false;
      if (partVal === "READING" && app.section !== "READING") return false;
      if (partVal.startsWith("part") && (!Array.isArray(app.parts) || !app.parts.includes(partVal))) return false;
      if (q) {
        const hay = `${app.title} ${app.subtitle || ""} ${app.partBadge || ""} ${app.sheetName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    hubGradingCardsContainer.innerHTML = "";
    if (!apps.length) {
      hubGradingCardsContainer.innerHTML = `<p class="muted">Không tìm thấy trang bài tập nào khớp bộ lọc.</p>`;
      return;
    }

    apps.forEach((app) => {
      const tests = getTestsForGradingApp(app);
      const isListening = app.section === "LISTENING";
      const box = document.createElement("div");
      box.className = "hub-grading-box";
      box.id = `grading-box-${app.id}`;

      const top = document.createElement("div");
      top.className = "hub-grading-top";
      top.innerHTML = `
        <div>
          <span class="app-part-tag ${isListening ? "is-listening" : "is-reading"}">${escapeHtml(app.partBadge || "")}</span>
          <h3>${escapeHtml(app.title)}</h3>
          <p class="muted">Khóa: <code>${escapeHtml(app.gradingConfigKey)}</code> • Hiện tại: <strong>${escapeHtml(getAppGradingSummary(app))}</strong></p>
        </div>
      `;

      if (tests.length > 1) {
        const pageBulk = document.createElement("div");
        pageBulk.className = "hub-grading-page-bulk";
        const sel = document.createElement("select");
        sel.className = "filter-select";
        Object.keys(GRADING_MODE_META).forEach((mKey) => {
          const o = document.createElement("option");
          o.value = mKey;
          o.textContent = GRADING_MODE_META[mKey].label;
          sel.appendChild(o);
        });
        sel.value = getEffectiveGradingMode(app, tests[0].id);

        const applyBtn = document.createElement("button");
        applyBtn.type = "button";
        applyBtn.className = "btn btn-secondary btn-sm";
        applyBtn.textContent = `Áp dụng cả ${tests.length} đề`;
        applyBtn.addEventListener("click", () => {
          const chosen = sel.value;
          const nextMap = {};
          tests.forEach((t) => {
            nextMap[t.id] = chosen;
          });
          saveRemoteGradingConfig(app, nextMap, `Đã đặt cả ${tests.length} đề của "${app.title}" sang "${GRADING_MODE_META[chosen].short}"!`);
        });

        pageBulk.appendChild(sel);
        pageBulk.appendChild(applyBtn);
        top.appendChild(pageBulk);
      }

      box.appendChild(top);

      const grid = document.createElement("div");
      grid.className = "hub-grading-grid";

      tests.forEach((t) => {
        const curMode = getEffectiveGradingMode(app, t.id);
        const meta = GRADING_MODE_META[curMode];
        const tile = document.createElement("div");
        tile.className = "hub-grading-tile";
        tile.innerHTML = `
          <div class="hub-grading-tile-head">
            <strong>${escapeHtml(t.adminTitle || t.title)}</strong>
            <span class="grading-mode-pill ${meta.pillClass}">${escapeHtml(meta.short)}</span>
          </div>
        `;

        const select = document.createElement("select");
        select.className = "hub-grading-select";
        Object.keys(GRADING_MODE_META).forEach((mKey) => {
          const opt = document.createElement("option");
          opt.value = mKey;
          opt.textContent = GRADING_MODE_META[mKey].label;
          select.appendChild(opt);
        });
        select.value = curMode;
        select.addEventListener("change", () => {
          const nextMap = {};
          tests.forEach((item) => {
            nextMap[item.id] = item.id === t.id ? select.value : getEffectiveGradingMode(app, item.id);
          });
          saveRemoteGradingConfig(
            app,
            nextMap,
            `Đã đặt "${t.adminTitle || t.title}" (${app.title}) → ${GRADING_MODE_META[select.value].short}`
          );
        });

        tile.appendChild(select);
        grid.appendChild(tile);
      });

      box.appendChild(grid);
      hubGradingCardsContainer.appendChild(box);
    });
  }

  if (gradingPartFilter) gradingPartFilter.addEventListener("change", renderGradingControlCenter);
  if (gradingSearchInput) gradingSearchInput.addEventListener("input", renderGradingControlCenter);
  if (applyGlobalGradingBtn) {
    applyGlobalGradingBtn.addEventListener("click", async () => {
      if (!superUnlocked || !superSessionPasscode) return;
      const chosen = globalGradingModeSelect ? globalGradingModeSelect.value : "show_answers";
      const meta = GRADING_MODE_META[chosen] || GRADING_MODE_META.show_answers;
      const apps = getMergedCatalog().filter((a) => Boolean(a.gradingConfigKey));
      if (!confirm(`Áp dụng chế độ "${meta.label}" cho toàn bộ ${apps.length} trang bài tập?`)) return;

      applyGlobalGradingBtn.disabled = true;
      const orig = applyGlobalGradingBtn.textContent;
      applyGlobalGradingBtn.textContent = "Đang áp dụng...";
      await Promise.all(
        apps.map((app) => {
          const nextMap = {};
          getTestsForGradingApp(app).forEach((t) => {
            nextMap[t.id] = chosen;
          });
          return saveRemoteGradingConfig(app, nextMap, null);
        })
      );
      applyGlobalGradingBtn.disabled = false;
      applyGlobalGradingBtn.textContent = orig;
      showToast(`✓ Đã áp dụng "${meta.short}" cho toàn bộ ${apps.length} trang!`);
    });
  }

  // ---------- View 3C: Global & Per-Webpage Email Notification Center ----------
  async function saveSingleAppEmailConfig(app, enabled, recipientVal) {
    if (!superUnlocked || !superSessionPasscode) return;
    if (recipientVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientVal)) {
      alert("Địa chỉ email không hợp lệ.");
      return;
    }
    const baseUrl = getAppsScriptUrl();
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "setEmailConfig",
          passcode: superSessionPasscode,
          sheet: app.sheetName,
          enabled: Boolean(enabled),
          recipient: recipientVal
        })
      });
      const data = await res.json();
      if (data && data.status === "ok" && data.emailConfig) {
        if (!sheetsData[app.sheetName]) sheetsData[app.sheetName] = { exists: true, results: [] };
        sheetsData[app.sheetName].emailConfig = data.emailConfig;
        renderGlobalKpis();
        renderAppsCatalogGrid();
        renderEmailControlCenter();
        showToast(`✓ Đã lưu cấu hình Email cho "${app.title}"!`);
      } else if (data && data.status === "unauthorized") {
        lockHubImmediately();
      }
    } catch {
      showToast("⚠ Lỗi kết nối khi lưu cấu hình Email.");
    }
  }

  async function sendSingleAppTestEmail(app, recipientVal, btnEl) {
    if (!superUnlocked || !superSessionPasscode) return;
    const baseUrl = getAppsScriptUrl();
    const orig = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = "Đang gửi...";
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "testEmail",
          passcode: superSessionPasscode,
          sheet: app.sheetName,
          recipient: recipientVal
        })
      });
      const data = await res.json();
      if (data && data.status === "ok") {
        showToast(`✓ Đã gửi email thử tới ${data.sentTo}!`);
      } else {
        alert(`Không gửi được email thử: ${(data && data.message) || "Lỗi không xác định"}`);
      }
    } catch {
      alert("Không thể kết nối máy chủ Apps Script để gửi email thử.");
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = orig;
    }
  }

  async function applyBatchEmailAction(enabled, keepExistingRecipient) {
    if (!superUnlocked || !superSessionPasscode) return;
    const recipientVal = (bulkEmailRecipientInput.value || "").trim();
    if (!keepExistingRecipient && recipientVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientVal)) {
      bulkEmailStatusMsg.textContent = "⚠ Địa chỉ email không hợp lệ.";
      return;
    }
    const apps = getMergedCatalog();
    const sheetNames = apps.map((a) => a.sheetName);
    bulkEmailStatusMsg.textContent = "Đang đồng bộ cài đặt Email đồng loạt lên Google Sheets...";

    try {
      const res = await fetch(getAppsScriptUrl(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "setBatchEmailConfig",
          passcode: superSessionPasscode,
          sheets: sheetNames,
          enabled: Boolean(enabled),
          recipient: recipientVal,
          keepExistingRecipient: Boolean(keepExistingRecipient)
        })
      });
      const data = await res.json();
      if (data && data.status === "ok" && data.updatedConfigs) {
        Object.keys(data.updatedConfigs).forEach((sName) => {
          if (!sheetsData[sName]) sheetsData[sName] = { exists: true, results: [] };
          sheetsData[sName].emailConfig = data.updatedConfigs[sName];
        });
        bulkEmailStatusMsg.textContent = `✓ Đã cập nhật cài đặt Email cho toàn bộ ${sheetNames.length} trang!`;
        renderGlobalKpis();
        renderAppsCatalogGrid();
        renderEmailControlCenter();
      } else if (data && data.status === "unauthorized") {
        lockHubImmediately();
      }
    } catch {
      bulkEmailStatusMsg.textContent = "⚠ Lỗi kết nối Google Sheets khi lưu cài đặt Email đồng loạt.";
    }
  }

  bulkEnableAllEmailBtn.addEventListener("click", () => applyBatchEmailAction(true, true));
  bulkDisableAllEmailBtn.addEventListener("click", () => applyBatchEmailAction(false, true));
  bulkApplyRecipientBtn.addEventListener("click", () => applyBatchEmailAction(true, false));

  function renderEmailControlCenter() {
    const apps = getMergedCatalog();
    hubEmailCardsContainer.innerHTML = "";
    if (ownerEmail && !bulkEmailRecipientInput.placeholder.includes(ownerEmail)) {
      bulkEmailRecipientInput.placeholder = `Mặc định: ${ownerEmail}`;
    }

    apps.forEach((app) => {
      const cfg = getAppEmailConfig(app);
      const card = document.createElement("div");
      card.className = "hub-email-card";
      card.id = `email-card-${app.id}`;

      const head = document.createElement("div");
      head.className = "hub-email-card-head";
      head.innerHTML = `
        <div>
          <h4>${escapeHtml(app.title)}</h4>
          <p class="muted" style="font-size:0.8rem;">Sheet: <code>${escapeHtml(app.sheetName)}</code></p>
        </div>
      `;

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = `btn btn-sm ${cfg.enabled ? "btn-primary" : "btn-outline"}`;
      toggleBtn.textContent = cfg.enabled ? "📧 Đang BẬT" : "🔕 Đang TẮT";
      toggleBtn.addEventListener("click", () => saveSingleAppEmailConfig(app, !cfg.enabled, cfg.recipient || ""));
      head.appendChild(toggleBtn);
      card.appendChild(head);

      const row = document.createElement("div");
      row.className = "hub-email-row";

      const inp = document.createElement("input");
      inp.type = "email";
      inp.className = "search-input";
      inp.value = cfg.recipient || "";
      inp.placeholder = ownerEmail ? `Mặc định: ${ownerEmail}` : "Email chủ Google Sheet";
      row.appendChild(inp);

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn btn-secondary btn-sm";
      saveBtn.textContent = "Lưu";
      saveBtn.addEventListener("click", () => saveSingleAppEmailConfig(app, cfg.enabled, inp.value.trim()));
      row.appendChild(saveBtn);

      const testBtn = document.createElement("button");
      testBtn.type = "button";
      testBtn.className = "btn btn-outline btn-sm";
      testBtn.textContent = "📨 Gửi thử";
      testBtn.addEventListener("click", () => sendSingleAppTestEmail(app, inp.value.trim(), testBtn));
      row.appendChild(testBtn);

      card.appendChild(row);
      hubEmailCardsContainer.appendChild(card);
    });
  }

  // ---------- View 4: Universal Teacher Review Selector ----------
  let lastLoadedReviewAppId = "";

  function syncReviewOpenLink() {
    const apps = getMergedCatalog();
    const chosen = apps.find((a) => a.id === hubReviewAppSelect.value) || apps[0];
    if (chosen && hubReviewOpenLiveLink) {
      hubReviewOpenLiveLink.href = chosen.url;
    }
  }

  function populateReviewAppSelector(preserveCurrent) {
    const apps = getMergedCatalog();
    const prev = preserveCurrent ? hubReviewAppSelect.value : "";
    hubReviewAppSelect.innerHTML = "";
    apps.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = `[${a.partBadge}] ${a.title}`;
      hubReviewAppSelect.appendChild(opt);
    });
    if (prev && apps.some((a) => a.id === prev)) {
      hubReviewAppSelect.value = prev;
    }
    syncReviewOpenLink();
  }

  function ensureReviewLoaded() {
    const apps = getMergedCatalog();
    const chosen = apps.find((a) => a.id === hubReviewAppSelect.value) || apps[0];
    if (!chosen) return;
    syncReviewOpenLink();
    if (lastLoadedReviewAppId !== chosen.id && window.ToeicHubReview) {
      lastLoadedReviewAppId = chosen.id;
      window.ToeicHubReview.loadAppForReview(chosen);
    }
  }

  hubReviewAppSelect.addEventListener("change", () => {
    const apps = getMergedCatalog();
    const chosen = apps.find((a) => a.id === hubReviewAppSelect.value);
    syncReviewOpenLink();
    if (chosen && window.ToeicHubReview) {
      lastLoadedReviewAppId = chosen.id;
      window.ToeicHubReview.loadAppForReview(chosen);
    }
  });

  // ---------- Add / Delete Cloud Custom Webpage ----------
  openAddAppModalBtn.addEventListener("click", () => {
    customAppEditId.value = "";
    addAppModalTitle.textContent = "Thêm Webpage TOEIC mới vào Hub";
    addAppForm.reset();
    customAppFormError.classList.add("hidden");
    addAppModal.classList.remove("hidden");
  });

  closeAddAppModalBtn.addEventListener("click", () => addAppModal.classList.add("hidden"));

  async function persistCustomCatalogToCloud(nextCustomList) {
    const res = await fetch(getAppsScriptUrl(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "saveHubCatalog",
        passcode: superSessionPasscode,
        catalog: nextCustomList
      })
    });
    const data = await res.json();
    if (data && data.status === "ok") {
      customCatalog = Array.isArray(data.customCatalog) ? data.customCatalog : nextCustomList;
      await refreshHubFromCloud(true);
      return true;
    }
    if (data && data.status === "unauthorized") {
      lockHubImmediately();
    }
    return false;
  }

  addAppForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = customAppTitle.value.trim();
    const subtitle = customAppSubtitle.value.trim();
    const url = customAppUrl.value.trim();
    const sheetName = customAppSheetName.value.trim();
    const checkedParts = Array.from(addAppForm.querySelectorAll('input[name="customPart"]:checked')).map((el) => el.value);

    if (!title || !url || !sheetName || !checkedParts.length) {
      customAppFormError.textContent = "Vui lòng nhập đủ Tên trang, URL, Tên Tab Sheet và chọn ít nhất 1 Phần thi TOEIC.";
      customAppFormError.classList.remove("hidden");
      return;
    }

    const isListening = checkedParts.every((p) => ["part1", "part2", "part3", "part4"].includes(p));
    const partNums = checkedParts.map((p) => p.replace("part", ""));
    const partBadge = partNums.length === 1 ? `Part ${partNums[0]}` : `Part ${partNums.join(" & ")}`;
    const normalizedUrl = url.endsWith("/") ? url : `${url}/`;
    const slug =
      customAppEditId.value ||
      normalizedUrl
        .replace(/^https?:\/\/[^/]+\//i, "")
        .replace(/\/+$/, "")
        .replace(/[^a-zA-Z0-9_-]/g, "-") ||
      `custom-${Date.now()}`;

    const tCount = Math.max(1, Number(customAppTestCount.value || 1));
    const cfgKey = customAppConfigKey.value.trim() || null;

    const newItem = {
      id: slug,
      title,
      subtitle: subtitle || `${partBadge} • ${tCount} đề`,
      section: isListening ? "LISTENING" : "READING",
      parts: checkedParts,
      partBadge,
      url: normalizedUrl,
      dataJsUrl: `${normalizedUrl}data.js`,
      sheetName,
      questionRange: customAppRange.value.trim() || "—",
      questionsPerTest: Math.max(1, Number(customAppQCount.value || 30)),
      testCount: tCount,
      gradingMode: "Chuẩn TOEIC Web Quiz",
      configKey: cfgKey,
      tests:
        cfgKey && tCount > 1
          ? Array.from({ length: tCount }, (_, i) => ({
              id: `test${i + 1}`,
              title: `Test ${i + 1}`,
              adminTitle: `Test ${i + 1}`
            }))
          : null
    };

    const nextList = customCatalog.filter((x) => x.id !== newItem.id);
    nextList.push(newItem);

    const submitBtn = addAppForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    const ok = await persistCustomCatalogToCloud(nextList);
    submitBtn.disabled = false;

    if (ok) {
      addAppModal.classList.add("hidden");
      showToast(`✓ Đã thêm "${title}" vào TOEIC PRACTICE HUB!`);
    } else {
      customAppFormError.textContent = "Không thể lưu lên Google Sheets. Vui lòng thử lại.";
      customAppFormError.classList.remove("hidden");
    }
  });

  async function deleteCustomCatalogApp(appId) {
    if (!confirm("Xóa webpage tùy chỉnh này khỏi danh mục Hub? (Dữ liệu điểm trên Google Sheet vẫn được giữ nguyên)")) {
      return;
    }
    const nextList = customCatalog.filter((x) => x.id !== appId);
    const ok = await persistCustomCatalogToCloud(nextList);
    if (ok) showToast("✓ Đã xóa webpage khỏi danh mục Hub.");
  }
})();
