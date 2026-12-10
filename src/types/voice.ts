export type PrebuiltVoice = "Charon" | "Fenrir" | "Puck" | "Kore" | "Zephyr";

export type TtsModel = "gemini-3.8-flash-tts" | "gemini-3.8-flash-lite-tts";

export type SpeakingPace = "slow" | "natural" | "brisk";

export type SpeakerMode = "single" | "dual";

export type SampleRateOption = 24000 | 48000;

export interface VoiceAnalysis {
  transcript: string;
  tone: string;
  pacing: string;
  articulation: string;
  summary: string;
  recommendedBaseVoice: PrebuiltVoice;
  stylePrompt: string;
  sampleTestScript: string;
}

export type BuiltInReferenceId =
  | "kamvox-enhanced"
  | "kamvox"
  | "kdr-recap"
  | "ghost-ship";

export interface BuiltInReferenceSample {
  id: BuiltInReferenceId;
  label: string;
  fileName: string;
  mediaUrl: string;
  presetId: string;
  analysis: VoiceAnalysis;
}

export interface VoicePreset {
  id: string;
  name: string;
  role: string;
  genderLabel: string;
  voiceName: PrebuiltVoice;
  pace: SpeakingPace;
  stylePrompt: string;
}

export interface SampleScript {
  id: string;
  title: string;
  category: string;
  text: string;
}

export interface DialogueLine {
  id: string;
  speaker: "A" | "B";
  text: string;
}

export interface SpeakerConfig {
  name: string;
  voiceName: PrebuiltVoice;
  style: string;
}

export interface GeneratedTakeMeta {
  id: string;
  title: string;
  textPreview: string;
  fullText: string;
  speakerMode: SpeakerMode;
  voiceName: string;
  model: TtsModel;
  stylePrompt: string;
  sampleRate?: SampleRateOption;
  studioEnhanced?: boolean;
  consistencyLock?: boolean;
  seed?: number;
  durationSec: number;
  createdAt: number;
}

export interface GeneratedTake extends GeneratedTakeMeta {
  audioUrl: string;
  audioBuffer: ArrayBuffer;
}
