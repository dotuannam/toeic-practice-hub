/* ==========================================================================
   Universal Multi-Webpage Teacher Review & 5-Color Highlighter Engine (Hub)
   Dynamically fetches any registered TOEIC webpage's data.js into an isolated
   sandbox, resolves relative image assets, and renders full Teacher Review
   with 5 vivid highlighter pens (#FFFFFF paper / #000000 ink).
   Security: Strictly operates only while #hubWorkspace is unlocked & wipes DOM on lock.
   ========================================================================== */
(() => {
  const COLORS = [
    { id: "yellow", label: "Vàng", key: "1" },
    { id: "green", label: "Xanh lá", key: "2" },
    { id: "blue", label: "Xanh dương", key: "3" },
    { id: "pink", label: "Hồng", key: "4" },
    { id: "orange", label: "Cam", key: "5" }
  ];
  const VALID_COLORS = new Set(COLORS.map((c) => c.id));

  const hubWorkspace = document.getElementById("hubWorkspace");
  const viewReview = document.getElementById("viewReview");
  const reviewPane = document.getElementById("hubReviewMount");
  const statusEl = document.getElementById("hubReviewStatus");

  if (!hubWorkspace || !viewReview || !reviewPane) return;

  const dataCacheByAppId = {};
  let currentApp = null;
  let activeSandbox = null;
  let activeSchema = "unknown";
  let isMultiTest = false;

  let activeTool = "yellow";
  let currentReviewTestId = "default";
  let currentPartFilter = "all";
  let showAllAnswers = false;
  const revealedQuestions = new Set();
  let highlightsMap = {};
  let undoStack = [];
  let lightboxEl = null;

  function isHubReviewActive() {
    return !hubWorkspace.classList.contains("hidden") && !viewReview.classList.contains("hidden");
  }

  function detectSchema(sb) {
    if (!sb) return "unknown";
    if (Array.isArray(sb.TEST_PASSAGES)) return "part7";
    if (Array.isArray(sb.TEST_QUESTIONS)) return "part5_single";
    if (Array.isArray(sb.ALL_TESTS) && sb.ALL_TESTS[0]) {
      const t0 = sb.ALL_TESTS[0];
      if (Array.isArray(t0.passages)) return "part7_multi";
      if (Array.isArray(t0.questions)) return "part5_multi";
      if (Array.isArray(t0.parts) && t0.parts[0] && Array.isArray(t0.parts[0].groups)) return "part34_multi";
      if (Array.isArray(t0.parts)) return "part12_multi";
    }
    if (Array.isArray(sb.TEST_PARTS) && sb.TEST_PARTS[0]) {
      if (Array.isArray(sb.TEST_PARTS[0].groups)) return "part34_single";
      return "part12_single";
    }
    return "unknown";
  }

  function resolveAssetUrl(relPath) {
    if (!relPath) return "";
    if (/^https?:\/\//i.test(relPath)) return relPath;
    try {
      const base = currentApp && currentApp.url ? currentApp.url : window.location.href;
      const normalizedBase = base.endsWith("/") ? base : `${base}/`;
      return new URL(relPath, normalizedBase).href;
    } catch {
      return relPath;
    }
  }

  function getStorageKey() {
    const appSlug = currentApp ? String(currentApp.id).replace(/[^a-zA-Z0-9_-]/g, "_") : "default_app";
    return `toeic_hub_hl_v1__${appSlug}__${currentReviewTestId}`;
  }

  function loadHighlightsForCurrentTest() {
    undoStack = [];
    try {
      const raw = JSON.parse(localStorage.getItem(getStorageKey()) || "{}");
      if (raw && typeof raw === "object") {
        const cleaned = {};
        Object.keys(raw).forEach((k) => {
          if (Array.isArray(raw[k])) {
            cleaned[k] = raw[k]
              .filter(
                (seg) =>
                  seg && Number.isFinite(seg.s) && Number.isFinite(seg.e) && seg.e > seg.s && VALID_COLORS.has(seg.c)
              )
              .map((seg) => ({ s: seg.s, e: seg.e, c: seg.c }));
          }
        });
        highlightsMap = cleaned;
        return;
      }
    } catch {
      // Ignore parse errors
    }
    highlightsMap = {};
  }

  function saveHighlightsForCurrentTest() {
    try {
      localStorage.setItem(getStorageKey(), JSON.stringify(highlightsMap));
    } catch {
      // Ignore quota errors
    }
  }

  function pushUndoSnapshot() {
    undoStack.push(JSON.stringify(highlightsMap));
    if (undoStack.length > 40) undoStack.shift();
    updateUndoButtonState();
  }

  function applyIntervalChange(existingIntervals, ns, ne, colorOrNull) {
    const base = Array.isArray(existingIntervals) ? existingIntervals : [];
    const next = [];
    for (let i = 0; i < base.length; i++) {
      const seg = base[i];
      if (seg.e <= ns || seg.s >= ne) {
        next.push({ s: seg.s, e: seg.e, c: seg.c });
      } else {
        if (seg.s < ns) next.push({ s: seg.s, e: ns, c: seg.c });
        if (seg.e > ne) next.push({ s: ne, e: seg.e, c: seg.c });
      }
    }
    if (colorOrNull && VALID_COLORS.has(colorOrNull)) {
      next.push({ s: ns, e: ne, c: colorOrNull });
    }
    next.sort((a, b) => a.s - b.s);
    const merged = [];
    for (let i = 0; i < next.length; i++) {
      const seg = next[i];
      if (seg.e <= seg.s) continue;
      const prev = merged[merged.length - 1];
      if (prev && prev.e === seg.s && prev.c === seg.c) {
        prev.e = seg.e;
      } else {
        merged.push({ s: seg.s, e: seg.e, c: seg.c });
      }
    }
    return merged;
  }

  function renderHighlightedElement(el) {
    const hlId = el.dataset.hlId;
    const raw = el.dataset.rawText ?? "";
    const intervals = (hlId && highlightsMap[hlId]) || [];
    if (!intervals.length) {
      el.textContent = raw;
      return;
    }
    const frag = document.createDocumentFragment();
    let cursor = 0;
    for (let i = 0; i < intervals.length; i++) {
      const seg = intervals[i];
      const s = Math.max(cursor, Math.min(raw.length, seg.s));
      const e = Math.max(s, Math.min(raw.length, seg.e));
      if (s > cursor) {
        frag.appendChild(document.createTextNode(raw.slice(cursor, s)));
      }
      if (e > s) {
        const mark = document.createElement("mark");
        mark.className = `hl-mark hl-${seg.c}`;
        mark.dataset.hl = seg.c;
        mark.dataset.s = String(s);
        mark.dataset.e = String(e);
        mark.textContent = raw.slice(s, e);
        frag.appendChild(mark);
      }
      cursor = e;
    }
    if (cursor < raw.length) {
      frag.appendChild(document.createTextNode(raw.slice(cursor)));
    }
    el.innerHTML = "";
    el.appendChild(frag);
  }

  function createHighlightableEl(tag, className, hlId, text) {
    const el = document.createElement(tag);
    el.className = `${className} rev-hl-target`.trim();
    el.dataset.hlId = hlId;
    el.dataset.rawText = String(text ?? "");
    renderHighlightedElement(el);
    return el;
  }

  function getCharOffsetInside(rootEl, containerNode, nodeOffset) {
    const r = document.createRange();
    r.selectNodeContents(rootEl);
    r.setEnd(containerNode, nodeOffset);
    return r.toString().length;
  }

  function handleSelectionHighlight() {
    if (!isHubReviewActive() || activeTool === "off") return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

    const range = sel.getRangeAt(0);
    if (!reviewPane.contains(range.commonAncestorContainer)) return;

    const targets = Array.from(reviewPane.querySelectorAll(".rev-hl-target[data-hl-id]")).filter((el) =>
      range.intersectsNode(el)
    );
    if (!targets.length) return;

    const colorToApply = activeTool === "erase" ? null : activeTool;
    const pendingUpdates = [];

    targets.forEach((el) => {
      const rawLen = (el.dataset.rawText || "").length;
      if (!rawLen) return;
      const startOff = el.contains(range.startContainer)
        ? getCharOffsetInside(el, range.startContainer, range.startOffset)
        : 0;
      const endOff = el.contains(range.endContainer)
        ? getCharOffsetInside(el, range.endContainer, range.endOffset)
        : rawLen;

      const s = Math.max(0, Math.min(rawLen, startOff));
      const e = Math.max(s, Math.min(rawLen, endOff));
      if (e > s) pendingUpdates.push({ el, hlId: el.dataset.hlId, s, e });
    });

    if (!pendingUpdates.length) return;

    pushUndoSnapshot();
    pendingUpdates.forEach(({ el, hlId, s, e }) => {
      const updated = applyIntervalChange(highlightsMap[hlId], s, e, colorToApply);
      if (updated.length) highlightsMap[hlId] = updated;
      else delete highlightsMap[hlId];
      renderHighlightedElement(el);
    });
    saveHighlightsForCurrentTest();
    sel.removeAllRanges();
  }

  function toggleWholeElementHighlight(el) {
    if (!el || activeTool === "off") return;
    const hlId = el.dataset.hlId;
    const rawLen = (el.dataset.rawText || "").length;
    if (!hlId || !rawLen) return;

    const existing = highlightsMap[hlId] || [];
    let targetColor = activeTool === "erase" ? null : activeTool;
    if (
      targetColor &&
      existing.length === 1 &&
      existing[0].s === 0 &&
      existing[0].e === rawLen &&
      existing[0].c === targetColor
    ) {
      targetColor = null;
    }

    pushUndoSnapshot();
    const updated = applyIntervalChange(existing, 0, rawLen, targetColor);
    if (updated.length) highlightsMap[hlId] = updated;
    else delete highlightsMap[hlId];
    renderHighlightedElement(el);
    saveHighlightsForCurrentTest();
  }

  reviewPane.addEventListener("click", (e) => {
    if (!isHubReviewActive()) return;
    const zoomImg = e.target.closest(".rev-zoomable-img");
    if (zoomImg) {
      openLightbox(zoomImg.src, zoomImg.alt);
      return;
    }
    if (activeTool === "erase") {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const mark = e.target.closest("mark.hl-mark");
      if (mark && reviewPane.contains(mark)) {
        const host = mark.closest(".rev-hl-target[data-hl-id]");
        if (host) {
          const s = Number(mark.dataset.s);
          const end = Number(mark.dataset.e);
          if (Number.isFinite(s) && Number.isFinite(end) && end > s) {
            pushUndoSnapshot();
            const hlId = host.dataset.hlId;
            const updated = applyIntervalChange(highlightsMap[hlId], s, end, null);
            if (updated.length) highlightsMap[hlId] = updated;
            else delete highlightsMap[hlId];
            renderHighlightedElement(host);
            saveHighlightsForCurrentTest();
          }
        }
      }
    }
  });

  document.addEventListener("mouseup", () => setTimeout(handleSelectionHighlight, 10));
  document.addEventListener("touchend", () => setTimeout(handleSelectionHighlight, 30));

  document.addEventListener("keydown", (e) => {
    if (!isHubReviewActive()) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName)) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      performUndo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const colorHit = COLORS.find((c) => c.key === e.key);
    if (colorHit) setActiveTool(colorHit.id);
    else if (e.key.toLowerCase() === "e" || e.key === "0") setActiveTool("erase");
    else if (e.key === "Escape" && lightboxEl) closeLightbox();
  });

  function performUndo() {
    if (!undoStack.length) return;
    const prevJson = undoStack.pop();
    try {
      highlightsMap = JSON.parse(prevJson) || {};
      saveHighlightsForCurrentTest();
      reviewPane.querySelectorAll(".rev-hl-target[data-hl-id]").forEach((el) => renderHighlightedElement(el));
    } catch {
      // Ignore
    }
    updateUndoButtonState();
  }

  function clearAllCurrentHighlights() {
    if (!Object.keys(highlightsMap).length) return;
    if (!confirm("Xóa toàn bộ các vết highlight trên đề đang xem?")) return;
    pushUndoSnapshot();
    highlightsMap = {};
    saveHighlightsForCurrentTest();
    reviewPane.querySelectorAll(".rev-hl-target[data-hl-id]").forEach((el) => renderHighlightedElement(el));
  }

  function updateUndoButtonState() {
    const btn = document.getElementById("revUndoBtn");
    if (btn) btn.disabled = undoStack.length === 0;
  }

  function setActiveTool(tool) {
    activeTool = tool;
    reviewPane.dataset.activeTool = tool;
    reviewPane.querySelectorAll("[data-tool]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tool === tool);
    });
  }

  function openLightbox(src, alt) {
    closeLightbox();
    lightboxEl = document.createElement("div");
    lightboxEl.className = "rev-lightbox";
    const img = document.createElement("img");
    img.src = src;
    img.alt = alt || "Zoomed exam visual";
    lightboxEl.appendChild(img);
    lightboxEl.addEventListener("click", closeLightbox);
    document.body.appendChild(lightboxEl);
  }

  function closeLightbox() {
    if (lightboxEl) {
      lightboxEl.remove();
      lightboxEl = null;
    }
  }

  function getAllCurrentQuestionNumbers() {
    const nums = [];
    reviewPane.querySelectorAll("[data-rev-qnum]").forEach((card) => nums.push(Number(card.dataset.revQnum)));
    return nums;
  }

  function syncAnswerRevealUI() {
    const masterBtn = document.getElementById("revMasterAnswerBtn");
    const allNums = getAllCurrentQuestionNumbers();
    const allRevealed = allNums.length > 0 && allNums.every((n) => revealedQuestions.has(n));
    showAllAnswers = allRevealed;

    if (masterBtn) {
      masterBtn.classList.toggle("active", showAllAnswers);
      masterBtn.innerHTML = showAllAnswers ? "🙈 Ẩn tất cả đáp án đúng" : "👁️ Hiện tất cả đáp án đúng";
    }

    reviewPane.querySelectorAll("[data-rev-qnum]").forEach((card) => {
      const qNum = Number(card.dataset.revQnum);
      const ans = card.dataset.revCorrect || "";
      const shown = revealedQuestions.has(qNum);
      card.classList.toggle("is-answer-shown", shown);

      const btn = card.querySelector(".rev-q-ans-btn");
      if (btn) {
        btn.classList.toggle("is-shown", shown);
        btn.textContent = shown ? `✓ Đáp án: (${ans})` : "👁️ Hiện đáp án";
      }

      const pill = document.getElementById(`rev-pill-${qNum}`);
      if (pill) pill.classList.toggle("is-revealed", shown);
    });
  }

  function toggleSingleQuestionAnswer(qNum) {
    if (revealedQuestions.has(qNum)) revealedQuestions.delete(qNum);
    else revealedQuestions.add(qNum);
    syncAnswerRevealUI();
  }

  function toggleAllAnswers() {
    const allNums = getAllCurrentQuestionNumbers();
    if (showAllAnswers) revealedQuestions.clear();
    else allNums.forEach((n) => revealedQuestions.add(n));
    syncAnswerRevealUI();
  }

  function buildStandardQuestionCard(qNum, promptText, optionsMap, correctLetter) {
    const card = document.createElement("article");
    card.className = "rev-question-card";
    card.id = `rev-q-${qNum}`;
    card.dataset.revQnum = String(qNum);
    card.dataset.revCorrect = String(correctLetter || "");

    const top = document.createElement("div");
    top.className = "rev-q-top";
    const cleanPrompt = String(promptText ?? "").replace(/^Question\s+\d+:\s*/i, "");
    const promptEl = createHighlightableEl("div", "rev-q-prompt", `q-${qNum}-prompt`, `${qNum}. ${cleanPrompt}`);
    top.appendChild(promptEl);

    const ansBtn = document.createElement("button");
    ansBtn.type = "button";
    ansBtn.className = "rev-q-ans-btn";
    ansBtn.textContent = "👁️ Hiện đáp án";
    ansBtn.addEventListener("click", () => toggleSingleQuestionAnswer(qNum));
    top.appendChild(ansBtn);
    card.appendChild(top);

    const optsList = document.createElement("div");
    optsList.className = "rev-options-list";

    ["A", "B", "C", "D"].forEach((L) => {
      if (!optionsMap || !(L in optionsMap)) return;
      const row = document.createElement("div");
      row.className = `rev-option-row${correctLetter === L ? " is-correct-choice" : ""}`;

      const left = document.createElement("div");
      left.className = "rev-option-left";

      const badge = document.createElement("button");
      badge.type = "button";
      badge.className = "rev-opt-badge";
      badge.title = `Bấm để tô màu / bỏ tô màu cả đáp án (${L})`;
      badge.textContent = L;

      const optTextEl = createHighlightableEl("div", "rev-opt-text", `q-${qNum}-opt-${L}`, String(optionsMap[L] ?? ""));
      badge.addEventListener("click", () => toggleWholeElementHighlight(optTextEl));

      left.appendChild(badge);
      left.appendChild(optTextEl);
      row.appendChild(left);

      const tag = document.createElement("span");
      tag.className = "rev-correct-tag";
      tag.textContent = "✓ Đáp án đúng";
      row.appendChild(tag);

      optsList.appendChild(row);
    });

    card.appendChild(optsList);
    return card;
  }

  function buildStickyToolbar(pillsNumbers) {
    const bar = document.createElement("div");
    bar.className = "rev-sticky-toolbar";

    const row1 = document.createElement("div");
    row1.className = "rev-toolbar-row";

    const leftGroup = document.createElement("div");
    leftGroup.className = "rev-toolbar-group";

    if (isMultiTest && activeSandbox && Array.isArray(activeSandbox.ALL_TESTS)) {
      const lbl = document.createElement("span");
      lbl.className = "rev-toolbar-label";
      lbl.textContent = "Chọn Đề:";
      leftGroup.appendChild(lbl);

      const sel = document.createElement("select");
      sel.className = "rev-select";
      sel.id = "revTestSelect";
      activeSandbox.ALL_TESTS.forEach((t) => {
        const opt = document.createElement("option");
        opt.value = t.id;
        opt.textContent = t.adminTitle || t.title;
        opt.selected = t.id === currentReviewTestId;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", () => {
        currentReviewTestId = sel.value;
        currentPartFilter = "all";
        revealedQuestions.clear();
        showAllAnswers = false;
        renderCurrentSandbox();
      });
      leftGroup.appendChild(sel);
    } else {
      const titleBadge = document.createElement("span");
      titleBadge.className = "rev-toolbar-label";
      titleBadge.textContent = currentApp ? `📖 ${currentApp.title}` : "📖 Chế độ Sửa bài";
      leftGroup.appendChild(titleBadge);
    }

    if (
      activeSchema === "part34_multi" ||
      activeSchema === "part34_single" ||
      activeSchema === "part12_single" ||
      activeSchema === "part12_multi"
    ) {
      const isP34 = activeSchema === "part34_multi" || activeSchema === "part34_single";
      const filters = isP34
        ? [
            { id: "all", label: "Tất cả" },
            { id: "part3", label: "Part 3 (32–70)" },
            { id: "part4", label: "Part 4 (71–100)" }
          ]
        : [
            { id: "all", label: "Tất cả" },
            { id: "part1", label: "Part 1 (1–6 • Hình)" },
            { id: "part2", label: "Part 2 (7–31 • A/B/C)" }
          ];
      filters.forEach((f) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `rev-part-btn${currentPartFilter === f.id ? " active" : ""}`;
        btn.textContent = f.label;
        btn.addEventListener("click", () => {
          currentPartFilter = f.id;
          applyReviewPartFilter();
          row1.querySelectorAll(".rev-part-btn").forEach((b) => b.classList.toggle("active", b === btn));
        });
        leftGroup.appendChild(btn);
      });
    }

    row1.appendChild(leftGroup);

    const rightGroup = document.createElement("div");
    rightGroup.className = "rev-toolbar-group";
    const masterAnsBtn = document.createElement("button");
    masterAnsBtn.type = "button";
    masterAnsBtn.id = "revMasterAnswerBtn";
    masterAnsBtn.className = "rev-answer-master-btn";
    masterAnsBtn.innerHTML = "👁️ Hiện tất cả đáp án đúng";
    masterAnsBtn.addEventListener("click", toggleAllAnswers);
    rightGroup.appendChild(masterAnsBtn);
    row1.appendChild(rightGroup);
    bar.appendChild(row1);

    const row2 = document.createElement("div");
    row2.className = "rev-toolbar-row";

    const colorGroup = document.createElement("div");
    colorGroup.className = "rev-toolbar-group";
    const penLbl = document.createElement("span");
    penLbl.className = "rev-toolbar-label";
    penLbl.textContent = "🖍️ Highlight (5 màu):";
    colorGroup.appendChild(penLbl);

    COLORS.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `rev-color-btn${activeTool === c.id ? " active" : ""}`;
      btn.dataset.tool = c.id;
      btn.title = `Màu ${c.label} (Phím ${c.key}) — Bôi đen chữ hoặc bấm chữ cái A/B/C/D để tô`;
      btn.innerHTML = `<span class="rev-color-swatch"></span><span>${c.label}</span>`;
      btn.addEventListener("click", () => setActiveTool(c.id));
      colorGroup.appendChild(btn);
    });
    row2.appendChild(colorGroup);

    const utilGroup = document.createElement("div");
    utilGroup.className = "rev-toolbar-group";

    const eraseBtn = document.createElement("button");
    eraseBtn.type = "button";
    eraseBtn.className = `rev-util-btn${activeTool === "erase" ? " active" : ""}`;
    eraseBtn.dataset.tool = "erase";
    eraseBtn.textContent = "🧹 Tẩy vết tô";
    eraseBtn.addEventListener("click", () => setActiveTool("erase"));
    utilGroup.appendChild(eraseBtn);

    const offBtn = document.createElement("button");
    offBtn.type = "button";
    offBtn.className = `rev-util-btn${activeTool === "off" ? " active" : ""}`;
    offBtn.dataset.tool = "off";
    offBtn.textContent = "🖱️ Con trỏ";
    offBtn.addEventListener("click", () => setActiveTool("off"));
    utilGroup.appendChild(offBtn);

    const undoBtn = document.createElement("button");
    undoBtn.type = "button";
    undoBtn.id = "revUndoBtn";
    undoBtn.className = "rev-util-btn";
    undoBtn.disabled = undoStack.length === 0;
    undoBtn.textContent = "↩ Hoàn tác";
    undoBtn.addEventListener("click", performUndo);
    utilGroup.appendChild(undoBtn);

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "rev-util-btn rev-clear-btn";
    clearBtn.textContent = "🗑️ Xóa hết màu";
    clearBtn.addEventListener("click", clearAllCurrentHighlights);
    utilGroup.appendChild(clearBtn);

    row2.appendChild(utilGroup);
    bar.appendChild(row2);

    const details = document.createElement("details");
    details.className = "rev-jump-details";
    const summary = document.createElement("summary");
    summary.textContent = `Chuyển nhanh đến câu hỏi (${pillsNumbers[0]}–${pillsNumbers[pillsNumbers.length - 1]}) • Bôi đen từ/câu để highlight; bấm nút tròn (A/B/C/D) để tô nhanh cả đáp án.`;
    details.appendChild(summary);

    const pillsWrap = document.createElement("div");
    pillsWrap.className = "rev-pills-wrap";
    pillsNumbers.forEach((num) => {
      const p = document.createElement("button");
      p.type = "button";
      p.className = "rev-q-pill";
      p.id = `rev-pill-${num}`;
      p.textContent = String(num);
      p.addEventListener("click", () => {
        const target = document.getElementById(`rev-q-${num}`);
        if (target) {
          if (target.closest(".rev-part-section.hidden")) {
            currentPartFilter = "all";
            applyReviewPartFilter();
          }
          target.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
      pillsWrap.appendChild(p);
    });
    details.appendChild(pillsWrap);
    bar.appendChild(details);

    return bar;
  }

  function applyReviewPartFilter() {
    reviewPane.querySelectorAll(".rev-part-section").forEach((sec) => {
      const pid = sec.dataset.partId;
      sec.classList.toggle("hidden", currentPartFilter !== "all" && pid !== currentPartFilter);
    });
  }

  function buildMetaDirectionsCard(sb) {
    const meta = sb.TEST_META;
    if (!meta) return null;
    const box = document.createElement("section");
    box.className = "rev-directions-card";
    box.appendChild(
      createHighlightableEl(
        "h3",
        "rev-directions-title",
        "meta-part-title",
        `${meta.sectionTitle || "READING TEST"} • ${meta.partTitle || "PART 5"}`
      )
    );
    if (Array.isArray(meta.readingIntro)) {
      meta.readingIntro.forEach((p, idx) => {
        box.appendChild(createHighlightableEl("p", "rev-directions-text", `meta-intro-${idx}`, p));
      });
    }
    if (meta.directions) {
      box.appendChild(createHighlightableEl("p", "rev-directions-text", "meta-directions", meta.directions));
    }
    return box;
  }

  function renderPassagesGroups(root, qNums, passagesArr, keyMap) {
    passagesArr.forEach((group, gIdx) => {
      const card = document.createElement("section");
      card.className = "rev-passage-card";

      const header = document.createElement("div");
      header.className = "rev-passage-header";
      header.appendChild(createHighlightableEl("span", "rev-passage-title", `p7-gtitle-${gIdx}`, group.title || ""));
      const typeBadge = document.createElement("span");
      typeBadge.className = "rev-passage-type";
      typeBadge.textContent = group.type || "Reading Passage";
      header.appendChild(typeBadge);
      card.appendChild(header);

      const grid = document.createElement("div");
      grid.className = "rev-passage-grid";
      grid.appendChild(createHighlightableEl("div", "rev-passage-body", `p7-body-${gIdx}`, group.passage || ""));

      const qCol = document.createElement("div");
      qCol.className = "rev-passage-questions";
      (group.questions || []).forEach((q) => {
        qNums.push(q.number);
        const correct = q.a || keyMap[q.number] || keyMap[String(q.number)] || "";
        qCol.appendChild(buildStandardQuestionCard(q.number, q.prompt, q.options, correct));
      });
      grid.appendChild(qCol);
      card.appendChild(grid);
      root.appendChild(card);
    });
  }

  function renderPart34PartsArray(root, qNums, partsArr, keyMap, headerPrefix, dimsMap) {
    partsArr.forEach((part) => {
      const sec = document.createElement("section");
      sec.className = "rev-part-section";
      sec.dataset.partId = part.id;

      const pHead = document.createElement("div");
      pHead.className = "rev-directions-card";
      pHead.appendChild(
        createHighlightableEl(
          "h3",
          "rev-directions-title",
          `p34-head-${part.id}`,
          `${headerPrefix ? headerPrefix + " • " : ""}${part.title} (${part.badge || ""})`
        )
      );
      if (part.directions) {
        pHead.appendChild(createHighlightableEl("p", "rev-directions-text", `p34-dir-${part.id}`, part.directions));
      }
      sec.appendChild(pHead);

      (part.groups || []).forEach((group, gIdx) => {
        const gCard = document.createElement("article");
        gCard.className = "rev-group-card";
        gCard.appendChild(
          createHighlightableEl(
            "div",
            "rev-group-header",
            `p34-g-${part.id}-${gIdx}`,
            group.title || `Questions ${group.range}`
          )
        );

        if (group.graphic) {
          const gBox = document.createElement("div");
          gBox.className = "rev-graphic-box";
          const img = document.createElement("img");
          img.className = "rev-zoomable-img";
          img.src = resolveAssetUrl(group.graphic);
          img.alt = `Graphic Questions ${group.range}`;
          img.loading = "lazy";
          const d = dimsMap && dimsMap[group.graphic];
          if (d) {
            img.width = d.w;
            img.height = d.h;
          }
          gBox.appendChild(img);
          const cap = document.createElement("div");
          cap.className = "rev-zoom-caption";
          cap.textContent = "🔍 Bấm vào hình để phóng to";
          gBox.appendChild(cap);
          gCard.appendChild(gBox);
        }

        const qWrap = document.createElement("div");
        qWrap.className = "rev-group-questions";
        (group.questions || []).forEach((q) => {
          qNums.push(q.number);
          const correct = q.a || keyMap[String(q.number)] || keyMap[q.number] || "";
          qWrap.appendChild(buildStandardQuestionCard(q.number, q.prompt, q.options, correct));
        });
        gCard.appendChild(qWrap);
        sec.appendChild(gCard);
      });

      root.appendChild(sec);
    });
  }

  function buildCompactBubblesRow(qNum, letters, correctLetter) {
    const row = document.createElement("div");
    row.className = "rev-bubbles-row";
    letters.forEach((L) => {
      const bubble = document.createElement("div");
      bubble.className = `rev-option-bubble${correctLetter === L ? " is-correct-choice" : ""}`;
      bubble.title = "Bấm để tô màu highlight đáp án này";

      const txtEl = createHighlightableEl("span", "rev-bubble-label", `q-${qNum}-opt-${L}`, `(${L})`);
      const chk = document.createElement("span");
      chk.className = "rev-bubble-check";
      chk.textContent = "✓";

      bubble.appendChild(txtEl);
      bubble.appendChild(chk);

      bubble.addEventListener("click", (e) => {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) return;
        if (activeTool === "erase" && e.target.closest("mark.hl-mark")) return;
        toggleWholeElementHighlight(txtEl);
      });

      row.appendChild(bubble);
    });
    return row;
  }

  function renderPart12PartsArray(root, qNums, partsArr, keyMap, dimsMap) {
    partsArr.forEach((part) => {
      const sec = document.createElement("section");
      sec.className = "rev-part-section";
      sec.dataset.partId = part.id;

      const pHead = document.createElement("div");
      pHead.className = "rev-directions-card";
      pHead.appendChild(
        createHighlightableEl(
          "h3",
          "rev-directions-title",
          `p12-head-${part.id}`,
          `${part.title} • ${part.subtitle || ""} (${part.badge || ""})`
        )
      );
      if (part.directions) {
        pHead.appendChild(createHighlightableEl("p", "rev-directions-text", `p12-dir-${part.id}`, part.directions));
      }
      sec.appendChild(pHead);

      if (part.id === "part1") {
        const grid = document.createElement("div");
        grid.className = "rev-part1-grid";
        (part.questions || []).forEach((q) => {
          qNums.push(q.number);
          const correct = keyMap[String(q.number)] || keyMap[q.number] || "";

          const card = document.createElement("article");
          card.className = "rev-photo-card";
          card.id = `rev-q-${q.number}`;
          card.dataset.revQnum = String(q.number);
          card.dataset.revCorrect = String(correct);

          const top = document.createElement("div");
          top.className = "rev-q-top";
          top.appendChild(createHighlightableEl("div", "rev-q-prompt", `q-${q.number}-prompt`, `Câu ${q.number}`));

          const ansBtn = document.createElement("button");
          ansBtn.type = "button";
          ansBtn.className = "rev-q-ans-btn";
          ansBtn.textContent = "👁️ Hiện đáp án";
          ansBtn.addEventListener("click", () => toggleSingleQuestionAnswer(q.number));
          top.appendChild(ansBtn);
          card.appendChild(top);

          const frame = document.createElement("div");
          frame.className = "rev-photo-frame";
          const img = document.createElement("img");
          img.className = "rev-zoomable-img";
          img.src = resolveAssetUrl(q.image);
          img.alt = `Part 1 Question ${q.number}`;
          const d = dimsMap && dimsMap[q.image];
          if (d) {
            img.width = d.w;
            img.height = d.h;
          }
          frame.appendChild(img);
          const cap = document.createElement("div");
          cap.className = "rev-zoom-caption";
          cap.textContent = "🔍 Bấm vào ảnh để phóng to";
          frame.appendChild(cap);
          card.appendChild(frame);

          card.appendChild(buildCompactBubblesRow(q.number, part.choices || ["A", "B", "C", "D"], correct));
          grid.appendChild(card);
        });
        sec.appendChild(grid);
      } else {
        const grid = document.createElement("div");
        grid.className = "rev-part2-grid";
        (part.questions || []).forEach((q) => {
          qNums.push(q.number);
          const correct = keyMap[String(q.number)] || keyMap[q.number] || "";

          const card = document.createElement("article");
          card.className = "rev-p2-card";
          card.id = `rev-q-${q.number}`;
          card.dataset.revQnum = String(q.number);
          card.dataset.revCorrect = String(correct);

          const leftGroup = document.createElement("div");
          leftGroup.className = "rev-bubbles-row";
          leftGroup.appendChild(createHighlightableEl("div", "rev-q-prompt", `q-${q.number}-prompt`, `Câu ${q.number}.`));
          leftGroup.appendChild(buildCompactBubblesRow(q.number, part.choices || ["A", "B", "C"], correct));
          card.appendChild(leftGroup);

          const ansBtn = document.createElement("button");
          ansBtn.type = "button";
          ansBtn.className = "rev-q-ans-btn";
          ansBtn.textContent = "👁️ Hiện đáp án";
          ansBtn.addEventListener("click", () => toggleSingleQuestionAnswer(q.number));
          card.appendChild(ansBtn);

          grid.appendChild(card);
        });
        sec.appendChild(grid);
      }

      root.appendChild(sec);
    });
  }

  function renderCurrentSandbox() {
    if (!activeSandbox || hubWorkspace.classList.contains("hidden")) {
      reviewPane.innerHTML = "";
      return;
    }

    loadHighlightsForCurrentTest();
    reviewPane.innerHTML = "";
    reviewPane.dataset.activeTool = activeTool;

    const contentRoot = document.createElement("div");
    contentRoot.className = "rev-paper-root";
    const qNums = [];
    const sb = activeSandbox;

    if (activeSchema === "part7") {
      renderPassagesGroups(contentRoot, qNums, sb.TEST_PASSAGES || [], sb.ANSWER_KEY || {});
    } else if (activeSchema === "part7_multi") {
      const test = sb.ALL_TESTS.find((t) => t.id === currentReviewTestId) || sb.ALL_TESTS[0];
      if (test) {
        const dirCard = buildMetaDirectionsCard(sb);
        if (dirCard) contentRoot.appendChild(dirCard);
        renderPassagesGroups(contentRoot, qNums, test.passages || [], test.answerKey || sb.ANSWER_KEY || {});
      }
    } else if (activeSchema === "part5_single") {
      const dirCard = buildMetaDirectionsCard(sb);
      if (dirCard) contentRoot.appendChild(dirCard);
      const keyMap = sb.ANSWER_KEY || {};
      const stack = document.createElement("div");
      stack.className = "rev-questions-stack";
      (sb.TEST_QUESTIONS || []).forEach((q) => {
        qNums.push(q.number);
        const correct = keyMap[String(q.number)] || keyMap[q.number] || "";
        stack.appendChild(buildStandardQuestionCard(q.number, q.prompt, q.options, correct));
      });
      contentRoot.appendChild(stack);
    } else if (activeSchema === "part5_multi") {
      const test = sb.ALL_TESTS.find((t) => t.id === currentReviewTestId) || sb.ALL_TESTS[0];
      if (test) {
        const dirCard = buildMetaDirectionsCard(sb);
        if (dirCard) contentRoot.appendChild(dirCard);
        const stack = document.createElement("div");
        stack.className = "rev-questions-stack";
        (test.questions || []).forEach((q) => {
          qNums.push(q.id);
          const optsMap = {
            A: q.options[0] ?? "",
            B: q.options[1] ?? "",
            C: q.options[2] ?? "",
            D: q.options[3] ?? ""
          };
          stack.appendChild(buildStandardQuestionCard(q.id, q.q, optsMap, q.a));
        });
        contentRoot.appendChild(stack);
      }
    } else if (activeSchema === "part34_multi") {
      const test = sb.ALL_TESTS.find((t) => t.id === currentReviewTestId) || sb.ALL_TESTS[0];
      if (test) {
        renderPart34PartsArray(
          contentRoot,
          qNums,
          test.parts || [],
          test.answerKey || {},
          test.adminTitle || test.title,
          sb.GRAPHIC_DIMS || {}
        );
      }
    } else if (activeSchema === "part34_single") {
      renderPart34PartsArray(contentRoot, qNums, sb.TEST_PARTS || [], sb.ANSWER_KEY || {}, "", sb.GRAPHIC_DIMS || {});
    } else if (activeSchema === "part12_single") {
      renderPart12PartsArray(contentRoot, qNums, sb.TEST_PARTS || [], sb.ANSWER_KEY || {}, sb.PHOTO_DIMS || {});
    } else if (activeSchema === "part12_multi") {
      const test = sb.ALL_TESTS.find((t) => t.id === currentReviewTestId) || sb.ALL_TESTS[0];
      if (test) {
        renderPart12PartsArray(
          contentRoot,
          qNums,
          test.parts || [],
          test.answerKey || sb.ANSWER_KEY || {},
          sb.PHOTO_DIMS || {}
        );
      }
    }

    const toolbar = buildStickyToolbar(qNums.length ? qNums : [1]);
    reviewPane.appendChild(toolbar);
    reviewPane.appendChild(contentRoot);

    applyReviewPartFilter();
    syncAnswerRevealUI();
    updateUndoButtonState();
  }

  async function loadAppForReview(appObj) {
    if (!appObj || hubWorkspace.classList.contains("hidden")) return;
    currentApp = appObj;
    revealedQuestions.clear();
    showAllAnswers = false;
    currentPartFilter = "all";
    reviewPane.innerHTML = "";

    const dataUrl =
      appObj.dataJsUrl ||
      (appObj.url ? `${appObj.url.replace(/\/+$/, "")}/data.js` : "");

    if (!dataUrl) {
      if (statusEl) statusEl.textContent = "Trang này chưa cấu hình đường dẫn data.js để sửa bài trực tiếp.";
      return;
    }

    if (statusEl) statusEl.textContent = `Đang tải đề bài từ ${appObj.title}...`;

    try {
      let sb = dataCacheByAppId[appObj.id];
      if (!sb) {
        const res = await fetch(`${dataUrl}${dataUrl.includes("?") ? "&" : "?"}_t=${Date.now()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const jsText = await res.text();
        sb = {};
        const loader = new Function("window", jsText);
        loader(sb);
        dataCacheByAppId[appObj.id] = sb;
      }

      activeSandbox = sb;
      activeSchema = detectSchema(sb);
      isMultiTest = activeSchema.endsWith("_multi");

      if (activeSchema === "unknown") {
        if (statusEl) statusEl.textContent = "Không nhận diện được cấu trúc dữ liệu data.js của trang này.";
        return;
      }

      if (isMultiTest && Array.isArray(sb.ALL_TESTS) && sb.ALL_TESTS.length > 0) {
        currentReviewTestId = sb.ALL_TESTS[0].id;
      } else {
        currentReviewTestId = "default";
      }

      if (statusEl) {
        statusEl.textContent = `✓ Đã tải ${appObj.title} (${appObj.partBadge || ""} • Câu ${appObj.questionRange || ""}). Các vết tô màu được tự động lưu riêng cho từng đề.`;
      }
      renderCurrentSandbox();
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = `Không thể tải trực tiếp tệp đề bài (${err.message}). Bạn vẫn có thể bấm "Mở trang gốc ở tab mới" để mở chế độ sửa bài trên trang con.`;
      }
    }
  }

  function wipeOnLock() {
    closeLightbox();
    activeSandbox = null;
    currentApp = null;
    revealedQuestions.clear();
    showAllAnswers = false;
    reviewPane.innerHTML = "";
    if (statusEl) statusEl.textContent = "";
  }

  window.ToeicHubReview = {
    loadAppForReview,
    wipeOnLock
  };
})();
