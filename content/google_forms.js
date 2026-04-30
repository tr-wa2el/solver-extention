// Google Forms scraper + answer applier
(() => {
  if (window.__AIFS_GFORMS_LOADED) return;
  window.__AIFS_GFORMS_LOADED = true;

  const QUESTION_SELECTOR = 'div[role="listitem"]';

  function getQuestionContainers() {
    return Array.from(document.querySelectorAll(QUESTION_SELECTOR));
  }

  function getTitle(container) {
    const heading = container.querySelector('div[role="heading"]');
    if (heading) return heading.innerText.replace(/\*$/, "").trim();
    const span = container.querySelector('.M7eMe, .HoXoMd, [data-question-title]');
    return span ? span.innerText.trim() : "";
  }

  function getDescription(container) {
    const desc = container.querySelector('.gubaDc, .OIC90c, .freebirdFormviewerComponentsQuestionBaseDescription');
    return desc ? desc.innerText.trim() : "";
  }

  function getImages(container) {
    const imgs = Array.from(container.querySelectorAll("img"))
      .filter((img) => img.naturalWidth > 60 && img.naturalHeight > 60 && img.src && !img.src.startsWith("data:"))
      .map((img) => img.src);
    // Deduplicate
    return [...new Set(imgs)];
  }

  function detectType(container) {
    // Multiple-choice grid: multiple radiogroups in one question (one per row)
    const radiogroups = container.querySelectorAll('div[role="radiogroup"]');
    if (radiogroups.length > 1) return "grid";
    // Old table-based grid (kept as fallback)
    if (container.querySelector('table[role="presentation"] [role="radio"]')) return "grid";
    // Single radiogroup = regular radio question
    if (radiogroups.length === 1) return "radio";
    // checkboxes: list of role=checkbox
    if (container.querySelector('div[role="checkbox"], div[role="list"] [role="checkbox"]')) return "checkbox";
    if (container.querySelector('div[role="listbox"]')) return "dropdown";
    if (container.querySelector('textarea')) return "paragraph";
    if (container.querySelector('input[type="date"]')) return "date";
    if (container.querySelector('input[type="time"]')) return "time";
    if (container.querySelector('input[type="text"], input:not([type])')) return "short";
    return "unknown";
  }

  function getRadioOptions(container) {
    const items = Array.from(container.querySelectorAll('div[role="radio"]'));
    return items.map((el) => ({
      el,
      label: (el.getAttribute("data-value") || el.getAttribute("aria-label") || el.innerText || "").trim()
    })).filter(o => o.label && o.label.toLowerCase() !== "other:");
  }

  function getCheckboxOptions(container) {
    const items = Array.from(container.querySelectorAll('div[role="checkbox"]'));
    return items.map((el) => ({
      el,
      label: (el.getAttribute("data-answer-value") || el.getAttribute("aria-label") || el.innerText || "").trim()
    })).filter(o => o.label && o.label.toLowerCase() !== "other:");
  }

  function getGridInfo(container) {
    const radiogroups = Array.from(container.querySelectorAll('div[role="radiogroup"]'));

    if (radiogroups.length > 1) {
      // Modern Google Forms grid: each row = div[role="radiogroup"] with aria-label = row name
      const rows = radiogroups.map(rg => {
        const radios = Array.from(rg.querySelectorAll('[role="radio"]'));
        const label = rg.getAttribute('aria-label') || '';
        return { label, radios };
      });
      // Column labels: use aria-label or data-value of each radio in the first row
      const columns = (rows[0]?.radios || []).map(r =>
        (r.getAttribute('aria-label') || r.getAttribute('data-value') || r.innerText || '').trim()
      ).filter(Boolean);
      return { rows, columns };
    }

    // Fallback: table-based grid
    const table = container.querySelector('table[role="presentation"]');
    if (!table) return { rows: [], columns: [] };

    const allTrs = Array.from(table.querySelectorAll('tr'));
    if (allTrs.length < 2) return { rows: [], columns: [] };

    const headerTr = table.querySelector('thead tr') || allTrs[0];
    const headerCells = Array.from(headerTr.querySelectorAll('th, td'));
    const allHeaderTexts = headerCells.map(c => c.innerText.trim());

    const dataTrs = allTrs.filter(tr => tr !== headerTr && tr.querySelectorAll('[role="radio"]').length > 0);
    const rows = dataTrs.map(tr => {
      const radios = Array.from(tr.querySelectorAll('[role="radio"]'));
      const cells = Array.from(tr.querySelectorAll('td, th'));
      const labelCell = cells.find(c => c.querySelectorAll('[role="radio"]').length === 0);
      return { label: labelCell ? labelCell.innerText.trim() : '', radios };
    });

    const radioCount = rows[0]?.radios.length ?? 0;
    const nonEmptyHeaders = allHeaderTexts.filter(s => s.length > 0);
    const columns = nonEmptyHeaders.length >= radioCount
      ? nonEmptyHeaders.slice(nonEmptyHeaders.length - radioCount)
      : nonEmptyHeaders;

    return { rows, columns };
  }

  function getDropdownOptions(container) {
    // Open the listbox, snapshot options, then close
    const listbox = container.querySelector('div[role="listbox"]');
    if (!listbox) return [];
    // Try to read options without opening (Google sometimes pre-renders)
    let opts = Array.from(container.querySelectorAll('div[role="option"]'));
    if (!opts.length) {
      listbox.click();
      opts = Array.from(document.querySelectorAll('div[role="option"]'));
    }
    const result = opts.map((el) => ({
      el,
      label: (el.getAttribute("data-value") || el.innerText || "").trim()
    })).filter(o => o.label && o.label.toLowerCase() !== "choose");
    return result;
  }

  function buildQuestion(container) {
    const type = detectType(container);
    const q = {
      type,
      title: getTitle(container),
      description: getDescription(container),
      images: getImages(container),
      options: [],
    };
    if (type === "radio") q.options = getRadioOptions(container).map(o => o.label);
    else if (type === "checkbox") q.options = getCheckboxOptions(container).map(o => o.label);
    else if (type === "dropdown") q.options = getDropdownOptions(container).map(o => o.label);
    else if (type === "grid") {
      const gi = getGridInfo(container);
      q.options = gi.columns;
      q.rows = gi.rows.map(r => r.label);
    }
    return q;
  }

  function applyRadio(container, answer) {
    const opts = getRadioOptions(container);
    const labels = opts.map(o => o.label);
    const idx = AIFS.findBestOptionIndex(answer, labels);
    if (idx >= 0) { AIFS.fireClick(opts[idx].el); return true; }
    return false;
  }

  function applyCheckbox(container, answer) {
    const opts = getCheckboxOptions(container);
    const labels = opts.map(o => o.label);
    const answers = AIFS.splitMulti(answer);
    let any = false;
    for (const a of answers) {
      const idx = AIFS.findBestOptionIndex(a, labels);
      if (idx >= 0) {
        const el = opts[idx].el;
        const checked = el.getAttribute("aria-checked") === "true";
        if (!checked) AIFS.fireClick(el);
        any = true;
      }
    }
    return any;
  }

  function applyDropdown(container, answer) {
    const listbox = container.querySelector('div[role="listbox"]');
    if (!listbox) return false;
    listbox.click();
    return new Promise((resolve) => {
      setTimeout(() => {
        const opts = Array.from(document.querySelectorAll('div[role="option"]'));
        const labels = opts.map(o => (o.getAttribute("data-value") || o.innerText || "").trim());
        const idx = AIFS.findBestOptionIndex(answer, labels);
        if (idx >= 0) { AIFS.fireClick(opts[idx]); resolve(true); }
        else { document.body.click(); resolve(false); }
      }, 150);
    });
  }

  async function applyGrid(container, answer) {
    const { rows, columns } = getGridInfo(container);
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

  async function applyText(container, answer) {
    const el = container.querySelector("textarea") ||
                container.querySelector('input[type="text"], input:not([type])');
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

  async function applyAnswer(container, q, answer) {
    switch (q.type) {
      case "radio": return applyRadio(container, answer);
      case "checkbox": return applyCheckbox(container, answer);
      case "dropdown": return await applyDropdown(container, answer);
      case "short":
      case "paragraph": return applyText(container, answer);
      case "date": return applyDate(container, answer);
      case "time": return applyTime(container, answer);
      case "grid": return applyGrid(container, answer);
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

  // Listen for popup / shortcut-triggered solve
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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
