import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AppBar,
  Avatar,
  Button,
  ButtonGroup,
  Card,
  ChipSet,
  Dialog,
  FilterChip,
  Icon,
  IconButton,
  LinearProgress,
  List,
  ListItem,
  LoadingIndicator,
  Select,
  Switch,
  Text,
  TextField,
  useSnackbar,
  type MaterialShapeName,
  type SelectOption,
} from "../m3";
import {
  AUTHOR,
  BUILT_IN_ACTIONS,
  DEFAULT_MODELS,
  DEFAULT_SETTINGS,
  LANGUAGES,
  LICENSE,
  PROVIDER_DEFINITIONS,
  PROVIDER_IDS,
  REPOSITORY_URL,
  SPEECH_PROVIDER_DEFINITIONS,
  SPEECH_PROVIDER_IDS,
  STORAGE_KEYS,
  SUMMARY_LENGTH_OPTIONS,
  THEME_OPTIONS,
  extensionVersion,
  isSummaryLength,
  isThemePreference,
  languageName,
  providerLabel,
  randomSpeechTestPhrase,
  speechModelOptions,
  speechProviderLabel,
} from "../shared/constants";
import { isSpeechProviderReady } from "../providers/speech";
import {
  VOICE_GENDER_LABELS,
  browserVoiceGender,
  cloudVoiceOptions,
  groupVoicesByGender,
} from "../shared/voices";
import {
  detectLanguage,
  fallbackTargetLanguage,
} from "../shared/language-detection";
import { loadPendingTask, loadSettings, saveSettings } from "../shared/storage";
import { providerOriginPattern } from "../shared/provider-url";
import { isSingleWord } from "../shared/text-mode";
import type {
  ActionId,
  ActionOutputFormat,
  AppSettings,
  CustomAction,
  GenerationPortEvent,
  GenerationPortMessage,
  GenerationRequest,
  PendingTask,
  PageContentResponse,
  ProcessTaskMessage,
  ProviderId,
  RuntimeRequest,
  ModelListResponse,
  SpeechProviderSettings,
  ThemePreference,
} from "../shared/types";
import { Markdown } from "./Markdown";
import { ShareMenu } from "./ShareMenu";
import { ShortcutHint } from "./ShortcutHint";
import { SpeakButton } from "./SpeakButton";
import { applyTheme } from "./theme";
import { useBrowserVoices, useSpeaker, type Speaker } from "./use-speech";
import { WordResult } from "./WordResult";

type View = "process" | "settings";

const PAGE_ACCESS_ORIGINS = ["http://*/*", "https://*/*"];

const ActionEmojiPicker = lazy(() =>
  import("./ActionEmojiPicker").then((module) => ({
    default: module.ActionEmojiPicker,
  })),
);

function makeId(): string {
  return crypto.randomUUID();
}

type EditableCustomAction = Omit<CustomAction, "id">;

function emptyCustomAction(): EditableCustomAction {
  return {
    name: "",
    icon: "✨",
    rolePrompt: "",
    commandPrompt: "",
    outputFormat: "text",
  };
}

