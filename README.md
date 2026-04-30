# 🤖 AI Form Solver — Chrome Extension

Reads questions from **Google Forms** and **Microsoft Forms**, sends them to an OpenAI model
(text + vision), and either suggests answers or auto-fills the form. Supports Arabic & English,
MCQ / checkbox / dropdown / short / paragraph / date / time / rating / image questions.

---

## 🚀 Installation (Chrome / Edge / Brave)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Toggle **Developer mode** (top-right).
3. Click **Load unpacked**.
4. Select this folder: `C:\Users\Wael Mohamed\Desktop\solver extention`
5. The extension icon (purple "AI") appears in the toolbar — pin it.
6. (Optional) Click the icon → **API Key Settings** to confirm the API key. The provided key is
   pre-loaded on first install.

> ⚠️ **Security note:** The OpenAI API key you shared in chat is now public. Please rotate it on
> https://platform.openai.com/api-keys after testing and paste the new one in the options page.

---

## 🧪 Try it on the test forms

### Google Form
https://docs.google.com/forms/d/e/1FAIpQLScD0Y1Nsdc_we-dYE1p756cVhWwLoXYzkiBe_4zh6PX3BTv6A/viewform?usp=publish-editor

### Microsoft Form
https://forms.office.com/r/ZySRLWybsr?origin=lprLink

**Steps:**
1. Open the form.
2. You will see a small **🤖 Solve with AI** badge under each question and a floating
   **🤖 Solve with AI** button bottom-right.
3. Click the floating button to solve all questions, or click each badge individually.
4. Each suggestion shows an **Apply** button to insert the answer.
5. Want it fully automatic? Open the popup → switch **Mode** to "Auto-fill answers" →
   click **⚡ Auto-fill current form**.

---

## ⚙️ How it works

| Component | Purpose |
|-----------|---------|
| `manifest.json` | MV3 manifest, host permissions for Google/MS Forms + OpenAI. |
| `background.js` | Service worker. Stores settings, calls `https://api.openai.com/v1/chat/completions`. Auto-selects vision model when the question contains images. |
| `content/common.js` | Shared utilities: option matching, answer applier, FAB, suggestion overlay. |
| `content/google_forms.js` | Scrapes Google Forms questions (`div[role="listitem"]`), supports radio / checkbox / dropdown / short / paragraph / date / time. |
| `content/ms_forms.js` | Scrapes MS Forms questions (`[data-automation-id="questionItem"]`), supports radio / checkbox / dropdown / short / paragraph / date / time / rating / number. |
| `popup.html/.js/.css` | Quick controls: enable/disable, mode (suggest/autofill), language, model, “Solve current form” button. |
| `options.html/.js` | API key + model + default mode/language. |

### Model selection
- Question has **no images** → `textModel` (default `gpt-4o-mini`).
- Question has **images** → `visionModel` (default `gpt-4o-mini`, multimodal). Up to 4 images
  per request are sent as `image_url` parts.

### Prompting
The system prompt enforces a strict output contract per question type:
- MCQ/checkbox/dropdown → exact option text.
- Short/paragraph → concise answer only.
- Date/time → ISO format.
- No "Answer:" prefix or markdown — so the answer can be matched against options or pasted directly.

### Languages
Auto-detected from the question text. You can force Arabic or English in the popup.

---

## 🔧 Troubleshooting

- **Badge does not appear:** Reload the page after installing. The extension only injects on
  `docs.google.com/forms/*`, `forms.office.com/*`, and `*.office.com/*`.
- **`OpenAI 401`:** API key invalid/expired → update it in the options page.
- **`OpenAI 429`:** Rate-limited or quota exhausted → wait or upgrade plan.
- **MCQ wasn't applied:** The AI returned text that didn't match any option label (rare). Click the
  badge again or pick the option manually.
- **Microsoft Forms login wall:** Some MS Forms require sign-in; the extension still works once the
  questions are visible in the DOM.

---

## 🔐 Privacy
- Settings (including the API key) are stored only via `chrome.storage.sync`.
- Only the question text/options/images you ask to solve are sent to OpenAI.
- No analytics, no tracking.
