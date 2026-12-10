import { useMemo, useRef, useState } from "react";
import { Download, Pause, Play, RotateCcw, Search, Trash2 } from "lucide-react";
import { formatDuration, triggerWavDownload } from "../lib/audioStore";
import type { GeneratedTake } from "../types/voice";

interface TakesLibraryProps {
  takes: GeneratedTake[];
  activeTakeId: string | null;
  onLoadTakeToEditor: (take: GeneratedTake) => void;
  onDeleteTake: (id: string) => void;
}

export function TakesLibrary({
  takes,
  activeTakeId,
  onLoadTakeToEditor,
  onDeleteTake,
}: TakesLibraryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [playingTakeId, setPlayingTakeId] = useState<string | null>(null);
  const [loadedTakeId, setLoadedTakeId] = useState<string | null>(null);
  const [takePositions, setTakePositions] = useState<Record<string, number>>({});
  const [takeDurations, setTakeDurations] = useState<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedTakeIdRef = useRef<string | null>(null);
  const pendingSeekRef = useRef<number | null>(null);

  const filteredTakes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return takes;
    return takes.filter(
      (t) =>
        t.fullText.toLowerCase().includes(q) ||
        t.voiceName.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q)
    );
  }, [takes, searchQuery]);

  const togglePlayRow = (take: GeneratedTake) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playingTakeId === take.id) {
      audio.pause();
      setPlayingTakeId(null);
      return;
    }

    const savedPos = takePositions[take.id] ?? 0;

    if (loadedTakeIdRef.current === take.id && audio.src) {
      if (Math.abs(audio.currentTime - savedPos) > 0.15) {
        audio.currentTime = savedPos;
      }
      audio.play().catch(() => setPlayingTakeId(null));
      setPlayingTakeId(take.id);
      return;
    }

    loadedTakeIdRef.current = take.id;
    setLoadedTakeId(take.id);
    pendingSeekRef.current = savedPos > 0 ? savedPos : null;
    audio.src = take.audioUrl;
    audio.play().catch(() => setPlayingTakeId(null));
    setPlayingTakeId(take.id);
  };

  const handleSeekTake = (take: GeneratedTake, nextTime: number) => {
    const duration = takeDurations[take.id] ?? take.durationSec;
    const clamped = Math.max(0, Math.min(duration || 0, nextTime));
    setTakePositions((prev) => ({ ...prev, [take.id]: clamped }));

    const audio = audioRef.current;
    if (audio && loadedTakeIdRef.current === take.id) {
      if (audio.readyState >= 1) {
        audio.currentTime = clamped;
        pendingSeekRef.current = null;
      } else {
        pendingSeekRef.current = clamped;
      }
    }
  };

  return (
    <section
      id="saved-takes"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <audio
        ref={audioRef}
        onLoadedMetadata={() => {
          const audio = audioRef.current;
          const activeId = loadedTakeIdRef.current;
          if (!audio || !activeId) return;

          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setTakeDurations((prev) => ({ ...prev, [activeId]: audio.duration }));
          }

          if (pendingSeekRef.current !== null) {
            const target = Math.min(
              pendingSeekRef.current,
              Number.isFinite(audio.duration) ? audio.duration : pendingSeekRef.current
            );
            audio.currentTime = target;
            pendingSeekRef.current = null;
          }
        }}
        onTimeUpdate={() => {
          const audio = audioRef.current;
          const activeId = loadedTakeIdRef.current;
          if (!audio || !activeId) return;
          setTakePositions((prev) => ({ ...prev, [activeId]: audio.currentTime }));
        }}
        onEnded={() => {
          const activeId = loadedTakeIdRef.current;
          setPlayingTakeId(null);
          if (activeId) {
            setTakePositions((prev) => ({ ...prev, [activeId]: 0 }));
          }
        }}
        onPause={() => {
          if (audioRef.current?.ended) setPlayingTakeId(null);
        }}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Saved Voiceover Takes
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generated Khmer audio stored locally in your browser for playback and export.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by script or voice..."
            aria-label="Filter saved voiceover takes"
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white transition-colors"
          />
        </div>
      </div>

      {takes.length === 0 ? (
        <div className="border border-dashed border-slate-200 rounded-xl py-10 px-6 text-center">
          <p className="text-sm font-medium text-slate-700">
            No saved Khmer voiceovers yet
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Generate a narration above and your audio takes will appear here with instant playback and WAV export.
          </p>
        </div>
      ) : filteredTakes.length === 0 ? (
        <div className="border border-slate-200 rounded-xl py-8 px-6 text-center">
          <p className="text-sm text-slate-600">
            No takes match "{searchQuery}".
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
          {filteredTakes.map((take) => {
            const isPlaying = playingTakeId === take.id;
            const isLoaded = loadedTakeId === take.id;
            const isActive = activeTakeId === take.id;
            const totalSec = takeDurations[take.id] ?? take.durationSec;
            const currentSec = takePositions[take.id] ?? 0;
            const progressPct =
              totalSec > 0 ? Math.min(100, (currentSec / totalSec) * 100) : 0;
            const dateLabel = new Date(take.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={take.id}
                className={`flex flex-col md:flex-row md:items-center justify-between gap-4 px-4 py-3.5 transition-colors ${
                  isActive ? "bg-blue-50/40" : "bg-white hover:bg-slate-50/80"
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => togglePlayRow(take)}
                    aria-label={isPlaying ? "Pause take" : "Play take"}
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                      isPlaying
                        ? "bg-blue-600 border-blue-600 text-white hover:bg-blue-700"
                        : "border-slate-200 bg-white hover:border-slate-300 text-slate-900"
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 ml-0.5" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p className="font-khmer text-sm text-slate-900 truncate leading-relaxed">
                      {take.textPreview}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                      <span className="font-medium text-slate-700">
                        {take.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{take.voiceName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {take.sampleRate === 48000 ? "48 kHz" : "24 kHz"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{dateLabel}</span>
                    </div>

                    {/* Interactive Audio Timeline Scrubber */}
                    <div className="flex items-center gap-3 mt-2">
                      <div className="group relative flex-1 h-5 flex items-center">
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              isPlaying || isLoaded || currentSec > 0
                                ? "bg-blue-600"
                                : "bg-slate-400"
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <div
                          aria-hidden="true"
                          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-blue-600 border-2 border-white shadow-sm transition-opacity ${
                            isPlaying || currentSec > 0
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100"
                          }`}
                          style={{ left: `${progressPct}%` }}
                        />
                        <input
                          type="range"
                          min={0}
                          max={totalSec > 0 ? totalSec : 1}
                          step={0.05}
                          value={Math.min(currentSec, totalSec > 0 ? totalSec : 1)}
                          aria-label={`Seek timeline for ${take.title}`}
                          onChange={(e) =>
                            handleSeekTake(take, Number(e.target.value))
                          }
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </div>

                      <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0 whitespace-nowrap">
                        {formatDuration(currentSec)} / {formatDuration(totalSec)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadTakeToEditor(take)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Load</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerWavDownload(
                        take.audioBuffer,
                        `kamvox-khmer-${take.id.slice(0, 6)}.wav`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>WAV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (loadedTakeIdRef.current === take.id && audioRef.current) {
                        audioRef.current.pause();
                        audioRef.current.removeAttribute("src");
                        loadedTakeIdRef.current = null;
                        setLoadedTakeId(null);
                        setPlayingTakeId(null);
                      }
                      onDeleteTake(take.id);
                    }}
                    aria-label="Delete take"
                    className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
