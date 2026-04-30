// Microsoft Forms scraper + answer applier
(() => {
  if (window.__AIFS_MSFORMS_LOADED) return;
  window.__AIFS_MSFORMS_LOADED = true;

  // MS Forms uses different layouts; common wrapper: div[data-automation-id="questionItem"]
  const QUESTION_SELECTORS = [
    'div[data-automation-id="questionItem"]',
    'div.office-form-question',
    'div[class*="question-item"]'
  ];

  function getQuestionContainers() {
    const set = new Set();
    for (const sel of QUESTION_SELECTORS) {
      document.querySelectorAll(sel).forEach((el) => set.add(el));
    }
    return Array.from(set);
  }

  function getTitle(container) {
    const title = container.querySelector('[data-automation-id="questionTitle"], .text-format-content, .question-title-box');
    if (title) return title.innerText.replace(/\*$/, "").trim();
    return "";
  }

  function getDescription(container) {
    const d = container.querySelector('[data-automation-id="questionSubtitle"], .question-subtitle');
    return d ? d.innerText.trim() : "";
  }

  function getImages(container) {
    return [...new Set(
      Array.from(container.querySelectorAll("img"))
        .filter(img => img.naturalWidth > 60 && img.naturalHeight > 60 && img.src && !img.src.startsWith("data:"))
        .map(img => img.src)
    )];
  }

  function detectType(container) {
    // Liker/Rating scale: multiple rows in a table grid
    if (container.querySelector('[data-automation-id="likerTableTr"]')) return "liker";
    if (container.querySelector('input[type="radio"]')) return "radio";
    if (container.querySelector('input[type="checkbox"]')) return "checkbox";
    if (container.querySelector('select')) return "dropdown";
    if (container.querySelector('textarea')) return "paragraph";
    if (container.querySelector('input[type="date"]')) return "date";
    if (container.querySelector('input[type="time"]')) return "time";
    if (container.querySelector('input[type="number"]')) return "number";
    if (container.querySelector('input[type="text"]')) return "short";
    // Rating star
    if (container.querySelector('[data-automation-id="ratingButton"], .rating-shape-container')) return "rating";
    return "unknown";
  }

  function getRadioOptions(container) {
    const items = Array.from(container.querySelectorAll('input[type="radio"]'));
    return items.map((input) => {
      const labelEl = input.closest("label") || container.querySelector(`label[for="${input.id}"]`);
      const text = labelEl ? labelEl.innerText.trim() : (input.getAttribute("aria-label") || "").trim();
      return { el: input, label: text };
    }).filter(o => o.label);
  }

  function getCheckboxOptions(container) {
    const items = Array.from(container.querySelectorAll('input[type="checkbox"]'));
    return items.map((input) => {
      const labelEl = input.closest("label") || container.querySelector(`label[for="${input.id}"]`);
      const text = labelEl ? labelEl.innerText.trim() : (input.getAttribute("aria-label") || "").trim();
      return { el: input, label: text };
    }).filter(o => o.label);
  }

  function getDropdownOptions(container) {
    const sel = container.querySelector("select");
    if (!sel) return [];
    return Array.from(sel.options)
      .filter(o => o.value !== "")
      .map(o => ({ el: o, label: o.text.trim(), value: o.value, select: sel }));
  }

  function getRatingOptions(container) {
    const buttons = Array.from(container.querySelectorAll('[data-automation-id="ratingButton"], button[role="radio"]'));
    return buttons.map((b, i) => ({ el: b, label: String(i + 1) }));
  }

  function getLikerInfo(container) {
    const columns = Array.from(container.querySelectorAll('[data-automation-id="likerTableTh"]'))
      .map(th => th.innerText.trim()).filter(Boolean);
    const rows = Array.from(container.querySelectorAll('[data-automation-id="likerTableTr"]')).map(tr => {
      const stmtEl = tr.querySelector('[data-automation-id="likerStatementTd"]');
      const radios = Array.from(tr.querySelectorAll('[data-automation-id="likerRadioTd"] input[type="radio"]'));
      return { label: stmtEl ? stmtEl.innerText.trim() : '', radios };
    });
    return { columns, rows };
  }

  function buildQuestion(container) {
    const type = detectType(container);
    const q = {
      type,
      title: getTitle(container),
      description: getDescription(container),
      images: getImages(container),
      options: []
    };
    if (type === "radio") q.options = getRadioOptions(container).map(o => o.label);
    else if (type === "checkbox") q.options = getCheckboxOptions(container).map(o => o.label);
    else if (type === "dropdown") q.options = getDropdownOptions(container).map(o => o.label);
    else if (type === "rating") q.options = getRatingOptions(container).map(o => o.label);
    else if (type === "liker") {
      const li = getLikerInfo(container);
      q.type = "grid"; // map to "grid" so background.js uses grid prompt
      q.options = li.columns;
      q.rows = li.rows.map(r => r.label);
    }
    return q;
  }

  function applyRadio(container, answer) {
    const opts = getRadioOptions(container);
    const idx = AIFS.findBestOptionIndex(answer, opts.map(o => o.label));
    if (idx >= 0) {
      const input = opts[idx].el;
      input.click();
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    return false;
  }

  function applyCheckbox(container, answer) {
    const opts = getCheckboxOptions(container);
    const labels = opts.map(o => o.label);
    let any = false;
    for (const a of AIFS.splitMulti(answer)) {
      const idx = AIFS.findBestOptionIndex(a, labels);
      if (idx >= 0) {
        const input = opts[idx].el;
        if (!input.checked) { input.click(); input.dispatchEvent(new Event("change", { bubbles: true })); }
        any = true;
      }
    }
    return any;
  }

  function applyDropdown(container, answer) {
    const opts = getDropdownOptions(container);
    if (!opts.length) return false;
    const idx = AIFS.findBestOptionIndex(answer, opts.map(o => o.label));
    if (idx < 0) return false;
    const sel = opts[0].select;
    sel.value = opts[idx].value;
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  async function applyText(container, answer) {
    const el = container.querySelector("textarea") ||
                container.querySelector('input[type="text"], input[type="number"]');
    if (!el) return false;
    el.focus();
    AIFS.setNativeValue(el, "");
    for (const ch of String(answer)) {
      AIFS.setNativeValue(el, el.value + ch);
      await AIFS.sleep(40, 120);
    }
    el.blur();
    return true;
  }

  function applyDate(container, answer) {
    const input = container.querySelector('input[type="date"]');
    if (input) { AIFS.setNativeValue(input, answer); return true; }
    return false;
  }

  function applyTime(container, answer) {
    const input = container.querySelector('input[type="time"]');
    if (input) { AIFS.setNativeValue(input, answer); return true; }
    return false;
  }

  function applyRating(container, answer) {
    const opts = getRatingOptions(container);
    const num = parseInt(String(answer).match(/\d+/)?.[0] || "", 10);
    if (!isNaN(num) && num >= 1 && num <= opts.length) {
      AIFS.fireClick(opts[num - 1].el);
      return true;
    }
    return false;
  }

  async function applyLiker(container, answer) {
    const { rows, columns } = getLikerInfo(container);
    if (!rows.length || !columns.length) return false;
    const colIdx = AIFS.findBestOptionIndex(answer, columns);
    if (colIdx < 0) return false;
    let any = false;
    for (let i = 0; i < rows.length; i++) {
      const { radios } = rows[i];
      if (radios[colIdx]) { AIFS.fireClick(radios[colIdx]); any = true; }
      if (i < rows.length - 1) await AIFS.sleep(150, 400);
    }
    return any;
  }

  async function applyAnswer(container, q, answer) {
    switch (q.type) {
      case "radio": return applyRadio(container, answer);
      case "checkbox": return applyCheckbox(container, answer);
      case "dropdown": return applyDropdown(container, answer);
      case "rating": return applyRating(container, answer);
      case "grid": return applyLiker(container, answer);
      case "short":
      case "paragraph":
      case "number": return applyText(container, answer);
      case "date": return applyDate(container, answer);
      case "time": return applyTime(container, answer);
      default: return applyText(container, answer);
    }
  }

  async function solveOne(container, mode, lastImages) {
    const q = buildQuestion(container);
    if (!q.title && !q.images.length) return { skipped: true };
    if (!q.images.length && lastImages?.length) q.contextImages = lastImages;
    const resp = await AIFS.solveQuestion(q);
    if (!resp?.ok) return { ok: false, question: q.title, answer: resp?.error || "Unknown error", error: true };
    const answer = resp.answer;
    if (mode === "autofill") await applyAnswer(container, q, answer);
    return { ok: true, question: q.title, answer, _q: q, _container: container };
  }

  async function solveAll(mode) {
    const settings = await AIFS.getSettings();
    const useMode = mode || settings.mode || "autofill";
    const containers = getQuestionContainers();
    if (!containers.length) { return; }

    const delayMin = settings.delayMin ?? 500;
    const delayMax = settings.delayMax ?? 1500;
    const results = [];
    const pairs = [];
    let filled = 0, errors = 0;
    let lastImages = [];

    for (let i = 0; i < containers.length; i++) {
      try {
        const r = await solveOne(containers[i], useMode, lastImages);
        if (r.skipped) continue;
        lastImages = r._q?.images?.length ? r._q.images : lastImages;
        results.push({ ok: r.ok, question: r.question, answer: r.answer, error: r.error });
        if (r.ok) {
          filled++;
          if (useMode === "suggest") pairs.push({ container: r._container, q: r._q, answer: r.answer });
        } else errors++;
      } catch (e) {
        results.push({ ok: false, question: "", answer: String(e?.message || e), error: true });
        errors++;
      }
      if (i < containers.length - 1 && delayMax > 0) {
        await AIFS.sleep(delayMin, delayMax);
      }
    }

    if (useMode === "suggest") {
      AIFS.showSuggestionsPanel(results, async () => {
        let applied = 0;
        for (const { container, q, answer } of pairs) {
          try { await applyAnswer(container, q, answer); applied++; } catch (e) {}
        }
      });
    } else {
      // done silently
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === "SOLVE_ALL") {
      solveAll(msg.mode).then(() => sendResponse({ ok: true }));
      return true;
    }
    if (msg?.type === "CLOSE_PANEL") {
      AIFS.closePanel();
      sendResponse({ ok: true });
    }
  });

  function init() {
    AIFS.getSettings().then((s) => {
      if (s.enabled === false) return;
      // No badges or FAB injected — everything works via keyboard shortcuts
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