export function App() {
  const [view, setView] = useState<View>("process");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [source, setSource] = useState("");
  const [result, setResult] = useState("");
  const [swapText, setSwapText] = useState("");
  const [actionId, setActionId] = useState<ActionId>("translate");
  const [revision, setRevision] = useState("");
  const [busy, setBusy] = useState(false);
  const [readingPage, setReadingPage] = useState(false);
  const [error, setError] = useState("");
  const [pageAccessRequired, setPageAccessRequired] = useState(false);
  const [copied, setCopied] = useState(false);
  const [autoRunTaskId, setAutoRunTaskId] = useState<string>();
  const [pendingTaskInitializationId, setPendingTaskInitializationId] =
    useState<string>();
  const generationPort = useRef<chrome.runtime.Port | undefined>(undefined);
  const activeRequestId = useRef<string | undefined>(undefined);
  const handledTaskIds = useRef(new Set<string>());
  const speaker = useSpeaker(settings);
  const playSpeech = speaker.play;
  const snackbar = useSnackbar();
  // State rather than a ref, so the app bar follows the scroller of each view.
  const [scrollElement, setScrollElement] = useState<HTMLElement | null>(null);

  const theme = settings?.theme;
  useEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const acceptTask = (task: PendingTask) => {
      if (handledTaskIds.current.has(task.id)) return;
      handledTaskIds.current.add(task.id);
      activeRequestId.current = undefined;
      generationPort.current?.disconnect();
      generationPort.current = undefined;
      setBusy(false);
      setSource(task.source);
      setActionId(task.actionId ?? "translate");
      setResult("");
      setSwapText("");
      setRevision("");
      setError("");
      setView("process");
      setPendingTaskInitializationId(task.id);
      setAutoRunTaskId(task.autoRun ? task.id : undefined);
      void chrome.storage.session.remove(STORAGE_KEYS.pendingTask);
    };

    void Promise.all([loadSettings(), loadPendingTask()]).then(
      ([storedSettings, pendingTask]) => {
        setSettings(storedSettings);
        if (pendingTask) acceptTask(pendingTask);
      },
    );

    const onStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "session") return;
      const task = changes[STORAGE_KEYS.pendingTask]?.newValue as
        | PendingTask
        | undefined;
      if (task) acceptTask(task);
    };

    const onRuntimeMessage = (message: ProcessTaskMessage) => {
      if (message.type === "process-task") acceptTask(message.task);
    };

    chrome.storage.onChanged.addListener(onStorageChanged);
    chrome.runtime.onMessage.addListener(onRuntimeMessage);
    return () => {
      chrome.storage.onChanged.removeListener(onStorageChanged);
      chrome.runtime.onMessage.removeListener(onRuntimeMessage);
    };
  }, []);

  useEffect(
    () => () => {
      generationPort.current?.disconnect();
    },
    [],
  );

  useEffect(() => {
    if (!pendingTaskInitializationId || !settings) return;

    if (
      settings.sourceLanguage !== "auto" ||
      settings.targetLanguage !== settings.defaultTargetLanguage
    ) {
      const nextSettings = {
        ...settings,
        sourceLanguage: "auto",
        targetLanguage: settings.defaultTargetLanguage,
      };
      setSettings(nextSettings);
      void saveSettings(nextSettings);
    }
    setPendingTaskInitializationId(undefined);
  }, [pendingTaskInitializationId, settings]);

  const selectedCustomAction = settings?.customActions.find(
    (action) => `custom:${action.id}` === actionId,
  );
  const activeProvider =
    selectedCustomAction?.provider ?? settings?.provider ?? "openai";
  const activeModel =
    selectedCustomAction?.model ??
    settings?.providers[activeProvider].model ??
    DEFAULT_MODELS[activeProvider];
  const activeProviderDefinition = PROVIDER_DEFINITIONS[activeProvider];
  const activeProviderSettings = settings?.providers[activeProvider];
  const activeProviderConfigured = Boolean(
    activeProviderSettings &&
      (!activeProviderDefinition.apiKeyRequired ||
        activeProviderSettings.apiKey.trim()) &&
      (!activeProviderDefinition.configurableBaseUrl ||
        activeProviderSettings.baseUrl.trim()) &&
      activeModel.trim(),
  );

  const detectedSourceLanguage = useMemo(() => {
    if (settings?.sourceLanguage !== "auto" || !source.trim()) return undefined;
    return detectLanguage(source);
  }, [settings?.sourceLanguage, source]);

  const effectiveSourceLanguage =
    settings?.sourceLanguage === "auto"
      ? detectedSourceLanguage
      : settings?.sourceLanguage;

  // Refine rewrites in place, so its target language is always the source one.
  const effectiveTargetLanguage =
    actionId === "refine"
      ? effectiveSourceLanguage
      : actionId === "translate" &&
          effectiveSourceLanguage &&
          settings?.targetLanguage === effectiveSourceLanguage
        ? fallbackTargetLanguage(effectiveSourceLanguage)
        : settings?.targetLanguage;

  const wordMode = Boolean(
    actionId === "translate" &&
      effectiveSourceLanguage &&
      isSingleWord(source, effectiveSourceLanguage),
  );

  useEffect(() => {
    if (
      !settings ||
      actionId !== "translate" ||
      !effectiveSourceLanguage ||
      !effectiveTargetLanguage ||
      settings.targetLanguage === effectiveTargetLanguage
    ) {
      return;
    }

    const nextSettings = {
      ...settings,
      targetLanguage: effectiveTargetLanguage,
    };
    setSettings(nextSettings);
    void saveSettings(nextSettings);
  }, [
    actionId,
    effectiveSourceLanguage,
    effectiveTargetLanguage,
    settings,
  ]);

  const canGenerate = Boolean(
    settings &&
      source.trim() &&
      effectiveSourceLanguage &&
      effectiveTargetLanguage &&
      activeProviderConfigured,
  );

  const runGeneration = useCallback(
    (revisionInstruction?: string) => {
      if (!settings || !source.trim()) return;

      generationPort.current?.disconnect();
      const port = chrome.runtime.connect({ name: "generation" });
      generationPort.current = port;
      const requestId = makeId();
      activeRequestId.current = requestId;
      setBusy(true);
      setError("");
      if (!revisionInstruction) {
        setResult("");
        setSwapText("");
      }

      const request: GenerationRequest = {
        requestId,
        provider: activeProvider,
        model: activeModel.trim(),
        actionId,
        customRolePrompt: selectedCustomAction?.rolePrompt,
        customCommandPrompt: selectedCustomAction?.commandPrompt,
        customOutputFormat: selectedCustomAction?.outputFormat,
        sourceLanguage: effectiveSourceLanguage ?? settings.sourceLanguage,
        sourceLanguageAutoDetected: settings.sourceLanguage === "auto",
        targetLanguage: effectiveTargetLanguage ?? settings.targetLanguage,
        summaryLength:
          actionId === "summarize" ? settings.summaryLength : undefined,
        summaryInstruction:
          actionId === "summarize"
            ? settings.summaryInstruction.trim()
            : undefined,
        source: source.trim(),
        currentResult: revisionInstruction ? result : undefined,
        revisionInstruction,
      };

      port.onMessage.addListener((event: GenerationPortEvent) => {
        if (event.requestId !== activeRequestId.current) return;
        if (event.type === "delta" || event.type === "complete") {
          setResult(event.result);
        }
        if (event.type === "complete") {
          setSwapText(event.swapText);
          setBusy(false);
          setRevision("");
          if (settings.speech.autoPlayResult) {
            playSpeech(
              "result",
              event.result,
              actionId === "refine"
                ? effectiveSourceLanguage
                : effectiveTargetLanguage,
            );
          }
          port.disconnect();
        }
        if (event.type === "error") {
          setBusy(false);
          setError(event.message);
          port.disconnect();
        }
      });

      const message: GenerationPortMessage = { type: "generate", request };
      port.postMessage(message);
    },
    [
      actionId,
      activeModel,
      activeProvider,
      effectiveSourceLanguage,
      effectiveTargetLanguage,
      activeProviderDefinition,
      activeProviderSettings,
      result,
      selectedCustomAction,
      settings,
      playSpeech,
      source,
    ],
  );

  useEffect(() => {
    if (
      !autoRunTaskId ||
      pendingTaskInitializationId ||
      view !== "process" ||
      !canGenerate
    ) {
      return;
    }

    setAutoRunTaskId(undefined);
    runGeneration();
  }, [
    autoRunTaskId,
    canGenerate,
    pendingTaskInitializationId,
    runGeneration,
    view,
  ]);

  const stopGeneration = () => {
    const requestId = activeRequestId.current;
    if (requestId && generationPort.current) {
      const message: GenerationPortMessage = { type: "cancel", requestId };
      generationPort.current.postMessage(message);
      generationPort.current.disconnect();
    }
    setBusy(false);
  };

  const updateSettings = (next: AppSettings) => {
    setSettings(next);
    void saveSettings(next);
  };

  const updateProcessSettings = (next: AppSettings) => {
    updateSettings(next);
    if (source.trim()) {
      setAutoRunTaskId(makeId());
    }
  };

  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(result);
    } catch {
      snackbar.show("Could not copy the result.");
      return;
    }
    setCopied(true);
    snackbar.show("Result copied to the clipboard.");
    window.setTimeout(() => setCopied(false), 1600);
  };

  const executeAction = (nextActionId: ActionId) => {
    setActionId(nextActionId);
    if (source.trim()) {
      setAutoRunTaskId(makeId());
    }
  };

  const readAndSummarizeCurrentPage = async () => {
    const request: RuntimeRequest = { type: "read-page-content" };
    const response = (await chrome.runtime.sendMessage(
      request,
    )) as PageContentResponse | undefined;
    if (!response) {
      throw new Error(
        "No response from the background service worker. Reload the extension in chrome://extensions.",
      );
    }
    if (!response.ok) {
      setPageAccessRequired(response.code === "page-access-required");
      throw new Error(response.error);
    }

    setPageAccessRequired(false);
    setSource(response.content);
    setActionId("summarize");
    setResult("");
    setSwapText("");
    setRevision("");
    setAutoRunTaskId(makeId());
    setView("process");
  };

  const summarizeCurrentPage = () => {
    setReadingPage(true);
    setPageAccessRequired(false);
    setError("");
    void readAndSummarizeCurrentPage()
      .catch((error) =>
        setError(
          error instanceof Error ? error.message : "Could not read this page.",
        ),
      )
      .finally(() => setReadingPage(false));
  };

  const grantPageAccessAndRetry = () => {
    let authorization: Promise<boolean>;
    try {
      // Start the permission request synchronously inside this click gesture.
      authorization = chrome.permissions.request({
        origins: PAGE_ACCESS_ORIGINS,
      });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not request page access.",
      );
      return;
    }

    setReadingPage(true);
    setError("");
    void authorization
      .then((granted) => {
        if (!granted) {
          throw new Error(
            "Page access was not granted. Reopen the extension on this page to use temporary access.",
          );
        }
        return readAndSummarizeCurrentPage();
      })
      .catch((error) =>
        setError(
          error instanceof Error ? error.message : "Could not read this page.",
        ),
      )
      .finally(() => setReadingPage(false));
  };

  if (!settings) {
    return (
      <div className="loading-screen">
        <LoadingIndicator aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <AppBar
        className="app-bar"
        scrollTarget={scrollElement}
        navigation={
          view === "settings" ? (
            <IconButton
              icon="arrow_back"
              label="Back to translator"
              tooltip
              onClick={() => setView("process")}
            />
          ) : (
            <Avatar
              aria-hidden="true"
              className="brand-mark"
              icon="translate"
              shape="cookie-9"
            />
          )
        }
        title={
          view === "settings" ? (
            "Settings"
          ) : (
            <a
              className="repository-link"
              href={REPOSITORY_URL}
              rel="noreferrer"
              target="_blank"
              title="Open the project on GitHub"
            >
              LLM Translator
            </a>
          )
        }
        actions={
          view === "process" && (
            <>
              <IconButton
                icon={
                  readingPage ? (
                    <LoadingIndicator aria-hidden size={24} />
                  ) : (
                    "article"
                  )
                }
                label={
                  readingPage
                    ? "Reading current page"
                    : `Summarize current page · ${settings.summaryLength} · ${languageName(settings.targetLanguage)}`
                }
                tooltip
                disabled={busy || readingPage || !activeProviderConfigured}
                onClick={summarizeCurrentPage}
              />
              <IconButton
                icon="settings"
                label="Open settings"
                tooltip
                onClick={() => setView("settings")}
              />
            </>
          )
        }
      />

      {view === "process" ? (
        <ProcessView
          actionId={actionId}
          activeModel={activeModel}
          activeProvider={activeProvider}
          busy={busy}
          canGenerate={canGenerate}
          copied={copied}
          error={error}
          pageAccessRequired={pageAccessRequired}
          onActionChange={executeAction}
          onCopy={copyResult}
          onDismissError={() => {
            setError("");
            setPageAccessRequired(false);
          }}
          onGrantPageAccess={grantPageAccessAndRetry}
          onGenerate={() => runGeneration()}
          onOpenSettings={() => setView("settings")}
          onRevisionChange={setRevision}
          onRevise={() => {
            const instruction = revision.trim();
            if (instruction && result) runGeneration(instruction);
          }}
          onSettingsChange={updateProcessSettings}
          onSourceChange={(value) => {
            setSource(value);
            setResult("");
            setSwapText("");
          }}
          onStop={stopGeneration}
          result={result}
          swapText={swapText}
          revision={revision}
          detectedSourceLanguage={detectedSourceLanguage}
          wordMode={wordMode}
          settings={settings}
          modelLocked={Boolean(selectedCustomAction?.model)}
          providerLocked={Boolean(selectedCustomAction?.provider)}
          scrollRef={setScrollElement}
          source={source}
          speaker={speaker}
        />
      ) : (
        <SettingsView
          settings={settings}
          speaker={speaker}
          scrollRef={setScrollElement}
          onSettingsChange={setSettings}
          onSave={async () => {
            await saveSettings(settings);
            setView("process");
          }}
        />
      )}
    </div>
  );
}

