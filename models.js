// Shared model catalogue — included by popup.html and options.html
// eslint-disable-next-line no-unused-vars
const AIFS_MODELS = {
  openai: [
    { value: "gpt-4o-mini",          label: "GPT-4o mini — fast, cheap, vision ✓" },
    { value: "gpt-4o",               label: "GPT-4o — best quality, vision ✓" },
    { value: "gpt-4o-2024-11-20",    label: "GPT-4o (Nov 2024), vision ✓" },
    { value: "gpt-3.5-turbo",        label: "GPT-3.5 Turbo — text only" }
  ],
  openrouter: [
    { value: "openai/gpt-4o-mini",                        label: "GPT-4o mini (OpenRouter)" },
    { value: "openai/gpt-4o",                             label: "GPT-4o (OpenRouter)" },
    { value: "anthropic/claude-3.5-haiku",                label: "Claude 3.5 Haiku" },
    { value: "anthropic/claude-3.5-sonnet",               label: "Claude 3.5 Sonnet" },
    { value: "google/gemini-flash-1.5",                   label: "Gemini Flash 1.5" },
    { value: "google/gemini-2.0-flash-exp:free",          label: "Gemini 2.0 Flash (FREE)" },
    { value: "google/gemini-2.5-pro-preview",             label: "Gemini 2.5 Pro Preview" },
    { value: "meta-llama/llama-3.1-8b-instruct:free",     label: "Llama 3.1 8B (FREE)" },
    { value: "meta-llama/llama-3.3-70b-instruct:free",    label: "Llama 3.3 70B (FREE)" },
    { value: "mistralai/mistral-7b-instruct:free",        label: "Mistral 7B (FREE)" },
    { value: "mistralai/mistral-small-3.1-24b-instruct:free", label: "Mistral Small 3.1 (FREE)" },
    { value: "deepseek/deepseek-r1:free",                 label: "DeepSeek R1 (FREE)" },
    { value: "deepseek/deepseek-chat-v3-0324:free",       label: "DeepSeek Chat V3 (FREE)" }
  ]
};
