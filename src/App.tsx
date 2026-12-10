import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Languages,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Volume2,
  Wind,
} from "lucide-react";
import { ReferencePanel } from "./components/ReferencePanel";
import { TakesLibrary } from "./components/TakesLibrary";
import { WaveformPlayer } from "./components/WaveformPlayer";
import {
  BUILT_IN_REFERENCES,
  DEFAULT_DIALOGUE_LINES,
  KAMVOX_ENHANCED_ANALYSIS,
  KAMVOX_ENHANCED_MEDIA_URL,
  KHMER_VOICE_PRESETS,
  SAMPLE_SCRIPTS,
  VOICE_OPTIONS,
} from "./data/khmerPresets";
import {
  loadSavedTakes,
  removeSavedTake,
  saveTake,
} from "./lib/audioStore";
import type {
  BuiltInReferenceId,
  BuiltInReferenceSample,
  DialogueLine,
  GeneratedTake,
  PrebuiltVoice,
  SampleRateOption,
  SpeakerConfig,
  SpeakerMode,
  SpeakingPace,
  TtsModel,
  VoiceAnalysis,
  VoicePreset,
} from "./types/voice";

export default function App() {
  // Reference audio & voice matching state
  const [activeBuiltInId, setActiveBuiltInId] =
    useState<BuiltInReferenceId>("kamvox-enhanced");
  const [referenceMediaUrl, setReferenceMediaUrl] = useState<string>(
    KAMVOX_ENHANCED_MEDIA_URL
  );
  const [referenceFileName, setReferenceFileName] = useState<string>(
    "kamvox_voice_2_enhance.mp4"
  );
  const [customReferenceFile, setCustomReferenceFile] = useState<File | null>(
    null
  );
  const [analysis, setAnalysis] = useState<VoiceAnalysis>(
    KAMVOX_ENHANCED_ANALYSIS
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isReferencePlaying, setIsReferencePlaying] = useState(false);

  // Studio composer state
  const [activePresetId, setActivePresetId] = useState<string>(
    KHMER_VOICE_PRESETS[0].id
  );
  const [speakerMode, setSpeakerMode] = useState<SpeakerMode>("single");
  const [scriptText, setScriptText] = useState<string>(SAMPLE_SCRIPTS[0].text);
  const [voiceName, setVoiceName] = useState<PrebuiltVoice>("Charon");
  const [ttsModel, setTtsModel] = useState<TtsModel>(
    "gemini-3.8-flash-lite-tts"
  );
  const [pace, setPace] = useState<SpeakingPace>("natural");
  const [sampleRate, setSampleRate] = useState<SampleRateOption>(48000);
  const [studioEnhance, setStudioEnhance] = useState(true);
  const [consistencyLock, setConsistencyLock] = useState(true);
  const [voiceSeed, setVoiceSeed] = useState<number>(4219);
  const [stylePrompt, setStylePrompt] = useState<string>(
    KAMVOX_ENHANCED_ANALYSIS.stylePrompt
  );

  // Dual-speaker dialogue state
  const [speakerA, setSpeakerA] = useState<SpeakerConfig>({
    name: "Sokha",
    voiceName: "Charon",
    style:
      "Warm, confident Khmer male storyteller with natural conversational flow.",
  });
  const [speakerB, setSpeakerB] = useState<SpeakerConfig>({
    name: "Dara",
    voiceName: "Kore",
    style:
      "Curious, expressive Khmer co-host with clear diction and lively cadence.",
  });
  const [dialogueLines, setDialogueLines] = useState<DialogueLine[]>(
    DEFAULT_DIALOGUE_LINES
  );

  // Script preparation state
  const [preparingMode, setPreparingMode] = useState<string | null>(null);
  const [scriptError, setScriptError] = useState<string | null>(null);

  // Generation & library state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [activeTake, setActiveTake] = useState<GeneratedTake | null>(null);
  const [savedTakes, setSavedTakes] = useState<GeneratedTake[]>([]);

  const customObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    loadSavedTakes().then((takes) => {
      if (!active) return;
      setSavedTakes(takes);
      if (takes.length > 0) {
        setActiveTake(takes[0]);
      }
    });
    return () => {
      active = false;
      if (customObjectUrlRef.current) {
        URL.revokeObjectURL(customObjectUrlRef.current);
      }
    };
  }, []);

  const estimatedDurationSec = useMemo(() => {
    const content =
      speakerMode === "single"
        ? scriptText
        : dialogueLines.map((l) => l.text).join(" ");
    const charCount = content.trim().length;
    if (charCount === 0) return 0;
    const charsPerSec = pace === "slow" ? 13 : pace === "brisk" ? 19 : 16;
    return Math.max(1, Math.round(charCount / charsPerSec));
  }, [speakerMode, scriptText, dialogueLines, pace]);

  async function parseApiJson<T>(res: Response): Promise<T> {
    const rawText = await res.text();
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      if (res.status === 413) {
        throw new Error("File is too large. Please upload a clip under 18 MB.");
      }
      throw new Error(
        `Unexpected server response (${res.status}). Please retry in a moment.`
      );
    }
    let parsed: T & { error?: string };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(`Could not read server response (${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(parsed.error || `Request failed (${res.status}).`);
    }
    return parsed;
  }

  function inferMediaMime(file: File): string {
    if (file.type) return file.type;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (ext === "mp4" || ext === "m4v") return "video/mp4";
    if (ext === "mov") return "video/mp4";
    if (ext === "webm") return "video/webm";
    if (ext === "wav") return "audio/wav";
    if (ext === "m4a") return "audio/mp4";
    if (ext === "ogg") return "audio/ogg";
    return "audio/mp3";
  }

  const runAnalysisFromUpload = useCallback(async (file: File) => {
    setIsAnalyzing(true);
    setAnalyzeError(null);
    try {
      const mimeType = inferMediaMime(file);
      const res = await fetch("/api/voice/analyze-reference-upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Mime-Type": mimeType,
        },
        body: file,
      });
      const data = await parseApiJson<VoiceAnalysis>(res);
      setAnalysis(data);
    } catch (err) {
      setAnalyzeError(
        err instanceof Error ? err.message : "Failed to analyze reference."
      );
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  const runDefaultSampleAnalysis = useCallback(
    async (sampleId: BuiltInReferenceId) => {
      setIsAnalyzing(true);
      setAnalyzeError(null);
      try {
        const res = await fetch("/api/voice/analyze-reference", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ useDefaultSample: true, sampleId }),
        });
        const data = await parseApiJson<VoiceAnalysis>(res);
        setAnalysis(data);
      } catch (err) {
        setAnalyzeError(
          err instanceof Error ? err.message : "Failed to analyze reference."
        );
      } finally {
        setIsAnalyzing(false);
      }
    },
    []
  );

  const handleSelectBuiltInReference = (sample: BuiltInReferenceSample) => {
    setIsReferencePlaying(false);
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current);
      customObjectUrlRef.current = null;
    }
    setCustomReferenceFile(null);
    setActiveBuiltInId(sample.id);
    setReferenceMediaUrl(sample.mediaUrl);
    setReferenceFileName(sample.fileName);
    setAnalysis(sample.analysis);
    setAnalyzeError(null);

    const matchingPreset = KHMER_VOICE_PRESETS.find(
      (p) => p.id === sample.presetId
    );
    if (matchingPreset) {
      setActivePresetId(matchingPreset.id);
      setVoiceName(matchingPreset.voiceName);
      setPace(matchingPreset.pace);
      setStylePrompt(matchingPreset.stylePrompt);
    }
  };

  const handleUploadReference = (file: File) => {
    if (file.size > 18 * 1024 * 1024) {
      setAnalyzeError("Please choose an audio or video file under 18 MB.");
      return;
    }

    setIsReferencePlaying(false);
    setAnalyzeError(null);

    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    customObjectUrlRef.current = objectUrl;
    setReferenceMediaUrl(objectUrl);
    setReferenceFileName(file.name);
    setCustomReferenceFile(file);

    runAnalysisFromUpload(file);
  };

  const handleResetDefaultReference = () => {
    const sample =
      BUILT_IN_REFERENCES.find((s) => s.id === activeBuiltInId) ??
      BUILT_IN_REFERENCES[0];
    handleSelectBuiltInReference(sample);
  };

  const handleAnalyzeReference = () => {
    if (customReferenceFile) {
      runAnalysisFromUpload(customReferenceFile);
    } else {
      runDefaultSampleAnalysis(activeBuiltInId);
    }
  };

  const handleApplyAnalysisStyle = (useSampleText: boolean) => {
    setSpeakerMode("single");
    setVoiceName(analysis.recommendedBaseVoice);
    setStylePrompt(analysis.stylePrompt);
    setActivePresetId("");
    if (useSampleText && analysis.sampleTestScript) {
      setScriptText(analysis.sampleTestScript);
    }
  };

  const handleSelectPreset = (preset: VoicePreset) => {
    setActivePresetId(preset.id);
    setVoiceName(preset.voiceName);
    setPace(preset.pace);
    setStylePrompt(preset.stylePrompt);
  };

  const handlePrepareScript = async (
    mode: "naturalize" | "translate" | "pauses" | "recap"
  ) => {
    if (!scriptText.trim()) {
      setScriptError("Enter text in the script box first.");
      return;
    }
    setPreparingMode(mode);
    setScriptError(null);
    try {
      const res = await fetch("/api/script/prepare-khmer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: scriptText,
          mode,
          styleContext: stylePrompt,
        }),
      });
      const data = await parseApiJson<{ preparedText?: string }>(res);
      if (typeof data.preparedText === "string" && data.preparedText.trim()) {
        setScriptText(data.preparedText);
      }
    } catch (err) {
      setScriptError(
        err instanceof Error ? err.message : "Failed to prepare script."
      );
    } finally {
      setPreparingMode(null);
    }
  };

  const handleGenerateSpeech = async () => {
    setGenerateError(null);

    if (speakerMode === "single" && !scriptText.trim()) {
      setGenerateError("Please enter Khmer text to read aloud.");
      return;
    }

    const nonEmptyDialogue = dialogueLines.filter((l) => l.text.trim().length > 0);
    if (speakerMode === "dual" && nonEmptyDialogue.length === 0) {
      setGenerateError("Please add at least one dialogue line.");
      return;
    }

    setIsReferencePlaying(false);
    setIsGenerating(true);

    try {
      const payload =
        speakerMode === "single"
          ? {
              speakerMode: "single",
              text: scriptText.trim(),
              model: ttsModel,
              voiceName,
              style: stylePrompt.trim(),
              pace,
              sampleRate,
              studioEnhance,
              consistencyLock,
              seed: voiceSeed,
            }
          : {
              speakerMode: "dual",
              model: "gemini-3.8-flash-tts",
              sampleRate,
              studioEnhance,
              consistencyLock,
              seed: voiceSeed,
              speakerA,
              speakerB,
              dialogueLines: nonEmptyDialogue.map((l) => ({
                speaker: l.speaker,
                text: l.text.trim(),
              })),
            };

      const res = await fetch("/api/tts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await parseApiJson<{
        audioBase64: string;
        durationSec?: number;
        sampleRate?: SampleRateOption;
        studioEnhanced?: boolean;
        consistencyLock?: boolean;
        seed?: number;
        model?: TtsModel;
        voiceName?: string;
      }>(res);

      const activePreset = KHMER_VOICE_PRESETS.find(
        (p) => p.id === activePresetId
      );
      const rawText =
        speakerMode === "single"
          ? scriptText.trim()
          : nonEmptyDialogue
              .map(
                (l) =>
                  `${l.speaker === "A" ? speakerA.name : speakerB.name}: ${l.text.trim()}`
              )
              .join("\n");

      const takeId = crypto.randomUUID
        ? crypto.randomUUID()
        : `take-${Date.now()}`;

      const saved = await saveTake(
        {
          id: takeId,
          title:
            speakerMode === "dual"
              ? `${speakerA.name} & ${speakerB.name}`
              : activePreset?.name || "Custom Khmer Voice",
          textPreview: rawText.slice(0, 140),
          fullText: rawText,
          speakerMode,
          voiceName: data.voiceName || voiceName,
          model: data.model || ttsModel,
          stylePrompt: stylePrompt.trim(),
          sampleRate: data.sampleRate === 48000 ? 48000 : 24000,
          studioEnhanced: data.studioEnhanced ?? studioEnhance,
          consistencyLock: data.consistencyLock ?? consistencyLock,
          seed: typeof data.seed === "number" ? data.seed : undefined,
          durationSec: Number(data.durationSec) || estimatedDurationSec,
          createdAt: Date.now(),
        },
        data.audioBase64
      );

      setActiveTake(saved);
      setSavedTakes((prev) => [saved, ...prev.filter((t) => t.id !== saved.id)]);
    } catch (err) {
      setGenerateError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while generating speech."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadTakeToEditor = (take: GeneratedTake) => {
    setActiveTake(take);
    if (take.speakerMode === "single") {
      setSpeakerMode("single");
      setScriptText(take.fullText);
      if (take.stylePrompt) setStylePrompt(take.stylePrompt);
      const matchedVoice = VOICE_OPTIONS.find((v) => v.id === take.voiceName);
      if (matchedVoice) setVoiceName(matchedVoice.id);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteTake = async (id: string) => {
    await removeSavedTake(id);
    setSavedTakes((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) URL.revokeObjectURL(target.audioUrl);
      const next = prev.filter((t) => t.id !== id);
      if (activeTake?.id === id) {
        setActiveTake(next[0] ?? null);
      }
      return next;
    });
  };

  const addDialogueLine = () => {
    const lastSpeaker =
      dialogueLines[dialogueLines.length - 1]?.speaker ?? "B";
    setDialogueLines((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}`,
        speaker: lastSpeaker === "A" ? "B" : "A",
        text: "",
      },
    ]);
  };

  return (
    <div id="top" className="min-h-screen bg-[#F5F6F8] text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1380px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Kamvox Studio
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#voice-studio"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Voice Studio
            </a>
            <a
              href="#reference-match"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Reference Match
            </a>
            <a
              href="#script-tools"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Script Tools
            </a>
            <a
              href="#saved-takes"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Saved Takes
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleGenerateSpeech}
              disabled={isGenerating}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isGenerating ? "Generating..." : "Generate Voice"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1380px] mx-auto px-6 py-8 space-y-8">
        {/* Studio Intro */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Khmer Natural Voice Studio
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Generate natural spoken Khmer narration modeled on your uploaded Kamvox reference audio, with script polishing and WAV export.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap font-mono-tabular">
            <span>{sampleRate === 48000 ? "48 kHz" : "24 kHz"} Mono WAV</span>
            <span aria-hidden="true">·</span>
            <span>{savedTakes.length} Saved Takes</span>
          </div>
        </section>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-[370px_1fr] gap-6 items-start">
          <ReferencePanel
            builtInReferences={BUILT_IN_REFERENCES}
            activeBuiltInId={activeBuiltInId}
            onSelectBuiltInReference={handleSelectBuiltInReference}
            referenceMediaUrl={referenceMediaUrl}
            referenceFileName={referenceFileName}
            isCustomReference={Boolean(customReferenceFile)}
            analysis={analysis}
            isAnalyzing={isAnalyzing}
            analyzeError={analyzeError}
            isReferencePlaying={isReferencePlaying}
            onSetReferencePlaying={setIsReferencePlaying}
            onUploadReference={handleUploadReference}
            onResetDefaultReference={handleResetDefaultReference}
            onAnalyzeReference={handleAnalyzeReference}
            onApplyAnalysisStyle={handleApplyAnalysisStyle}
            presets={KHMER_VOICE_PRESETS}
            activePresetId={activePresetId}
            onSelectPreset={handleSelectPreset}
          />

          {/* Main Khmer Composer & Output Panel */}
          <section
            id="voice-studio"
            className="bg-white border border-slate-200 rounded-xl p-6 min-w-0"
          >
            {/* Mode & Sample Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-200">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSpeakerMode("single")}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    speakerMode === "single"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Single Narrator
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSpeakerMode("dual");
                    setTtsModel("gemini-3.8-flash-tts");
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    speakerMode === "dual"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Dual-Speaker Dialogue
                </button>
              </div>

              {speakerMode === "single" && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="sample-script-select"
                    className="text-xs text-slate-500 whitespace-nowrap"
                  >
                    Sample
                  </label>
                  <select
                    id="sample-script-select"
                    defaultValue=""
                    onChange={(e) => {
                      const found = SAMPLE_SCRIPTS.find(
                        (s) => s.id === e.target.value
                      );
                      if (found) setScriptText(found.text);
                    }}
                    className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-blue-600 cursor-pointer"
                  >
                    <option value="" disabled>
                      Load Khmer sample...
                    </option>
                    {SAMPLE_SCRIPTS.map((sample) => (
                      <option key={sample.id} value={sample.id}>
                        {sample.title} ({sample.category})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Script Input Area */}
            {speakerMode === "single" ? (
              <div id="script-tools" className="pt-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="khmer-script-input"
                    className="text-sm font-semibold text-slate-900"
                  >
                    Khmer Script
                  </label>
                  <div className="flex items-center gap-2 text-xs text-slate-500 font-mono-tabular">
                    <span>{scriptText.trim().length} chars</span>
                    <span aria-hidden="true">·</span>
                    <span>~{estimatedDurationSec}s est.</span>
                  </div>
                </div>

                <textarea
                  id="khmer-script-input"
                  rows={6}
                  value={scriptText}
                  onChange={(e) => setScriptText(e.target.value)}
                  placeholder="សូមបញ្ចូលអត្ថបទភាសាខ្មែរនៅទីនេះ... ឬបញ្ចូលអត្ថបទអង់គ្លេស រួចចុច Translate to Khmer"
                  className="w-full font-khmer text-[16px] leading-[1.85] text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl p-4 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white transition-colors resize-y"
                />

                {/* Script Preparation Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={preparingMode !== null}
                      onClick={() => handlePrepareScript("naturalize")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      <span>
                        {preparingMode === "naturalize"
                          ? "Polishing..."
                          : "Polish Spoken Khmer"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={preparingMode !== null}
                      onClick={() => handlePrepareScript("translate")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Languages className="w-3.5 h-3.5 text-slate-600" />
                      <span>
                        {preparingMode === "translate"
                          ? "Translating..."
                          : "Translate to Khmer"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={preparingMode !== null}
                      onClick={() => handlePrepareScript("pauses")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Wind className="w-3.5 h-3.5 text-slate-600" />
                      <span>
                        {preparingMode === "pauses"
                          ? "Adding cues..."
                          : "Add Breath Pauses"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={preparingMode !== null}
                      onClick={() => handlePrepareScript("recap")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-slate-600" />
                      <span>
                        {preparingMode === "recap"
                          ? "Rewriting..."
                          : "Story Recap Style"}
                      </span>
                    </button>
                  </div>

                  {scriptText && (
                    <button
                      type="button"
                      onClick={() => setScriptText("")}
                      className="text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Clear text
                    </button>
                  )}
                </div>

                {scriptError && (
                  <p className="mt-2.5 text-xs text-red-600">{scriptError}</p>
                )}
              </div>
            ) : (
              /* Dual-Speaker Dialogue Editor */
              <div className="pt-5 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        Speaker A
                      </span>
                      <select
                        value={speakerA.voiceName}
                        onChange={(e) =>
                          setSpeakerA((prev) => ({
                            ...prev,
                            voiceName: e.target.value as PrebuiltVoice,
                          }))
                        }
                        className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-800"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={speakerA.name}
                      onChange={(e) =>
                        setSpeakerA((prev) => ({ ...prev, name: e.target.value }))
                      }
                      placeholder="Speaker A name"
                      className="w-full text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-900"
                    />
                    <input
                      type="text"
                      value={speakerA.style}
                      onChange={(e) =>
                        setSpeakerA((prev) => ({ ...prev, style: e.target.value }))
                      }
                      placeholder="Delivery style..."
                      className="w-full text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-700"
                    />
                  </div>

                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        Speaker B
                      </span>
                      <select
                        value={speakerB.voiceName}
                        onChange={(e) =>
                          setSpeakerB((prev) => ({
                            ...prev,
                            voiceName: e.target.value as PrebuiltVoice,
                          }))
                        }
                        className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-800"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={speakerB.name}
                      onChange={(e) =>
                        setSpeakerB((prev) => ({ ...prev, name: e.target.value }))
                      }
                      placeholder="Speaker B name"
                      className="w-full text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-900"
                    />
                    <input
                      type="text"
                      value={speakerB.style}
                      onChange={(e) =>
                        setSpeakerB((prev) => ({ ...prev, style: e.target.value }))
                      }
                      placeholder="Delivery style..."
                      className="w-full text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-700"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      Dialogue Lines
                    </span>
                    <button
                      type="button"
                      onClick={addDialogueLine}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Line</span>
                    </button>
                  </div>

                  {dialogueLines.map((line) => (
                    <div
                      key={line.id}
                      className="flex items-start gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setDialogueLines((prev) =>
                            prev.map((item) =>
                              item.id === line.id
                                ? {
                                    ...item,
                                    speaker: item.speaker === "A" ? "B" : "A",
                                  }
                                : item
                            )
                          )
                        }
                        className={`px-3 py-2.5 text-xs font-semibold rounded-lg border min-w-[84px] text-center shrink-0 transition-colors cursor-pointer ${
                          line.speaker === "A"
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-blue-50 text-blue-800 border-blue-200"
                        }`}
                      >
                        {line.speaker === "A" ? speakerA.name : speakerB.name}
                      </button>
                      <textarea
                        rows={2}
                        value={line.text}
                        onChange={(e) =>
                          setDialogueLines((prev) =>
                            prev.map((item) =>
                              item.id === line.id
                                ? { ...item, text: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="បញ្ចូលប្រយោគសន្ទនាខ្មែរ..."
                        className="flex-1 font-khmer text-[15px] leading-[1.7] bg-slate-50/70 border border-slate-200 rounded-lg px-3.5 py-2 text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                      />
                      <button
                        type="button"
                        disabled={dialogueLines.length <= 1}
                        onClick={() =>
                          setDialogueLines((prev) =>
                            prev.filter((item) => item.id !== line.id)
                          )
                        }
                        aria-label="Remove dialogue line"
                        className="p-2.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Voice & Delivery Settings (Single-Speaker) */}
            {speakerMode === "single" ? (
              <div className="border-t border-slate-200 pt-5 mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div>
                    <label
                      htmlFor="base-voice-select"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Base Voice
                    </label>
                    <select
                      id="base-voice-select"
                      value={voiceName}
                      onChange={(e) => {
                        setVoiceName(e.target.value as PrebuiltVoice);
                        setActivePresetId("");
                      }}
                      className="w-full text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2.5 text-slate-900 focus:outline-none focus:border-blue-600 cursor-pointer"
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} — {v.timbre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="engine-select"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Speech Engine
                    </label>
                    <select
                      id="engine-select"
                      value={ttsModel}
                      onChange={(e) => setTtsModel(e.target.value as TtsModel)}
                      className="w-full text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2.5 text-slate-900 focus:outline-none focus:border-blue-600 cursor-pointer"
                    >
                      <option value="gemini-3.8-flash-lite-tts">
                        High-Throughput Reader (Recommended)
                      </option>
                      <option value="gemini-3.8-flash-tts">
                        Expressive Voice Design
                      </option>
                    </select>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1.5">
                      Speaking Pace
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                      {(["slow", "natural", "brisk"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setPace(opt)}
                          className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                            pace === opt
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1.5">
                      WAV Sample Rate
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                      {([24000, 48000] as const).map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setSampleRate(rate)}
                          className={`py-1.5 text-xs font-mono-tabular font-medium rounded-md transition-colors cursor-pointer ${
                            sampleRate === rate
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {rate === 48000 ? "48 kHz" : "24 kHz"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
                    <div>
                      <span className="block text-xs font-medium text-slate-900">
                        Studio Mic Mastering
                      </span>
                      <span className="text-xs text-slate-500">
                        Warm close-mic EQ, Khmer diction clarity &amp; broadcast leveling
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={studioEnhance}
                      aria-label="Toggle Studio Mic Mastering"
                      onClick={() => setStudioEnhance((prev) => !prev)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                        studioEnhance ? "bg-blue-600" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          studioEnhance ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900">
                        <Lock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>Consistent Speed &amp; Style Lock</span>
                      </span>
                      <span className="block text-xs text-slate-500">
                        Fixes seed, locks engine &amp; steadies cadence across scripts
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {consistencyLock && (
                        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md px-2 py-1">
                          <label
                            htmlFor="voice-seed-input"
                            className="text-[11px] text-slate-500 font-medium"
                          >
                            Seed
                          </label>
                          <input
                            id="voice-seed-input"
                            type="number"
                            min={0}
                            max={2147483647}
                            value={voiceSeed}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              if (Number.isFinite(next) && next >= 0) {
                                setVoiceSeed(Math.floor(next));
                              }
                            }}
                            className="w-16 text-xs font-mono-tabular text-slate-900 bg-transparent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setVoiceSeed(Math.floor(1000 + Math.random() * 9000))
                            }
                            title="Generate a new voice seed"
                            aria-label="Generate a new voice seed"
                            className="text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={consistencyLock}
                        aria-label="Toggle Consistent Speed and Style Lock"
                        onClick={() => setConsistencyLock((prev) => !prev)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                          consistencyLock ? "bg-blue-600" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            consistencyLock ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="style-direction-input"
                      className="text-xs font-medium text-slate-700"
                    >
                      Voice Style Direction
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const activeSample =
                          BUILT_IN_REFERENCES.find(
                            (s) => s.id === activeBuiltInId
                          ) ?? BUILT_IN_REFERENCES[0];
                        setStylePrompt(activeSample.analysis.stylePrompt);
                        setVoiceName(
                          activeSample.analysis.recommendedBaseVoice
                        );
                        setActivePresetId(activeSample.presetId);
                      }}
                      className="text-xs text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                    >
                      Reset to reference match
                    </button>
                  </div>
                  <textarea
                    id="style-direction-input"
                    rows={2}
                    value={stylePrompt}
                    onChange={(e) => setStylePrompt(e.target.value)}
                    placeholder="Describe tone, warmth, pacing, and Khmer storytelling style..."
                    className="w-full text-xs leading-relaxed text-slate-800 bg-slate-50/70 border border-slate-200 rounded-lg px-3 py-2.5 focus:outline-none focus:border-blue-600 focus:bg-white transition-colors"
                  />
                </div>
              </div>
            ) : (
              <div className="border-t border-slate-200 pt-5 mt-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <span className="block text-xs font-medium text-slate-700">
                      WAV Sample Rate
                    </span>
                    <span className="text-xs text-slate-500">
                      Choose 24 kHz standard or 48 kHz broadcast WAV output.
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg w-44 shrink-0">
                    {([24000, 48000] as const).map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setSampleRate(rate)}
                        className={`py-1.5 text-xs font-mono-tabular font-medium rounded-md transition-colors cursor-pointer ${
                          sampleRate === rate
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {rate === 48000 ? "48 kHz" : "24 kHz"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
                    <div>
                      <span className="block text-xs font-medium text-slate-900">
                        Studio Mic Mastering
                      </span>
                      <span className="text-xs text-slate-500">
                        Warm close-mic EQ, Khmer diction clarity &amp; broadcast leveling
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={studioEnhance}
                      aria-label="Toggle Studio Mic Mastering"
                      onClick={() => setStudioEnhance((prev) => !prev)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                        studioEnhance ? "bg-blue-600" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          studioEnhance ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900">
                        <Lock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>Consistent Speed &amp; Style Lock</span>
                      </span>
                      <span className="block text-xs text-slate-500">
                        Fixes seed &amp; steadies cadence across dialogue lines
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {consistencyLock && (
                        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md px-2 py-1">
                          <label
                            htmlFor="dual-voice-seed-input"
                            className="text-[11px] text-slate-500 font-medium"
                          >
                            Seed
                          </label>
                          <input
                            id="dual-voice-seed-input"
                            type="number"
                            min={0}
                            max={2147483647}
                            value={voiceSeed}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              if (Number.isFinite(next) && next >= 0) {
                                setVoiceSeed(Math.floor(next));
                              }
                            }}
                            className="w-16 text-xs font-mono-tabular text-slate-900 bg-transparent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setVoiceSeed(Math.floor(1000 + Math.random() * 9000))
                            }
                            title="Generate a new voice seed"
                            aria-label="Generate a new voice seed"
                            className="text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={consistencyLock}
                        aria-label="Toggle Consistent Speed and Style Lock"
                        onClick={() => setConsistencyLock((prev) => !prev)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                          consistencyLock ? "bg-blue-600" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            consistencyLock ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Generate Action & Error Feedback */}
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs text-slate-500">
                Tip: Use Khmer Khan (<span className="font-khmer">។</span>) or{" "}
                <span className="font-mono-tabular">&lt;breath&gt;</span> cues for natural pauses.
              </p>

              <button
                type="button"
                onClick={handleGenerateSpeech}
                disabled={isGenerating}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <Volume2 className="w-4 h-4" />
                <span>
                  {isGenerating ? "Generating Khmer Audio..." : "Generate Khmer Voice"}
                </span>
              </button>
            </div>

            {generateError && (
              <div className="mt-4 p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                {generateError}
              </div>
            )}

            {/* Active Output Waveform Player */}
            <WaveformPlayer
              take={activeTake}
              isGenerating={isGenerating}
              selectedSampleRate={sampleRate}
              onCompareReference={() =>
                setIsReferencePlaying((prev) => !prev)
              }
              isReferencePlaying={isReferencePlaying}
            />
          </section>
        </div>

        {/* Saved Takes Library */}
        <TakesLibrary
          takes={savedTakes}
          activeTakeId={activeTake?.id ?? null}
          onLoadTakeToEditor={handleLoadTakeToEditor}
          onDeleteTake={handleDeleteTake}
        />
      </main>
    </div>
  );
}
