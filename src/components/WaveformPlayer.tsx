import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Play, Volume2 } from "lucide-react";
import {
  computeWavPeaks,
  formatDuration,
  timeStretchWavBuffer,
  triggerWavDownload,
} from "../lib/audioStore";
import type { GeneratedTake, SampleRateOption } from "../types/voice";

interface WaveformPlayerProps {
  take: GeneratedTake | null;
  isGenerating: boolean;
  selectedSampleRate: SampleRateOption;
  onCompareReference: () => void;
  isReferencePlaying: boolean;
}

const SPEED_OPTIONS = [0.85, 0.9, 0.95, 1.0, 1.05, 1.1, 1.15] as const;

export function WaveformPlayer({
  take,
  isGenerating,
  selectedSampleRate,
  onCompareReference,
  isReferencePlaying,
}: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);

  const peaks = useMemo(() => {
    if (!take?.audioBuffer) return [];
    return computeWavPeaks(take.audioBuffer, 68);
  }, [take]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(take?.durationSec ?? 0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.preservesPitch = true;
    }
  }, [take?.id, take?.durationSec]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.preservesPitch = true;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (isReferencePlaying && isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [isReferencePlaying, isPlaying]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    audio.currentTime = clamped * duration;
    setCurrentTime(audio.currentTime);
  };

  if (isGenerating) {
    return (
      <div className="border-t border-slate-200 pt-5 mt-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center">
              <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">
                Synthesizing Khmer narration
              </p>
              <p className="text-xs text-slate-500">
                Rendering {selectedSampleRate === 48000 ? "48 kHz" : "24 kHz"} studio WAV audio from your script
              </p>
            </div>
          </div>
          <span className="font-mono-tabular text-xs text-slate-400">
            Generating...
          </span>
        </div>
      </div>
    );
  }

  if (!take) {
    return (
      <div className="border-t border-slate-200 pt-5 mt-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 text-slate-500">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-700">
                Ready to synthesize
              </p>
              <p className="text-xs text-slate-500">
                Write or paste Khmer text above, then generate a natural voiceover take.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="border-t border-slate-200 pt-5 mt-5">
      <audio
        ref={audioRef}
        src={take.audioUrl}
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="font-semibold text-slate-900">{take.title}</span>
          <span aria-hidden="true">·</span>
          <span>{take.voiceName}</span>
          <span aria-hidden="true">·</span>
          <span>
            {take.model === "gemini-3.8-flash-tts"
              ? "Voice Design"
              : "Fast Standard"}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {take.sampleRate === 48000 ? "48 kHz WAV" : "24 kHz WAV"}
          </span>
          {take.studioEnhanced && (
            <>
              <span aria-hidden="true">·</span>
              <span>Studio Mastered</span>
            </>
          )}
          {take.consistencyLock && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                Locked{typeof take.seed === "number" ? ` #${take.seed}` : ""}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCompareReference}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              isReferencePlaying
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            {isReferencePlaying ? "Stop Reference" : "Compare Reference"}
          </button>

          <select
            aria-label="Playback and export speed"
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            title="Adjust playback and WAV export speed (preserves pitch)"
            className="px-2.5 py-1.5 text-xs font-mono-tabular font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {SPEED_OPTIONS.map((rate) => (
              <option key={rate} value={rate}>
                {rate.toFixed(2).replace(/0$/, "")}x
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              const exportBuffer =
                Math.abs(playbackRate - 1.0) >= 0.01
                  ? timeStretchWavBuffer(take.audioBuffer, playbackRate)
                  : take.audioBuffer;
              const speedTag =
                Math.abs(playbackRate - 1.0) >= 0.01
                  ? `-${playbackRate.toFixed(2)}x`
                  : "";
              triggerWavDownload(
                exportBuffer,
                `kamvox-khmer-${take.voiceName.toLowerCase()}-${take.id.slice(0, 6)}${speedTag}.wav`
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {Math.abs(playbackRate - 1.0) >= 0.01
                ? `Download ${playbackRate.toFixed(2).replace(/0$/, "")}x WAV`
                : "Download WAV"}
            </span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? "Pause generated audio" : "Play generated audio"}
          className="w-11 h-11 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </button>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Audio playback progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") handleSeek(progress + 0.05);
            if (e.key === "ArrowLeft") handleSeek(progress - 0.05);
          }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            handleSeek(ratio);
          }}
          className="flex-1 h-10 flex items-center gap-[3px] cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
        >
          {peaks.map((peak, index) => {
            const barProgress = (index + 0.5) / peaks.length;
            const isActive = barProgress <= progress;
            return (
              <div
                key={index}
                className={`flex-1 rounded-sm transition-colors ${
                  isActive ? "bg-blue-600" : "bg-slate-300"
                }`}
                style={{
                  height: `${Math.max(18, Math.round(peak * 100))}%`,
                }}
              />
            );
          })}
        </div>

        <div className="font-mono-tabular text-xs text-slate-600 shrink-0 text-right min-w-[84px]">
          <span>{formatDuration(currentTime)}</span>
          <span className="text-slate-400"> / </span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>
    </div>
  );
}
