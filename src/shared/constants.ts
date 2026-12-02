import type {
  AppSettings,
  BuiltInActionId,
  ProviderId,
  SpeechProviderId,
  SummaryLength,
  ThemePreference,
} from "./types";

export const THEME_OPTIONS: Array<{ id: ThemePreference; label: string }> = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export function isThemePreference(value: unknown): value is ThemePreference {
  return THEME_OPTIONS.some((option) => option.id === value);
}

export const SUMMARY_LENGTH_OPTIONS: Array<{
  id: SummaryLength;
  label: string;
  description: string;
}> = [
  { id: "short", label: "Short", description: "A quick overview" },
  { id: "medium", label: "Medium", description: "Key points and context" },
  { id: "long", label: "Long", description: "A detailed digest" },
];

export function isSummaryLength(value: unknown): value is SummaryLength {
  return SUMMARY_LENGTH_OPTIONS.some((option) => option.id === value);
}

export const PROVIDER_IDS: readonly ProviderId[] = [
  "openai",
  "gemini",
  "claude",
  "grok",
  "openrouter",
  "litellm",
];

/**
 * Low enough to keep translations faithful and the JSON envelope well formed,
 * but not zero: at zero, Refine satisfies "keep the meaning and the language"
 * most cheaply by handing the source back unchanged.
 *
 * Not every provider takes it. Gemini and OpenAI run at their own default, and
 * Anthropic only accepts it on the models listed in the provider adapter, so
 * each adapter decides whether to send this rather than assuming it is valid.
 */
export const GENERATION_TEMPERATURE = 0.3;

export const DEFAULT_MODELS: Record<ProviderId, string> = {
  openai: "gpt-5.6-luna",
  gemini: "gemini-3.5-flash-lite",
  claude: "claude-haiku-4-5",
  grok: "grok-latest",
  openrouter: "openrouter/auto",
  litellm: "",
};

export interface ProviderDefinition {
  id: ProviderId;
  label: string;
  endpoint?: string;
  apiKeyRequired: boolean;
  apiKeyPlaceholder: string;
  configurableBaseUrl: boolean;
}

export const PROVIDER_DEFINITIONS: Record<ProviderId, ProviderDefinition> = {
  openai: {
    id: "openai",
    label: "OpenAI",
    endpoint: "https://api.openai.com/v1",
    apiKeyRequired: true,
    apiKeyPlaceholder: "sk-…",
    configurableBaseUrl: false,
  },
  gemini: {
    id: "gemini",
    label: "Gemini",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    apiKeyRequired: true,
    apiKeyPlaceholder: "AI…",
    configurableBaseUrl: false,
  },
  claude: {
    id: "claude",
    label: "Claude",
    endpoint: "https://api.anthropic.com/v1",
    apiKeyRequired: true,
    apiKeyPlaceholder: "sk-ant-…",
    configurableBaseUrl: false,
  },
  grok: {
    id: "grok",
    label: "Grok",
    endpoint: "https://api.x.ai/v1",
    apiKeyRequired: true,
    apiKeyPlaceholder: "xai-…",
    configurableBaseUrl: false,
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    endpoint: "https://openrouter.ai/api/v1",
    apiKeyRequired: true,
    apiKeyPlaceholder: "sk-or-v1-…",
    configurableBaseUrl: false,
  },
  litellm: {
    id: "litellm",
    label: "LiteLLM",
    apiKeyRequired: false,
    apiKeyPlaceholder: "Optional proxy key",
    configurableBaseUrl: true,
  },
};

export function providerLabel(provider: ProviderId): string {
  return PROVIDER_DEFINITIONS[provider].label;
}

export function isProviderId(value: unknown): value is ProviderId {
  return (
    typeof value === "string" &&
    (PROVIDER_IDS as readonly string[]).includes(value)
  );
}

export const SPEECH_PROVIDER_IDS: readonly SpeechProviderId[] = [
  "webspeech",
  "gemini",
  "openai",
];

export interface SpeechModelOption {
  id: string;
  note?: string;
  /** Voice ids this model accepts, when it takes only part of the engine's set. */
  voices?: readonly string[];
}

export interface SpeechProviderDefinition {
  id: SpeechProviderId;
  label: string;
  description: string;
  /** Text provider whose API key and host permission this engine reuses. */
  credentialProvider?: ProviderId;
  /** Curated models, the default first. Empty when the engine has no model. */
  models: readonly SpeechModelOption[];
}