/** Fires `action` on Enter, but not on Shift/Alt+Enter or while an IME composes. */
function onEnter(action: () => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.altKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      action();
    }
  };
}

function optionsOf(values: readonly string[]): SelectOption[] {
  return values.map((value) => ({ value, label: value }));
}

const PROVIDER_OPTIONS: SelectOption<ProviderId>[] = PROVIDER_IDS.map(
  (providerId) => ({ value: providerId, label: providerLabel(providerId) }),
);

const TARGET_LANGUAGE_OPTIONS: SelectOption[] = LANGUAGES.filter(
  ([value]) => value !== "auto",
).map(([value, label]) => ({ value, label }));

interface ProcessViewProps {
  actionId: ActionId;
  activeModel: string;
  activeProvider: ProviderId;
  busy: boolean;
  canGenerate: boolean;
  copied: boolean;
  error: string;
  pageAccessRequired: boolean;
  result: string;
  swapText: string;
  revision: string;
  detectedSourceLanguage?: string;
  wordMode: boolean;
  modelLocked: boolean;
  providerLocked: boolean;
  settings: AppSettings;
  scrollRef: (element: HTMLElement | null) => void;
  source: string;
  speaker: Speaker;
  onActionChange: (action: ActionId) => void;
  onCopy: () => void;
  onDismissError: () => void;
  onGenerate: () => void;
  onGrantPageAccess: () => void;
  onOpenSettings: () => void;
  onRevisionChange: (value: string) => void;
  onRevise: () => void;
  onSettingsChange: (settings: AppSettings) => void;
  onSourceChange: (value: string) => void;
  onStop: () => void;
}

