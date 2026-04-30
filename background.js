// Background service worker - handles OpenAI API calls

const DEFAULT_SETTINGS = {
  apiKey: "",
  openrouterApiKey: "",
  provider: "openai",           // "openai" | "openrouter"
  textModel: "gpt-4o-mini",
  visionModel: "gpt-4o-mini",
  enabled: true,
  mode: "autofill",             // "suggest" | "autofill"
  language: "auto",             // "auto" | "ar" | "en"
  delayMin: 500,
  delayMax: 1500
};

chrome.runtime.onInstalled.addListener(async () => {
  const cur = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const merged = { ...DEFAULT_SETTINGS, ...cur };
  await chrome.storage.sync.set(merged);
});

async function getSettings() {
  const cur = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...cur };
}

function buildSystemPrompt(language) {
  const lang =
    language === "ar"
      ? "Always answer in Arabic."
      : language === "en"
      ? "Always answer in English."
      : "Detect the question language automatically and answer in the same language.";
  return [
    "You are an expert exam-solving assistant for online forms (Google Forms / Microsoft Forms).",
    "You will receive ONE question at a time with its type and (optionally) choices or images.",
    "Rules:",
    "- For multiple-choice / checkbox / dropdown / linear-scale questions: pick the BEST option(s) from the provided list. Return ONLY the exact option text(s) (no extra words).",
    "- For grid questions: return ONE column option (from the Options list) that best applies to ALL rows. Return ONLY the exact column text.",
    "- For checkbox questions you may return multiple answers separated by ' || '.",
    "- For short-answer questions: return a concise correct answer (max ~12 words).",
    "- For paragraph/essay questions: return a focused, well-structured answer (max ~120 words).",
    "- For date/time questions: return ISO format (YYYY-MM-DD or HH:MM).",
    "- For numeric questions: return only the number.",
    "- Never include explanations, markdown, quotes, or prefixes like 'Answer:'. Output ONLY the answer string.",
    lang
  ].join("\n");
}

function buildUserPayload(q) {
  const lines = [];
  lines.push(`Question type: ${q.type}`);
  if (q.title) lines.push(`Question: ${q.title}`);
  if (q.description) lines.push(`Description: ${q.description}`);
  if (Array.isArray(q.options) && q.options.length) {
    lines.push("Options:");
    q.options.forEach((o, i) => lines.push(`  ${i + 1}. ${o}`));
  }
  if (Array.isArray(q.rows) && q.rows.length) {
    lines.push("Rows (apply the chosen option to EVERY row):");
    q.rows.forEach((r, i) => lines.push(`  ${i + 1}. ${r}`));
  }
  if (q.scale) {
    lines.push(`Scale: from ${q.scale.min} (${q.scale.minLabel || ""}) to ${q.scale.max} (${q.scale.maxLabel || ""})`);
  }
  return lines.join("\n");
}

async function callAI({ apiKey, openrouterApiKey, provider, model, messages }) {
  const isOR = provider === "openrouter";
  const endpoint = isOR
    ? "https://openrouter.ai/api/v1/chat/completions"
    : "https://api.openai.com/v1/chat/completions";
  const key = isOR ? openrouterApiKey : apiKey;

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${key}`
  };
  if (isOR) {
    headers["HTTP-Referer"] = "https://ai-form-solver.ext";
    headers["X-Title"] = "AI Form Solver";
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ model, messages, temperature: 0.2, max_tokens: 600 })
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`${isOR ? "OpenRouter" : "OpenAI"} ${res.status}: ${t.slice(0, 300)}`);
  }
  const data = await res.json();
  return (data.choices?.[0]?.message?.content || "").trim();
}

async function solveQuestion(q) {
  const s = await getSettings();
  const hasImages = Array.isArray(q.images) && q.images.length > 0;
  const hasContextImages = Array.isArray(q.contextImages) && q.contextImages.length > 0;
  const model = (hasImages || hasContextImages) ? s.visionModel : s.textModel;
  const system = buildSystemPrompt(s.language);
  const userText = buildUserPayload(q);

  let userContent;
  if (hasImages || hasContextImages) {
    userContent = [{ type: "text", text: userText }];
    for (const url of (q.images || []).slice(0, 4)) {
      userContent.push({ type: "image_url", image_url: { url } });
    }
    if (hasContextImages) {
      userContent.push({ type: "text", text: "(Image(s) from the previous question, provided for context:)" });
      for (const url of q.contextImages.slice(0, 2)) {
        userContent.push({ type: "image_url", image_url: { url } });
      }
    }
  } else {
    userContent = userText;
  }

  const answer = await callAI({
    apiKey: s.apiKey,
    openrouterApiKey: s.openrouterApiKey,
    provider: s.provider || "openai",
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: userContent }
    ]
  });
  return answer;
}

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  if (command === "autofill-form") {
    chrome.tabs.sendMessage(tab.id, { type: "SOLVE_ALL", mode: "autofill" });
  } else if (command === "suggest-form") {
    chrome.tabs.sendMessage(tab.id, { type: "SOLVE_ALL", mode: "suggest" });
  } else if (command === "close-panel") {
    chrome.tabs.sendMessage(tab.id, { type: "CLOSE_PANEL" });
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg?.type === "SOLVE_QUESTION") {
        const answer = await solveQuestion(msg.question);
        sendResponse({ ok: true, answer });
      } else if (msg?.type === "GET_SETTINGS") {
        sendResponse({ ok: true, settings: await getSettings() });
      } else if (msg?.type === "SET_SETTINGS") {
        await chrome.storage.sync.set(msg.settings || {});
        sendResponse({ ok: true });
      } else if (msg?.type === "TRIGGER_SOLVE_ACTIVE_TAB") {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          await chrome.tabs.sendMessage(tab.id, { type: "SOLVE_ALL", mode: msg.mode });
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: "No active tab" });
        }
      } else {
        sendResponse({ ok: false, error: "Unknown message" });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e?.message || e) });
    }
  })();
  return true; // async
});
