// Shared content-script utilities for AI Form Solver
// Exposes window.AIFS  â€” NO permanent page UI. Everything triggered by keyboard shortcuts.

(() => {
  if (window.AIFS) return;

  // â”€â”€ Brief disappearing toast (only visual feedback) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function toast(text, ms = 3000) {
    const el = document.createElement("div");
    el.className = "aifs-toast";
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  // â”€â”€ Inject minimal CSS (toast + panel) once â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function injectStyles() {
    if (document.getElementById("aifs-style")) return;
    const link = document.createElement("link");
    link.id = "aifs-style";
    link.rel = "stylesheet";
    link.href = chrome.runtime.getURL("content/overlay.css");
    document.head.appendChild(link);
  }

  // â”€â”€ Background messaging â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function askBackground(message) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
        } else {
          resolve(resp);
        }
      });
    });
  }

  function getSettings() {
    return askBackground({ type: "GET_SETTINGS" }).then((r) => r?.settings || {});
  }

  function solveQuestion(question) {
    return askBackground({ type: "SOLVE_QUESTION", question });
  }

  // â”€â”€ Fuzzy option matching â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function normalize(s) {
    return (s || "")
      .toString()
      .toLowerCase()
      .replace(/[\s\u00A0]+/g, " ")
      .replace(/[^\p{L}\p{N} ]+/gu, "")
      .trim();
  }

  function findBestOptionIndex(answer, options) {
    if (!answer || !options?.length) return -1;
    const a = normalize(answer);
    for (let i = 0; i < options.length; i++) {
      if (normalize(options[i]) === a) return i;
    }
    let bestIdx = -1, bestScore = 0;
    for (let i = 0; i < options.length; i++) {
      const o = normalize(options[i]);
      if (!o) continue;
      let score = 0;
      if (o.includes(a) || a.includes(o)) score = Math.min(o.length, a.length);
      const aTokens = new Set(a.split(" ").filter(Boolean));
      const oTokens = new Set(o.split(" ").filter(Boolean));
      let common = 0;
      aTokens.forEach((t) => oTokens.has(t) && common++);
      score += common * 2;
      if (score > bestScore) { bestScore = score; bestIdx = i; }
    }
    return bestScore > 0 ? bestIdx : -1;
  }

  function splitMulti(answer) {
    return answer.split(/\s*\|\|\s*|\s*;\s*|\s*\u060C\s*/).map(s => s.trim()).filter(Boolean);
  }

  // â”€â”€ Native input setter (React/Angular compatible) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function setNativeValue(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function fireClick(el) {
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    el.click();
  }

  // â”€â”€ Random delay â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function sleep(minMs, maxMs) {
    const ms = Math.round(Math.random() * (Math.max(0, maxMs - minMs)) + minMs);
    return new Promise((r) => setTimeout(r, ms));
  }

  // â”€â”€ Suggestions panel (suggest mode) â€” dismissed with Escape / Alt+Shift+X
  function showSuggestionsPanel(items, onApplyAll) {
    closePanel();
    const panel = document.createElement("div");
    panel.id = "aifs-panel";
    panel.className = "aifs-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "AI Form Solver suggestions");

    const header = document.createElement("div");
    header.className = "aifs-panel-header";
    header.innerHTML = `<span>&#129302; AI Suggestions (${items.length})</span>`;
    if (typeof onApplyAll === "function") {
      const applyBtn = document.createElement("button");
      applyBtn.className = "aifs-panel-apply";
      applyBtn.type = "button";
      applyBtn.textContent = "\u2714 Apply All";
      applyBtn.addEventListener("click", () => { closePanel(); onApplyAll(); });
      header.appendChild(applyBtn);
    }
    const closeBtn = document.createElement("button");
    closeBtn.className = "aifs-panel-close";
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.textContent = "\u2715";
    closeBtn.addEventListener("click", closePanel);
    header.appendChild(closeBtn);
    panel.appendChild(header);

    const hint = document.createElement("div");
    hint.className = "aifs-panel-hint";
    hint.textContent = "Press Alt+Shift+X or Escape to close";
    panel.appendChild(hint);

    const list = document.createElement("div");
    list.className = "aifs-panel-list";
    items.forEach(({ question, answer, error }) => {
      const row = document.createElement("div");
      row.className = "aifs-panel-row" + (error ? " aifs-panel-row--error" : "");
      const q = document.createElement("div");
      q.className = "aifs-panel-q";
      q.textContent = question || "(no title)";
      const a = document.createElement("div");
      a.className = "aifs-panel-a";
      a.textContent = error ? "\u26A0 " + answer : answer;
      row.appendChild(q);
      row.appendChild(a);
      list.appendChild(row);
    });
    panel.appendChild(list);
    document.body.appendChild(panel);

    document.addEventListener("keydown", onEscapeClose);
  }

  function onEscapeClose(e) {
    if (e.key === "Escape") closePanel();
  }

  function closePanel() {
    const panel = document.getElementById("aifs-panel");
    if (panel) { panel.remove(); document.removeEventListener("keydown", onEscapeClose); }
  }

  injectStyles();

  window.AIFS = {
    toast, getSettings, solveQuestion,
    findBestOptionIndex, splitMulti,
    setNativeValue, fireClick, normalize, sleep,
    showSuggestionsPanel, closePanel
  };

})();