function ProcessView({
  actionId,
  activeModel,
  activeProvider,
  busy,
  canGenerate,
  copied,
  error,
  pageAccessRequired,
  result,
  swapText,
  revision,
  detectedSourceLanguage,
  wordMode,
  modelLocked,
  providerLocked,
  settings,
  scrollRef,
  source,
  speaker,
  onActionChange,
  onCopy,
  onDismissError,
  onGenerate,
  onGrantPageAccess,
  onOpenSettings,
  onRevisionChange,
  onRevise,
  onSettingsChange,
  onSourceChange,
  onStop,
}: ProcessViewProps) {
  const provider = settings.providers[activeProvider];
  const providerDefinition = PROVIDER_DEFINITIONS[activeProvider];
  const configured = Boolean(
    (!providerDefinition.apiKeyRequired || provider.apiKey.trim()) &&
      (!providerDefinition.configurableBaseUrl || provider.baseUrl.trim()) &&
      activeModel.trim(),
  );
  const modelOptions = Array.from(
    new Set(
      [activeModel, ...provider.discoveredModels].filter(
        (model): model is string => Boolean(model.trim()),
      ),
    ),
  );
  const resolvedSourceLanguage =
    settings.sourceLanguage === "auto"
      ? detectedSourceLanguage
      : settings.sourceLanguage;
  const displayedTargetLanguage =
    actionId === "refine"
      ? resolvedSourceLanguage ?? settings.targetLanguage
      : settings.targetLanguage;
  const sourceLanguageOptions: SelectOption[] = LANGUAGES.map(
    ([value, label]) => ({
      value,
      label:
        value === "auto" && detectedSourceLanguage
          ? `Auto · ${languageName(detectedSourceLanguage)}`
          : label,
    }),
  );

  const swapLanguages = () => {
    const reversedSource = (wordMode ? swapText : result).trim();
    if (!resolvedSourceLanguage || !reversedSource || busy) return;

    onSourceChange(reversedSource);
    onSettingsChange({
      ...settings,
      sourceLanguage: settings.targetLanguage,
      targetLanguage: resolvedSourceLanguage,
    });
  };

  const actionChip = (id: ActionId, icon: string, label: string) => (
    <FilterChip
      key={id}
      label={
        <>
          {icon && (
            <span className="action-emoji" aria-hidden="true">
              {icon}
            </span>
          )}
          {label}
        </>
      }
      selected={actionId === id}
      onClick={() => onActionChange(id)}
    />
  );

  return (
    <>
      <main className="process-content" ref={scrollRef}>
        {!configured && (
          <Card
            variant="filled"
            className="setup-card"
            role="region"
            aria-label="Provider setup required"
          >
            <Avatar icon="auto_awesome" shape="sunny" size={44} />
            <div className="setup-card__text">
              <Text as="strong" variant="title-small" emphasized>
                Connect a model provider
              </Text>
              <Text variant="body-medium">
                {providerDefinition.configurableBaseUrl
                  ? "Add a LiteLLM endpoint and discover a model."
                  : "Add an API key to start with the default model."}
              </Text>
            </div>
            <Button variant="filled" onClick={onOpenSettings}>
              Set up
            </Button>
          </Card>
        )}

        <section className="action-section" aria-labelledby="action-heading">
          <div className="section-heading">
            <Text as="h2" id="action-heading" variant="title-small" emphasized>
              Action
            </Text>
            <Text as="span" variant="label-medium" color="on-surface-variant">
              {providerLabel(activeProvider)}
              {(providerLocked || modelLocked) && " · Action override"}
            </Text>
          </div>
          <ChipSet scroll className="action-chips" aria-label="Action">
            {BUILT_IN_ACTIONS.map((action) =>
              actionChip(action.id, action.icon, action.label),
            )}
            {settings.customActions.map((action) =>
              actionChip(`custom:${action.id}`, action.icon, action.name),
            )}
          </ChipSet>
        </section>

        <section className="language-controls" aria-label="Languages">
          <Select
            variant="outlined"
            label="From"
            options={sourceLanguageOptions}
            value={settings.sourceLanguage}
            onChange={(sourceLanguage) =>
              onSettingsChange({ ...settings, sourceLanguage })
            }
          />
          <IconButton
            variant="tonal"
            icon="swap_horiz"
            label="Translate the result back to the source language"
            tooltip
            disabled={
              busy ||
              actionId !== "translate" ||
              !(wordMode ? swapText.trim() : result.trim()) ||
              (settings.sourceLanguage === "auto" && !detectedSourceLanguage)
            }
            onClick={swapLanguages}
          />
          <Select
            variant="outlined"
            label="To"
            disabled={actionId === "refine"}
            options={TARGET_LANGUAGE_OPTIONS}
            value={displayedTargetLanguage}
            onChange={(targetLanguage) =>
              onSettingsChange({ ...settings, targetLanguage })
            }
          />
        </section>

        <section className="source-section" aria-label="Source">
          <TextField
            variant="outlined"
            className="source-field"
            label="Source"
            multiline
            rows={4}
            maxRows={14}
            fullWidth
            placeholder="Select text and use the context menu, or type here."
            supportingText={`${source.length.toLocaleString()} characters`}
            trailingIcon={
              <SpeakButton
                id="source"
                label="the source text"
                language={resolvedSourceLanguage}
                speaker={speaker}
                text={source}
              />
            }
            value={source}
            onValueChange={onSourceChange}
            onKeyDown={onEnter(() => {
              if (canGenerate && !busy) onGenerate();
            })}
          />
          <div className="run-controls">
            <Select<ProviderId>
              variant="outlined"
              className="provider-select"
              label="Provider"
              disabled={providerLocked}
              options={PROVIDER_OPTIONS}
              value={activeProvider}
              onChange={(nextProvider) =>
                onSettingsChange({ ...settings, provider: nextProvider })
              }
            />
            <Select
              variant="outlined"
              className="model-select"
              label="Model"
              disabled={modelLocked}
              placeholder={
                modelOptions.length > 0
                  ? "Select a model"
                  : "Configure models in Settings"
              }
              options={optionsOf(modelOptions)}
              value={activeModel || null}
              onChange={(model) =>
                onSettingsChange({
                  ...settings,
                  providers: {
                    ...settings.providers,
                    [activeProvider]: { ...provider, model },
                  },
                })
              }
            />
            {busy ? (
              <Button
                className="run-button stop"
                variant="tonal"
                size="md"
                icon="stop"
                onClick={onStop}
              >
                Stop
              </Button>
            ) : (
              <Button
                className="run-button"
                variant="filled"
                size="md"
                emphasized
                icon="translate"
                disabled={!canGenerate}
                onClick={onGenerate}
              >
                Run
              </Button>
            )}
          </div>
        </section>

        <Card
          variant="filled"
          className={`result-card${result ? " has-result" : ""}${busy ? " generating" : ""}`}
          role="region"
          aria-labelledby="result-heading"
        >
          {busy && (
            <LinearProgress
              className="result-progress"
              shape="wavy"
              aria-label="Generating result"
            />
          )}
          <div className="result-heading">
            <Text as="h2" id="result-heading" variant="title-small" emphasized>
              Result
            </Text>
            {wordMode && <span className="mode-badge">Word mode</span>}
            {result && (
              <div className="result-actions">
                <SpeakButton
                  id="result"
                  label="the result"
                  language={displayedTargetLanguage}
                  speaker={speaker}
                  text={result}
                />
                <ShareMenu result={result} />
                <IconButton
                  icon={copied ? "check" : "content_copy"}
                  label="Copy result"
                  tooltip
                  onClick={onCopy}
                />
              </div>
            )}
          </div>
          <div className="result-body" aria-live="polite" aria-busy={busy}>
            {result ? (
              wordMode ? (
                <WordResult result={result} />
              ) : (
                <Markdown className="result-markdown" text={result} />
              )
            ) : (
              <div className="result-placeholder">
                {busy ? (
                  <LoadingIndicator aria-hidden contained />
                ) : (
                  <Avatar
                    aria-hidden="true"
                    icon="translate"
                    shape="clover-4"
                    size={56}
                  />
                )}
                <Text variant="body-medium" color="on-surface-variant">
                  {busy
                    ? "Generating result…"
                    : "Your transformed text will appear here."}
                </Text>
              </div>
            )}
          </div>
        </Card>

        {error && (
          <ErrorCard message={error} onDismiss={onDismissError}>
            {pageAccessRequired && (
              <Button
                variant="text"
                icon="lock_open"
                onClick={onGrantPageAccess}
              >
                Grant access and retry
              </Button>
            )}
          </ErrorCard>
        )}
        {speaker.error && (
          <ErrorCard
            dismissLabel="Dismiss speech error"
            message={speaker.error}
            onDismiss={speaker.dismissError}
          />
        )}

        <ShortcutHint />
      </main>

      <footer className="revision-composer">
        <TextField
          variant="outlined"
          className="revision-field"
          label="Revise this result"
          multiline
          rows={1}
          maxRows={4}
          fullWidth
          // Short enough for one line: the field grows to fit a wrapped placeholder.
          placeholder="e.g. Make it more formal"
          disabled={!result || busy}
          value={revision}
          onValueChange={onRevisionChange}
          onKeyDown={onEnter(() => {
            if (revision.trim() && result && !busy) onRevise();
          })}
        />
        <IconButton
          variant="filled"
          size="md"
          icon="send"
          label="Apply instruction"
          tooltip
          disabled={!revision.trim() || !result || busy}
          onClick={onRevise}
        />
      </footer>
    </>
  );
}