/** tts-1 and tts-1-hd predate OpenAI's expanded voice set. */
const OPENAI_LEGACY_TTS_VOICES = [
  "alloy",
  "ash",
  "coral",
  "echo",
  "fable",
  "nova",
  "onyx",
  "sage",
  "shimmer",
] as const;

export const SPEECH_PROVIDER_DEFINITIONS: Record<
  SpeechProviderId,
  SpeechProviderDefinition
> = {
  webspeech: {
    id: "webspeech",
    label: "Browser",
    description:
      "Chrome's built-in Web Speech API. Starts instantly, works offline, and needs no API key.",
    models: [],
  },
  gemini: {
    id: "gemini",
    label: "Gemini",
    description:
      "Gemini TTS with 30 voices and broad language coverage. Audio streams as it is generated. Reuses your Gemini API key.",
    credentialProvider: "gemini",
    models: [
      { id: "gemini-3.8-flash-tts", note: "Recommended" },
      { id: "gemini-3.8-flash-lite-tts", note: "Faster, lower cost" },
      { id: "gemini-3.1-flash-tts-preview", note: "Legacy preview" },
    ],
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    description:
      "OpenAI Speech API with up to 13 voices. Audio streams as it is generated. Reuses your OpenAI API key.",
    credentialProvider: "openai",
    models: [
      { id: "gpt-4o-mini-tts", note: "Recommended" },
      {
        id: "tts-1-hd",
        note: "Higher fidelity · 9 voices",
        voices: OPENAI_LEGACY_TTS_VOICES,
      },
      {
        id: "tts-1",
        note: "Lowest latency · 9 voices",
        voices: OPENAI_LEGACY_TTS_VOICES,
      },
    ],
  },
};

export function defaultSpeechModel(provider: SpeechProviderId): string {
  return SPEECH_PROVIDER_DEFINITIONS[provider].models[0]?.id ?? "";
}

/**
 * The curated models, then any speech model that "Discover available models"
 * found for the engine's text provider, so a newly released model is
 * selectable without waiting for an extension update.
 */
export function speechModelOptions(
  provider: SpeechProviderId,
  settings: AppSettings,
): SpeechModelOption[] {
  const { models, credentialProvider } = SPEECH_PROVIDER_DEFINITIONS[provider];
  if (!credentialProvider) return [...models];

  const curated = new Set(models.map((model) => model.id));
  const discovered = settings.providers[credentialProvider].discoveredModels
    .filter((id) => /tts/i.test(id) && !curated.has(id))
    .map((id) => ({ id }));
  return [...models, ...discovered];
}

/** Sampled at random so repeated voice previews stay distinguishable. */
export const SPEECH_TEST_PHRASES = [
  "The quick brown fox jumps over the lazy dog.",
  "A voice is a fingerprint you can hear.",
  "Pack my box with five dozen liquor jugs.",
  "Every translation is a small act of interpretation.",
  "She sells seashells by the seashore.",
  "The early bird catches the worm, but the second mouse gets the cheese.",
  "How much wood would a woodchuck chuck?",
  "Language is the road map of a culture.",
] as const;

export function speechProviderLabel(provider: SpeechProviderId): string {
  return SPEECH_PROVIDER_DEFINITIONS[provider].label;
}

export function isSpeechProviderId(value: unknown): value is SpeechProviderId {
  return (
    typeof value === "string" &&
    (SPEECH_PROVIDER_IDS as readonly string[]).includes(value)
  );
}

export function randomSpeechTestPhrase(): string {
  const index = Math.floor(Math.random() * SPEECH_TEST_PHRASES.length);
  return SPEECH_TEST_PHRASES[index];
}

export const REPOSITORY_URL = "https://github.com/ShinChven/llm-translator";

export const AUTHOR = {
  name: "ShinChven",
  email: "shinchven@gmail.com",
} as const;

export const LICENSE = {
  name: "MIT License",
  url: `${REPOSITORY_URL}/blob/main/LICENSE`,
} as const;

/**
 * The installed version. Release tooling keeps the manifest in step with
 * package.json and the release tag, so this is what the user actually has.
 */
export function extensionVersion(): string {
  return chrome.runtime.getManifest().version;
}

