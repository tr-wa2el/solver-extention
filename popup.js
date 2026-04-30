const $ = (id) => document.getElementById(id);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function setStatus(text, isError = false) {
  const el = $("status");
  el.textContent = text;
  el.classList.toggle("error", isError);
  if (text) setTimeout(() => { el.textContent = ""; }, 2500);
}

function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, (r) => resolve(r)));
}

function populateModelSelect(selectId, provider, currentValue) {
  const sel = $(selectId);
  sel.innerHTML = "";
  const models = (typeof AIFS_MODELS !== "undefined" ? AIFS_MODELS[provider] : null) || [];
  models.forEach((m) => {
    const opt = document.createElement("option");
    opt.value = m.value;
    opt.textContent = m.label;
    sel.appendChild(opt);
  });
  if (currentValue && models.some((m) => m.value === currentValue)) sel.value = currentValue;
  else if (models.length) sel.value = models[0].value;
}

function applyProvider(provider, s) {
  $$("#providerSeg .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.val === provider));
  $("orKeySection").style.display = provider === "openrouter" ? "" : "none";
  populateModelSelect("textModel", provider, s?.textModel);
  populateModelSelect("visionModel", provider, s?.visionModel);
}

async function load() {
  const r = await send({ type: "GET_SETTINGS" });
  const s = r?.settings || {};
  $("enabled").checked = s.enabled !== false;
  $("mode").value = s.mode || "autofill";
  $("language").value = s.language || "auto";
  $("openrouterApiKey").value = s.openrouterApiKey || "";
  $("delayMin").value = s.delayMin ?? 500;
  $("delayMax").value = s.delayMax ?? 1500;
  applyProvider(s.provider || "openai", s);
}

async function save(partial) {
  await send({ type: "SET_SETTINGS", settings: partial });
}

document.addEventListener("DOMContentLoaded", () => {
  load();

  $("enabled").addEventListener("change", (e) => save({ enabled: e.target.checked }));
  $("mode").addEventListener("change", (e) => save({ mode: e.target.value }));
  $("language").addEventListener("change", (e) => save({ language: e.target.value }));
  $("textModel").addEventListener("change", (e) => save({ textModel: e.target.value }));
  $("visionModel").addEventListener("change", (e) => save({ visionModel: e.target.value }));
  $("openrouterApiKey").addEventListener("change", (e) => save({ openrouterApiKey: e.target.value.trim() }));
  $("delayMin").addEventListener("change", (e) => save({ delayMin: Math.max(0, Number(e.target.value) || 0) }));
  $("delayMax").addEventListener("change", (e) => save({ delayMax: Math.max(0, Number(e.target.value) || 0) }));

  $$("#providerSeg .seg-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const provider = btn.dataset.val;
      const r = await send({ type: "GET_SETTINGS" });
      applyProvider(provider, r?.settings || {});
      await save({ provider });
    });
  });

  $("solveAll").addEventListener("click", async () => {
    setStatus("Solving...");
    const r = await send({ type: "TRIGGER_SOLVE_ACTIVE_TAB", mode: "suggest" });
    if (r?.ok) setStatus("Done ✓"); else setStatus(r?.error || "Failed", true);
  });
  $("autofillAll").addEventListener("click", async () => {
    setStatus("Auto-filling...");
    const r = await send({ type: "TRIGGER_SOLVE_ACTIVE_TAB", mode: "autofill" });
    if (r?.ok) setStatus("Done ✓"); else setStatus(r?.error || "Failed", true);
  });
  $("openOptions").addEventListener("click", (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });
});