function ErrorCard({
  message,
  dismissLabel = "Dismiss error",
  onDismiss,
  children,
}: {
  message: string;
  dismissLabel?: string;
  onDismiss: () => void;
  children?: ReactNode;
}) {
  return (
    <Card variant="filled" className="error-card" role="alert">
      <Icon name="error" className="error-card__icon" />
      <div className="error-card__body">
        <Text variant="body-medium">{message}</Text>
        {children && <div className="error-card__actions">{children}</div>}
      </div>
      <IconButton icon="close" label={dismissLabel} tooltip onClick={onDismiss} />
    </Card>
  );
}

interface SettingsSectionProps {
  id: string;
  icon: string;
  shape: MaterialShapeName;
  title: string;
  description?: ReactNode;
  /** Leaves the content uncontained, for sections that hold their own cards. */
  bare?: boolean;
  children: ReactNode;
}

function SettingsSection({
  id,
  icon,
  shape,
  title,
  description,
  bare,
  children,
}: SettingsSectionProps) {
  return (
    <section className="settings-section" aria-labelledby={id}>
      <header className="settings-section__header">
        <Avatar aria-hidden="true" icon={icon} shape={shape} />
        <div>
          <Text as="h2" id={id} variant="title-medium" emphasized>
            {title}
          </Text>
          {description && (
            <Text variant="body-medium" color="on-surface-variant">
              {description}
            </Text>
          )}
        </div>
      </header>
      {bare ? (
        children
      ) : (
        <Card variant="filled" className="settings-card">
          {children}
        </Card>
      )}
    </section>
  );
}

interface SettingsViewProps {
  settings: AppSettings;
  speaker: Speaker;
  scrollRef: (element: HTMLElement | null) => void;
  onSettingsChange: (settings: AppSettings) => void;
  onSave: () => void | Promise<void>;
}

