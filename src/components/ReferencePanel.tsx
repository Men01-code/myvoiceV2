import { useEffect, useRef, useState } from "react";
import {
  Check,
  FileAudio,
  Pause,
  Play,
  RefreshCw,
  Upload,
  Wand2,
} from "lucide-react";
import { formatDuration } from "../lib/audioStore";
import type {
  BuiltInReferenceId,
  BuiltInReferenceSample,
  VoiceAnalysis,
  VoicePreset,
} from "../types/voice";

interface ReferencePanelProps {
  builtInReferences: BuiltInReferenceSample[];
  activeBuiltInId: BuiltInReferenceId;
  onSelectBuiltInReference: (sample: BuiltInReferenceSample) => void;
  referenceMediaUrl: string;
  referenceFileName: string;
  isCustomReference: boolean;
  analysis: VoiceAnalysis;
  isAnalyzing: boolean;
  analyzeError: string | null;
  isReferencePlaying: boolean;
  onSetReferencePlaying: (playing: boolean) => void;
  onUploadReference: (file: File) => void;
  onResetDefaultReference: () => void;
  onAnalyzeReference: () => void;
  onApplyAnalysisStyle: (useSampleText: boolean) => void;
  presets: VoicePreset[];
  activePresetId: string;
  onSelectPreset: (preset: VoicePreset) => void;
}

