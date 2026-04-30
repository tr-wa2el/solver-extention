const $ = (id) => document.getElementById(id);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function send(msg) {
  return new Promise((res) => chrome.runtime.sendMessage(msg, (r) => res(r)));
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
  $("apiSection").style.display = provider === "openai" ? "" : "none";
  $("orSection").style.display  = provider === "openrouter" ? "" : "none";
  populateModelSelect("textModel",  provider, s?.textModel);
  populateModelSelect("visionModel", provider, s?.visionModel);
}

async function load() {
  const r = await send({ type: "GET_SETTINGS" });
  const s = r?.settings || {};
  $("apiKey").value          = s.apiKey || "";
  $("openrouterApiKey").value = s.openrouterApiKey || "";
  $("mode").value            = s.mode || "autofill";
  $("language").value        = s.language || "auto";
  $("delayMin").value        = s.delayMin ?? 500;
  $("delayMax").value        = s.delayMax ?? 1500;
  applyProvider(s.provider || "openai", s);
}

async function save() {
  const provider = $$("#providerSeg .seg-btn").find((b) => b.classList.contains("active"))?.dataset.val || "openai";
  const settings = {
    apiKey:           $("apiKey").value.trim(),
    openrouterApiKey: $("openrouterApiKey").value.trim(),
    provider,
    textModel:  $("textModel").value,
    visionModel: $("visionModel").value,
    mode:        $("mode").value,
    language:    $("language").value,
    delayMin:    Math.max(0, Number($("delayMin").value) || 0),
    delayMax:    Math.max(0, Number($("delayMax").value) || 0)
  };
  const r = await send({ type: "SET_SETTINGS", settings });
  const status = $("status");
  if (r?.ok) { status.textContent = "✓ Saved"; status.className = "ok"; }
  else        { status.textContent = r?.error || "Failed"; status.className = "err"; }
  setTimeout(() => { status.textContent = ""; }, 2500);
}

document.addEventListener("DOMContentLoaded", () => {
  load();
  $$("#providerSeg .seg-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const r = await send({ type: "GET_SETTINGS" });
      applyProvider(btn.dataset.val, r?.settings || {});
    });
  });
  $("save").addEventListener("click", save);
});