function SettingsView({
  settings,
  speaker,
  scrollRef,
  onSettingsChange,
  onSave,
}: SettingsViewProps) {
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelError, setModelError] = useState("");
  const [draftAction, setDraftAction] =
    useState<EditableCustomAction>(emptyCustomAction);
  const provider = settings.provider;
  const providerSettings = settings.providers[provider];
  const providerDefinition = PROVIDER_DEFINITIONS[provider];
  const selectableModels = Array.from(
    new Set(
      [
        DEFAULT_MODELS[provider],
        ...providerSettings.discoveredModels,
      ].filter(Boolean),
    ),
  );

  const updateProvider = (
    providerId: ProviderId,
    patch: Partial<AppSettings["providers"][ProviderId]>,
  ) => {
    onSettingsChange({
      ...settings,
      providers: {
        ...settings.providers,
        [providerId]: {
          ...settings.providers[providerId],
          ...patch,
        },
      },
    });
  };

  const discoverModels = async () => {
    let authorization: Promise<boolean> = Promise.resolve(true);
    try {
      if (provider === "litellm") {
        authorization = chrome.permissions.request({
          origins: [providerOriginPattern(providerSettings.baseUrl)],
        });
      }
    } catch (error) {
      setModelError(
        error instanceof Error ? error.message : "Invalid LiteLLM Base URL.",
      );
      return;
    }

    setLoadingModels(true);
    setModelError("");
    try {
      if (!(await authorization)) {
        throw new Error("LiteLLM endpoint access was not granted.");
      }
      await saveSettings(settings);
      const request: RuntimeRequest = { type: "list-models", provider };
      const response = (await chrome.runtime.sendMessage(
        request,
      )) as ModelListResponse | undefined;
      if (!response) {
        throw new Error(
          "No response from background service worker. Please reload the extension in chrome://extensions.",
        );
      }
      if (!response.ok) throw new Error(response.error);
      updateProvider(provider, { discoveredModels: response.models });
    } catch (error) {
      setModelError(
        error instanceof Error ? error.message : "Could not discover models.",
      );
    } finally {
      setLoadingModels(false);
    }
  };

  const saveProviderSettings = () => {
    let authorization: Promise<boolean> = Promise.resolve(true);
    try {
      if (provider === "litellm") {
        authorization = chrome.permissions.request({
          origins: [providerOriginPattern(providerSettings.baseUrl)],
        });
      }
    } catch (error) {
      setModelError(
        error instanceof Error ? error.message : "Invalid LiteLLM Base URL.",
      );
      return;
    }

    setModelError("");
    void authorization
      .then((granted) => {
        if (!granted) {
          throw new Error("LiteLLM endpoint access was not granted.");
        }
        return onSave();
      })
      .catch((error) =>
        setModelError(
          error instanceof Error ? error.message : "Could not save settings.",
        ),
      );
  };

  const addCustomAction = () => {
    const name = draftAction.name.trim();
    const commandPrompt = draftAction.commandPrompt.trim();
    if (!name || !commandPrompt) return;
    const action: CustomAction = {
      ...draftAction,
      id: makeId(),
      name,
      commandPrompt,
    };
    onSettingsChange({
      ...settings,
      customActions: [...settings.customActions, action],
    });
    setDraftAction(emptyCustomAction());
  };

  const updateCustomAction = (
    id: string,
    patch: Partial<EditableCustomAction>,
  ) => {
    onSettingsChange({
      ...settings,
      customActions: settings.customActions.map((action) =>
        action.id === id ? { ...action, ...patch } : action,
      ),
    });
  };

  const moveCustomAction = (index: number, offset: -1 | 1) => {
    const destination = index + offset;
    if (destination < 0 || destination >= settings.customActions.length) return;
    const actions = [...settings.customActions];
    [actions[index], actions[destination]] = [
      actions[destination],
      actions[index],
    ];
    onSettingsChange({ ...settings, customActions: actions });
  };

  const hasUnsavedAction =
    draftAction.name.trim() ||
    draftAction.rolePrompt.trim() ||
    draftAction.commandPrompt.trim();

  return (
    <>
      <main className="settings-content" ref={scrollRef}>
        <SettingsSection
          id="provider-heading"
          icon="auto_awesome"
          shape="sunny"
          title="Model provider"
        >
          <ChipSet className="choice-chips" aria-label="Provider">
            {PROVIDER_IDS.map((providerId) => (
              <FilterChip
                key={providerId}
                label={providerLabel(providerId)}
                selected={provider === providerId}
                onClick={() => {
                  setModelError("");
                  onSettingsChange({ ...settings, provider: providerId });
                }}
              />
            ))}
          </ChipSet>

          {providerDefinition.configurableBaseUrl && (
            <TextField
              variant="outlined"
              label="Base URL"
              inputMode="url"
              fullWidth
              placeholder="http://localhost:4000/v1"
              supportingText="The OpenAI-compatible LiteLLM Proxy base URL, including its API prefix. Chrome asks for access only to this host."
              value={providerSettings.baseUrl}
              onValueChange={(baseUrl) => updateProvider(provider, { baseUrl })}
            />
          )}

          <TextField
            // A fresh field per provider, so a revealed key is hidden again.
            key={provider}
            variant="outlined"
            type="password"
            passwordToggle
            autoComplete="off"
            fullWidth
            label={
              providerDefinition.apiKeyRequired ? "API key" : "API key (optional)"
            }
            placeholder={providerDefinition.apiKeyPlaceholder}
            supportingText={
              providerDefinition.endpoint
                ? `Stored in this browser profile. Requests go only to ${providerDefinition.endpoint}.`
                : "Stored in this browser profile and sent only to the configured LiteLLM host."
            }
            value={providerSettings.apiKey}
            onValueChange={(apiKey) => updateProvider(provider, { apiKey })}
          />

          <Select
            variant="outlined"
            label="Model"
            fullWidth
            placeholder="Discover and select a model"
            options={optionsOf(selectableModels)}
            supportingText={
              providerSettings.discoveredModels.length > 0
                ? `Found ${providerSettings.discoveredModels.length} compatible models.`
                : undefined
            }
            value={providerSettings.model || null}
            onChange={(model) => updateProvider(provider, { model })}
          />
          <Button
            variant="outlined"
            className="align-start"
            icon={
              loadingModels ? (
                <LoadingIndicator aria-hidden size={20} />
              ) : (
                "refresh"
              )
            }
            disabled={
              loadingModels ||
              (providerDefinition.apiKeyRequired &&
                !providerSettings.apiKey.trim()) ||
              (providerDefinition.configurableBaseUrl &&
                !providerSettings.baseUrl.trim())
            }
            onClick={discoverModels}
          >
            {loadingModels ? "Discovering…" : "Discover available models"}
          </Button>
          {modelError && (
            <Text className="field-error" role="alert" variant="body-small">
              {modelError}
            </Text>
          )}
        </SettingsSection>

        <SettingsSection
          id="language-heading"
          icon="translate"
          shape="cookie-9"
          title="Language"
        >
          <Select
            variant="outlined"
            label="Default target language"
            fullWidth
            options={TARGET_LANGUAGE_OPTIONS}
            supportingText="New context-menu translations start with this target. Changing the target on the main screen affects only the current task."
            value={settings.defaultTargetLanguage}
            onChange={(language) =>
              onSettingsChange({
                ...settings,
                defaultTargetLanguage: language,
                targetLanguage: language,
              })
            }
          />
        </SettingsSection>

        <SettingsSection
          id="summary-heading"
          icon="article"
          shape="arch"
          title="Page summary"
          description="How much detail to include when summarizing the current page. The summary uses the target language selected in the panel."
        >
          <ButtonGroup
            variant="connected"
            selection="single"
            fullWidth
            aria-label="Summary length"
            value={settings.summaryLength}
            onChange={(summaryLength) => {
              if (isSummaryLength(summaryLength)) {
                onSettingsChange({ ...settings, summaryLength });
              }
            }}
          >
            {SUMMARY_LENGTH_OPTIONS.map((option) => (
              <Button key={option.id} title={option.description} value={option.id}>
                {option.label}
              </Button>
            ))}
          </ButtonGroup>
          <Text variant="body-small" color="on-surface-variant">
            Automatic playback follows “Automatically speak results” under
            Text-to-speech.
          </Text>
          <TextField
            variant="outlined"
            label="Custom instruction (optional)"
            multiline
            rows={3}
            maxRows={10}
            maxLength={2000}
            fullWidth
            placeholder="e.g. Start with a one-sentence takeaway, then list key facts and risks in bullet points."
            supportingText="Controls the summary’s tone, structure, and emphasis. The selected length and target language still apply."
            value={settings.summaryInstruction}
            onValueChange={(summaryInstruction) =>
              onSettingsChange({ ...settings, summaryInstruction })
            }
          />
        </SettingsSection>

        <SettingsSection
          id="appearance-heading"
          icon="contrast"
          shape="cookie-4"
          title="Appearance"
          description="System follows Chrome's light or dark setting. Light and dark pin the panel regardless of it."
        >
          <ButtonGroup
            variant="connected"
            selection="single"
            fullWidth
            aria-label="Theme"
            value={settings.theme}
            onChange={(theme) => {
              if (isThemePreference(theme)) {
                onSettingsChange({ ...settings, theme });
              }
            }}
          >
            {THEME_OPTIONS.map((option) => (
              <Button
                key={option.id}
                icon={THEME_ICONS[option.id]}
                value={option.id}
              >
                {option.label}
              </Button>
            ))}
          </ButtonGroup>
        </SettingsSection>

        <SpeechSettingsSection
          settings={settings}
          speaker={speaker}
          onSettingsChange={onSettingsChange}
        />

        <SettingsSection
          id="custom-actions-heading"
          icon="edit"
          shape="clover-4"
          title="Custom actions"
          description="Reusable transformations. Their output uses the same single result pane."
          bare
        >
          <div className="custom-action-list">
            {settings.customActions.map((action, index) => (
              <Card variant="outlined" className="custom-action-card" key={action.id}>
                <div className="custom-action-card__heading">
                  <Text as="h3" variant="title-small" emphasized>
                    {action.icon && (
                      <span className="action-emoji" aria-hidden="true">
                        {action.icon}
                      </span>
                    )}
                    {action.name || "Untitled action"}
                  </Text>
                  <div className="custom-action-controls">
                    <IconButton
                      icon="arrow_upward"
                      label={`Move ${action.name} up`}
                      tooltip
                      disabled={index === 0}
                      onClick={() => moveCustomAction(index, -1)}
                    />
                    <IconButton
                      icon="arrow_downward"
                      label={`Move ${action.name} down`}
                      tooltip
                      disabled={index === settings.customActions.length - 1}
                      onClick={() => moveCustomAction(index, 1)}
                    />
                    <IconButton
                      icon="delete"
                      label={`Delete ${action.name}`}
                      tooltip
                      onClick={() =>
                        onSettingsChange({
                          ...settings,
                          customActions: settings.customActions.filter(
                            (item) => item.id !== action.id,
                          ),
                        })
                      }
                    />
                  </div>
                </div>
                <CustomActionFields
                  action={action}
                  settings={settings}
                  onChange={(patch) => updateCustomAction(action.id, patch)}
                />
              </Card>
            ))}

            <Card variant="filled" className="custom-action-card new-action-card">
              <Text as="h3" variant="title-small" emphasized>
                Create action
              </Text>
              <CustomActionFields
                action={draftAction}
                settings={settings}
                onChange={(patch) =>
                  setDraftAction((current) => ({ ...current, ...patch }))
                }
              />
              <Button
                variant="tonal"
                className="align-start"
                icon="add"
                disabled={
                  !draftAction.name.trim() || !draftAction.commandPrompt.trim()
                }
                onClick={addCustomAction}
              >
                Add action
              </Button>
            </Card>
          </div>
        </SettingsSection>

        <SettingsSection
          id="about-heading"
          icon="info"
          shape="circle"
          title="About"
          bare
        >
          <List variant="segmented" aria-labelledby="about-heading">
            <ListItem
              leadingIcon="translate"
              headline="LLM Translator"
              supportingText={`Version ${extensionVersion()}`}
            />
            <ListItem
              leadingIcon="mail"
              headline={AUTHOR.name}
              supportingText={AUTHOR.email}
              href={`mailto:${AUTHOR.email}`}
            />
            <ListItem
              leadingIcon="description"
              headline={LICENSE.name}
              supportingText="License"
              trailingIcon="open_in_new"
              href={LICENSE.url}
              target="_blank"
            />
            <ListItem
              leadingIcon="code"
              headline="View on GitHub"
              supportingText="Source code and issues"
              trailingIcon="open_in_new"
              href={REPOSITORY_URL}
              target="_blank"
            />
          </List>
        </SettingsSection>
      </main>

      <footer className="settings-save-bar">
        {hasUnsavedAction && (
          <Text variant="body-small" color="on-surface-variant">
            Add or clear the draft custom action before leaving.
          </Text>
        )}
        <Button
          variant="filled"
          size="md"
          emphasized
          icon="save"
          onClick={saveProviderSettings}
        >
          Save settings
        </Button>
      </footer>
    </>
  );
}