export const STORAGE_KEYS = {
  settings: "appSettings",
  pendingTask: "pendingTask",
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  provider: "openai",
  theme: "system",
  sourceLanguage: "auto",
  targetLanguage: "en",
  defaultTargetLanguage: "en",
  summaryLength: "medium",
  summaryInstruction: "",
  providers: {
    openai: {
      apiKey: "",
      baseUrl: "",
      model: DEFAULT_MODELS.openai,
      discoveredModels: [],
    },
    gemini: {
      apiKey: "",
      baseUrl: "",
      model: DEFAULT_MODELS.gemini,
      discoveredModels: [],
    },
    claude: {
      apiKey: "",
      baseUrl: "",
      model: DEFAULT_MODELS.claude,
      discoveredModels: [],
    },
    grok: {
      apiKey: "",
      baseUrl: "",
      model: DEFAULT_MODELS.grok,
      discoveredModels: [],
    },
    openrouter: {
      apiKey: "",
      baseUrl: "",
      model: DEFAULT_MODELS.openrouter,
      discoveredModels: [],
    },
    litellm: {
      apiKey: "",
      baseUrl: "http://localhost:4000/v1",
      model: DEFAULT_MODELS.litellm,
      discoveredModels: [],
    },
  },
  customActions: [],
  speech: {
    autoPlayResult: false,
    provider: "webspeech",
    providers: {
      webspeech: { voice: "", model: "" },
      gemini: { voice: "Kore", model: defaultSpeechModel("gemini") },
      openai: { voice: "alloy", model: defaultSpeechModel("openai") },
    },
  },
};

export const BUILT_IN_ACTIONS: Array<{
  id: BuiltInActionId;
  icon: string;
  label: string;
}> = [
  { id: "translate", icon: "translate", label: "Translate" },
  { id: "refine", icon: "auto_fix_high", label: "Refine" },
  { id: "summarize", icon: "summarize", label: "Summarize" },
  { id: "what", icon: "help", label: "What" },
  { id: "how", icon: "build", label: "How" },
  { id: "why", icon: "lightbulb", label: "Why" },
];

export const LANGUAGES = [
  ["auto", "Detect language"],
  ["af", "Afrikaans"],
  ["sq", "Albanian"],
  ["ar", "Arabic"],
  ["hy", "Armenian"],
  ["az", "Azerbaijani"],
  ["eu", "Basque"],
  ["be", "Belarusian"],
  ["bn", "Bengali"],
  ["bs", "Bosnian"],
  ["bg", "Bulgarian"],
  ["ca", "Catalan"],
  ["zh-CN", "Chinese (Simplified)"],
  ["zh-TW", "Chinese (Traditional)"],
  ["hr", "Croatian"],
  ["cs", "Czech"],
  ["da", "Danish"],
  ["nl", "Dutch"],
  ["en", "English"],
  ["et", "Estonian"],
  ["fi", "Finnish"],
  ["fr", "French"],
  ["gl", "Galician"],
  ["ka", "Georgian"],
  ["de", "German"],
  ["el", "Greek"],
  ["gu", "Gujarati"],
  ["he", "Hebrew"],
  ["hi", "Hindi"],
  ["hu", "Hungarian"],
  ["is", "Icelandic"],
  ["id", "Indonesian"],
  ["ga", "Irish"],
  ["it", "Italian"],
  ["ja", "Japanese"],
  ["kn", "Kannada"],
  ["kk", "Kazakh"],
  ["ko", "Korean"],
  ["lv", "Latvian"],
  ["lt", "Lithuanian"],
  ["mk", "Macedonian"],
  ["ms", "Malay"],
  ["ml", "Malayalam"],
  ["mr", "Marathi"],
  ["mn", "Mongolian"],
  ["ne", "Nepali"],
  ["no", "Norwegian"],
  ["fa", "Persian"],
  ["pl", "Polish"],
  ["pt", "Portuguese"],
  ["pa", "Punjabi"],
  ["ro", "Romanian"],
  ["ru", "Russian"],
  ["sr", "Serbian"],
  ["sk", "Slovak"],
  ["sl", "Slovenian"],
  ["es", "Spanish"],
  ["sw", "Swahili"],
  ["sv", "Swedish"],
  ["ta", "Tamil"],
  ["te", "Telugu"],
  ["th", "Thai"],
  ["tr", "Turkish"],
  ["uk", "Ukrainian"],
  ["ur", "Urdu"],
  ["uz", "Uzbek"],
  ["vi", "Vietnamese"],
  ["cy", "Welsh"],
] as const;

export function languageName(code: string): string {
  return LANGUAGES.find(([value]) => value === code)?.[1] ?? code;
}