export function ReferencePanel({
  builtInReferences,
  activeBuiltInId,
  onSelectBuiltInReference,
  referenceMediaUrl,
  referenceFileName,
  isCustomReference,
  analysis,
  isAnalyzing,
  analyzeError,
  isReferencePlaying,
  onSetReferencePlaying,
  onUploadReference,
  onResetDefaultReference,
  onAnalyzeReference,
  onApplyAnalysisStyle,
  presets,
  activePresetId,
  onSelectPreset,
}: ReferencePanelProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [appliedFlash, setAppliedFlash] = useState(false);

  const isAudioOnly =
    /\.(wav|mp3|m4a|ogg|aac|flac)(\?|#|$)/i.test(referenceFileName) ||
    /\.(wav|mp3|m4a|ogg|aac|flac)(\?|#|$)/i.test(referenceMediaUrl);

  const getActiveMedia = (): HTMLMediaElement | null =>
    isAudioOnly ? audioRef.current : videoRef.current;

  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
  }, [referenceMediaUrl]);

  useEffect(() => {
    const media = isAudioOnly ? audioRef.current : videoRef.current;
    const other = isAudioOnly ? videoRef.current : audioRef.current;
    if (other) other.pause();
    if (!media) return;
    if (isReferencePlaying) {
      media.play().catch(() => onSetReferencePlaying(false));
    } else {
      media.pause();
    }
  }, [isReferencePlaying, isAudioOnly, referenceMediaUrl, onSetReferencePlaying]);

  const handleTogglePlay = () => {
    onSetReferencePlaying(!isReferencePlaying);
  };

  const handleApply = (withSample: boolean) => {
    onApplyAnalysisStyle(withSample);
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 1600);
  };

  const progressPct =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <aside className="flex flex-col gap-6">
      {/* Reference Voice Inspector */}
      <section
        id="reference-match"
        className="bg-white border border-slate-200 rounded-xl p-5"
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Reference Voice Match
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Listen to a sample and match its Khmer narration cadence.
            </p>
          </div>
          {isCustomReference && (
            <button
              type="button"
              onClick={onResetDefaultReference}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Use built-in
            </button>
          )}
        </div>

        {/* Built-in Reference Clips Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-3">
          {builtInReferences.map((sample) => {
            const isSelected = !isCustomReference && sample.id === activeBuiltInId;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectBuiltInReference(sample)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  isSelected
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {sample.label}
              </button>
            );
          })}
        </div>

        {/* Hidden HTML5 media backing the built-in or uploaded .wav / .mp4 file */}
        {isAudioOnly ? (
          <audio
            ref={audioRef}
            src={referenceMediaUrl}
            preload="metadata"
            className="hidden"
            onTimeUpdate={() => {
              if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
            }}
            onLoadedMetadata={() => {
              if (
                audioRef.current &&
                Number.isFinite(audioRef.current.duration)
              ) {
                setDuration(audioRef.current.duration);
              }
            }}
            onEnded={() => {
              onSetReferencePlaying(false);
              setCurrentTime(0);
            }}
          />
        ) : (
          <video
            ref={videoRef}
            src={referenceMediaUrl}
            preload="metadata"
            playsInline
            className="hidden"
            onTimeUpdate={() => {
              if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
            }}
            onLoadedMetadata={() => {
              if (
                videoRef.current &&
                Number.isFinite(videoRef.current.duration)
              ) {
                setDuration(videoRef.current.duration);
              }
            }}
            onEnded={() => {
              onSetReferencePlaying(false);
              setCurrentTime(0);
            }}
          />
        )}

        {/* Reference Audio Player Surface */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 mb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={
                isReferencePlaying
                  ? "Pause reference clip"
                  : "Play reference clip"
              }
              className="w-10 h-10 rounded-lg bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isReferencePlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileAudio className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="text-xs font-medium text-slate-800 truncate">
                    {referenceFileName}
                  </span>
                </div>
                <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                  {formatDuration(currentTime)} / {formatDuration(duration)}
                </span>
              </div>

              <div
                role="slider"
                tabIndex={0}
                aria-label="Reference audio timeline"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                onClick={(e) => {
                  const media = getActiveMedia();
                  if (!media || !duration) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(
                    0,
                    Math.min(1, (e.clientX - rect.left) / rect.width)
                  );
                  media.currentTime = ratio * duration;
                  setCurrentTime(media.currentTime);
                }}
                className="h-2 bg-slate-200 rounded-full overflow-hidden cursor-pointer"
              >
                <div
                  className="h-full bg-blue-600 transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-200/80">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadReference(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Clip</span>
            </button>
            <button
              type="button"
              onClick={onAnalyzeReference}
              disabled={isAnalyzing}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isAnalyzing ? "animate-spin" : ""}`}
              />
              <span>{isAnalyzing ? "Analyzing..." : "Analyze Style"}</span>
            </button>
          </div>
        </div>

        {analyzeError && (
          <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {analyzeError}
          </div>
        )}

        {/* Extracted Voice Profile */}
        <div className="space-y-2.5 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-slate-500 shrink-0">Tone</span>
            <span className="text-slate-900 font-medium text-right">
              {analysis.tone}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-slate-500 shrink-0">Pacing</span>
            <span className="text-slate-800 text-right">{analysis.pacing}</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-slate-500 shrink-0">Base Voice</span>
            <span className="text-slate-900 font-medium text-right">
              {analysis.recommendedBaseVoice}
            </span>
          </div>

          <div className="pt-2.5 border-t border-slate-100">
            <p className="text-slate-500 mb-1">Detected Khmer Transcript</p>
            <p className="font-khmer text-slate-700 leading-[1.75] text-[13px] line-clamp-4">
              {analysis.transcript}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-4 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => handleApply(false)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {appliedFlash ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Applied</span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                <span>Match This Voice</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleApply(true)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load Test Line
          </button>
        </div>
      </section>

      {/* Curated Khmer Voice Presets */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Khmer Voice Personas
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ready-tuned Khmer delivery profiles for narration and reading.
          </p>
        </div>

        <div className="space-y-2">
          {presets.map((preset) => {
            const isSelected = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? "bg-blue-50/70 border-blue-600/40"
                    : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {preset.name}
                  </span>
                  <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                    {preset.voiceName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                  <span>{preset.role}</span>
                  <span aria-hidden="true">·</span>
                  <span>{preset.genderLabel}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