const THEME_ICONS: Record<ThemePreference, string> = {
  system: "contrast",
  light: "light_mode",
  dark: "dark_mode",
};

interface SpeechSettingsSectionProps {
  settings: AppSettings;
  speaker: Speaker;
  onSettingsChange: (settings: AppSettings) => void;
}

function SpeechSettingsSection({
  settings,
  speaker,
  onSettingsChange,
}: SpeechSettingsSectionProps) {
  const browserVoices = useBrowserVoices();
  const speechProvider = settings.speech.provider;
  const definition = SPEECH_PROVIDER_DEFINITIONS[speechProvider];
  const { voice, model } = settings.speech.providers[speechProvider];
  const modelOptions = speechModelOptions(speechProvider, settings);

  const updateSpeechProvider = (patch: Partial<SpeechProviderSettings>) => {
    onSettingsChange({
      ...settings,
      speech: {
        ...settings.speech,
        providers: {
          ...settings.speech.providers,
          [speechProvider]: {
            ...settings.speech.providers[speechProvider],
            ...patch,
          },
        },
      },
    });
  };

  const selectModel = (nextModel: string) => {
    if (speechProvider === "webspeech") return;
    // Older models take fewer voices; fall back when the current one is not among them.
    const voices = cloudVoiceOptions(speechProvider, nextModel);
    const accepts = (id: string) => voices.some((item) => item.id === id);
    const fallback = DEFAULT_SETTINGS.speech.providers[speechProvider].voice;
    updateSpeechProvider({
      model: nextModel,
      voice: accepts(voice)
        ? voice
        : accepts(fallback)
          ? fallback
          : (voices[0]?.id ?? voice),
    });
  };

  // Voices stay ordered by gender group; the group shows as supporting text.
  const voiceOptions: SelectOption[] =
    speechProvider === "webspeech"
      ? [
          {
            value: "",
            label: "Browser default",
            supportingText: "Picks a voice for the text language",
          },
          ...groupVoicesByGender(browserVoices, (item) =>
            browserVoiceGender(item.name),
          ).flatMap((group) =>
            group.options.map((item) => ({
              value: item.voiceURI,
              label: item.name,
              supportingText: `${item.lang} · ${group.label}`,
            })),
          ),
        ]
      : groupVoicesByGender(
          cloudVoiceOptions(speechProvider, model),
          (item) => item.gender,
        ).flatMap((group) =>
          group.options.map((item) => ({
            value: item.id,
            label: item.id,
            supportingText:
              [
                item.gender ? VOICE_GENDER_LABELS[item.gender] : group.label,
                item.character,
              ]
                .filter(Boolean)
                .join(" · ") || undefined,
          })),
        );

  const testing = speaker.activeId === "speech-test";

  return (
    <SettingsSection
      id="speech-heading"
      icon="volume_up"
      shape="soft-burst"
      title="Text-to-speech"
      description="Powers the speak buttons on the source and result panes. This engine is chosen separately from the text model provider."
    >
      <Switch
        className="settings-switch"
        label="Automatically speak results"
        supportingText="Start text-to-speech when a result finishes generating."
        checked={settings.speech.autoPlayResult}
        onChange={(event) =>
          onSettingsChange({
            ...settings,
            speech: {
              ...settings.speech,
              autoPlayResult: event.target.checked,
            },
          })
        }
      />

      <ButtonGroup
        variant="connected"
        selection="single"
        fullWidth
        aria-label="Speech engine"
        value={speechProvider}
        onChange={(providerId) => {
          const next = SPEECH_PROVIDER_IDS.find((id) => id === providerId);
          if (!next) return;
          speaker.stop();
          onSettingsChange({
            ...settings,
            speech: { ...settings.speech, provider: next },
          });
        }}
      >
        {SPEECH_PROVIDER_IDS.map((providerId) => {
          const available = isSpeechProviderReady(providerId, settings);
          const credential =
            SPEECH_PROVIDER_DEFINITIONS[providerId].credentialProvider;
          return (
            <Button
              key={providerId}
              disabled={!available}
              title={
                available || !credential
                  ? undefined
                  : `Add your ${providerLabel(credential)} API key above to enable this engine.`
              }
              value={providerId}
            >
              {speechProviderLabel(providerId)}
            </Button>
          );
        })}
      </ButtonGroup>
      <Text variant="body-small" color="on-surface-variant">
        {definition.description}
      </Text>

      {modelOptions.length > 0 && (
        <Select
          variant="outlined"
          label="Model"
          fullWidth
          options={modelOptions.map((option) => ({
            value: option.id,
            label: option.id,
            supportingText: option.note,
          }))}
          supportingText={
            definition.credentialProvider
              ? `Newer speech models appear here after you discover available models for ${providerLabel(definition.credentialProvider)}.`
              : undefined
          }
          value={model}
          onChange={selectModel}
        />
      )}

      <Select
        variant="outlined"
        label="Voice"
        fullWidth
        options={voiceOptions}
        supportingText={
          speechProvider === "webspeech" && browserVoices.length === 0
            ? "Chrome has not reported any voices yet. Reopen the panel if the list stays empty."
            : "Gender labels are approximate: no provider publishes them as data, so preview a voice to confirm."
        }
        value={voice}
        onChange={(nextVoice) => updateSpeechProvider({ voice: nextVoice })}
      />

      <Button
        variant="outlined"
        className="align-start"
        icon={
          testing ? (
            speaker.pending ? (
              <LoadingIndicator aria-hidden size={20} />
            ) : (
              "stop"
            )
          ) : (
            "play_arrow"
          )
        }
        disabled={!speaker.ready}
        onClick={() =>
          speaker.toggle("speech-test", randomSpeechTestPhrase(), "en-US")
        }
      >
        {testing
          ? speaker.pending
            ? "Generating…"
            : "Stop preview"
          : "Test this voice"}
      </Button>
      {speaker.error && (
        <Text className="field-error" role="alert" variant="body-small">
          {speaker.error}
        </Text>
      )}
    </SettingsSection>
  );
}

const OUTPUT_FORMAT_OPTIONS: SelectOption<ActionOutputFormat>[] = [
  { value: "text", label: "Plain text" },
  { value: "markdown", label: "Markdown" },
  { value: "latex", label: "LaTeX" },
];

interface CustomActionFieldsProps {
  action: EditableCustomAction;
  settings: AppSettings;
  onChange: (patch: Partial<EditableCustomAction>) => void;
}

function CustomActionFields({
  action,
  settings,
  onChange,
}: CustomActionFieldsProps) {
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);

  const actionModels = action.provider
    ? Array.from(
        new Set(
          [
            DEFAULT_MODELS[action.provider],
            ...settings.providers[action.provider].discoveredModels,
          ].filter(Boolean),
        ),
      )
    : [];

  return (
    <div className="custom-action-fields">
      <div className="custom-action-primary-fields">
        <TextField
          variant="outlined"
          className="emoji-field"
          label="Icon"
          aria-label="Action emoji"
          inputMode="text"
          placeholder="✨"
          value={action.icon}
          onValueChange={(icon) => onChange({ icon })}
          trailingIcon={
            <IconButton
              aria-haspopup="dialog"
              icon="mood"
              label="Choose action emoji"
              tooltip
              onClick={() => setEmojiPickerOpen(true)}
            />
          }
        />
        <TextField
          variant="outlined"
          label="Name"
          fullWidth
          placeholder="e.g. Make concise"
          value={action.name}
          onValueChange={(name) => onChange({ name })}
        />
      </div>

      <Dialog
        className="emoji-dialog"
        headline="Choose emoji"
        open={emojiPickerOpen}
        onClose={() => setEmojiPickerOpen(false)}
        actions={
          <Button variant="text" onClick={() => setEmojiPickerOpen(false)}>
            Close
          </Button>
        }
      >
        <Suspense
          fallback={
            <div className="emoji-picker-loading">
              <LoadingIndicator aria-label="Loading emoji" />
            </div>
          }
        >
          <ActionEmojiPicker
            theme={settings.theme}
            onSelect={(emoji) => {
              onChange({ icon: emoji });
              setEmojiPickerOpen(false);
            }}
          />
        </Suspense>
        <Text variant="body-small" color="on-surface-variant">
          Uses your system emoji font. You can also paste any emoji into the
          Icon field.
        </Text>
      </Dialog>

      <TextField
        variant="outlined"
        label="Role prompt (optional)"
        multiline
        rows={2}
        maxRows={8}
        fullWidth
        placeholder="You are an expert technical editor."
        value={action.rolePrompt}
        onValueChange={(rolePrompt) => onChange({ rolePrompt })}
      />

      <TextField
        variant="outlined"
        label="Command prompt"
        multiline
        rows={3}
        maxRows={10}
        fullWidth
        placeholder="Rewrite ${text} from ${sourceLang} for a ${targetLang} reader."
        supportingText={
          <>
            Variables: <code>{"${text}"}</code>, <code>{"${sourceLang}"}</code>,{" "}
            <code>{"${targetLang}"}</code>. The source text is appended when{" "}
            <code>{"${text}"}</code> is not used.
          </>
        }
        value={action.commandPrompt}
        onValueChange={(commandPrompt) => onChange({ commandPrompt })}
      />

      <div className="custom-action-option-fields">
        <Select<ActionOutputFormat>
          variant="outlined"
          label="Output"
          options={OUTPUT_FORMAT_OPTIONS}
          value={action.outputFormat}
          onChange={(outputFormat) => onChange({ outputFormat })}
        />
        <Select
          variant="outlined"
          label="Provider override"
          options={[{ value: "", label: "Use global" }, ...PROVIDER_OPTIONS]}
          value={action.provider ?? ""}
          onChange={(value) => {
            const provider = PROVIDER_IDS.find((id) => id === value);
            onChange({ provider, model: undefined });
          }}
        />
        {action.provider && (
          <Select
            variant="outlined"
            label="Model override"
            options={[
              { value: "", label: "Use provider selection" },
              ...optionsOf(actionModels),
            ]}
            value={action.model ?? ""}
            onChange={(model) => onChange({ model: model || undefined })}
          />
        )}
      </div>
    </div>
  );
}
