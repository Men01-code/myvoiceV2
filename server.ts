import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const VALID_VOICES = ["Puck", "Charon", "Kore", "Fenrir", "Zephyr"] as const;
type PrebuiltVoice = (typeof VALID_VOICES)[number];

const VALID_TTS_MODELS = [
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
] as const;
type TtsModel = (typeof VALID_TTS_MODELS)[number];

let cachedKey: string | undefined;
let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;

function getClients(): { ai: GoogleGenAI; ttsAi: GoogleGenAI } {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!cachedAi || !cachedTtsAi || cachedKey !== apiKey) {
    const commonHeaders = { "User-Agent": "aistudio-build" };
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: commonHeaders },
    });
    // speechMetadata and speechConfig require v1beta on SDK >= 3.0.0
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: commonHeaders },
    });
  }
  return { ai: cachedAi, ttsAi: cachedTtsAi };
}

// In-memory LRU cache (max 40 entries) so regenerating or switching 24kHz/48kHz saves API quota
const ttsChunkCache = new Map<string, Buffer>();
function setTtsCache(key: string, buf: Buffer) {
  if (ttsChunkCache.has(key)) {
    ttsChunkCache.delete(key);
  } else if (ttsChunkCache.size >= 40) {
    const oldestKey = ttsChunkCache.keys().next().value;
    if (oldestKey) ttsChunkCache.delete(oldestKey);
  }
  ttsChunkCache.set(key, buf);
}

function isValidVoice(value: unknown): value is PrebuiltVoice {
  return typeof value === "string" && (VALID_VOICES as readonly string[]).includes(value);
}

function isValidTtsModel(value: unknown): value is TtsModel {
  return (
    typeof value === "string" &&
    (VALID_TTS_MODELS as readonly string[]).includes(value)
  );
}

function splitKhmerScript(text: string, maxChars = 900): string[] {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return [cleaned];
  }

  const paragraphs = cleaned
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      if (current && current.length + para.length + 1 > maxChars) {
        chunks.push(current.trim());
        current = para;
      } else {
        current = current ? `${current}\n${para}` : para;
      }
      continue;
    }

    // Split long paragraphs on Khmer Khan (។) or standard sentence boundaries
    const sentences = para
      .split(/(?<=[។.!?])\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      if (sentence.length > maxChars) {
        if (current) {
          chunks.push(current.trim());
          current = "";
        }
        // Hard wrap extremely long unbroken clauses
        for (let i = 0; i < sentence.length; i += maxChars) {
          chunks.push(sentence.slice(i, i + maxChars));
        }
        continue;
      }

      if (current && current.length + sentence.length + 1 > maxChars) {
        chunks.push(current.trim());
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

interface ParsedWav {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcmData: Buffer;
}

function parseWavBuffer(buf: Buffer): ParsedWav {
  if (
    buf.length < 44 ||
    buf.toString("ascii", 0, 4) !== "RIFF" ||
    buf.toString("ascii", 8, 12) !== "WAVE"
  ) {
    // Treat as raw 24kHz 16-bit mono PCM fallback
    return {
      sampleRate: 24000,
      numChannels: 1,
      bitsPerSample: 16,
      pcmData: buf,
    };
  }

  let offset = 12;
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let pcmData: Buffer = Buffer.alloc(0);

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString("ascii", offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(dataStart + chunkSize, buf.length);

    if (chunkId === "fmt " && chunkSize >= 16) {
      numChannels = buf.readUInt16LE(dataStart + 2);
      sampleRate = buf.readUInt32LE(dataStart + 4);
      bitsPerSample = buf.readUInt16LE(dataStart + 14);
    } else if (chunkId === "data") {
      pcmData = buf.subarray(dataStart, dataEnd);
      break;
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  return { sampleRate, numChannels, bitsPerSample, pcmData };
}

function upsamplePcm24kTo48k(pcmBuffer: Buffer): Buffer {
  const sampleCount = Math.floor(pcmBuffer.length / 2);
  if (sampleCount < 2) return pcmBuffer;

  const outBuffer = Buffer.alloc(sampleCount * 4);
  const getSample = (idx: number): number => {
    const clamped = Math.max(0, Math.min(sampleCount - 1, idx));
    return pcmBuffer.readInt16LE(clamped * 2);
  };

  for (let i = 0; i < sampleCount; i++) {
    const s1 = getSample(i);
    outBuffer.writeInt16LE(s1, i * 4);

    // 4-tap Catmull-Rom midpoint interpolation: (-p0 + 9*p1 + 9*p2 - p3) / 16
    const p0 = getSample(i - 1);
    const p1 = s1;
    const p2 = getSample(i + 1);
    const p3 = getSample(i + 2);
    const mid = Math.round((-p0 + 9 * p1 + 9 * p2 - p3) / 16);
    const clampedMid = Math.max(-32768, Math.min(32767, mid));
    outBuffer.writeInt16LE(clampedMid, i * 4 + 2);
  }

  return outBuffer;
}

interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function makeHighPassCoeffs(freq: number, sampleRate: number, q = 0.7071): BiquadCoeffs {
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cosW0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: ((1 + cosW0) / 2) / a0,
    b1: -(1 + cosW0) / a0,
    b2: ((1 + cosW0) / 2) / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha) / a0,
  };
}

function makeLowShelfCoeffs(freq: number, sampleRate: number, gainDb: number, slope = 0.85): BiquadCoeffs {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = (sinW0 / 2) * Math.sqrt((A + 1 / A) * (1 / slope - 1) + 2);
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
  const a0 = (A + 1) + (A - 1) * cosW0 + twoSqrtAAlpha;
  return {
    b0: (A * ((A + 1) - (A - 1) * cosW0 + twoSqrtAAlpha)) / a0,
    b1: (2 * A * ((A - 1) - (A + 1) * cosW0)) / a0,
    b2: (A * ((A + 1) - (A - 1) * cosW0 - twoSqrtAAlpha)) / a0,
    a1: (-2 * ((A - 1) + (A + 1) * cosW0)) / a0,
    a2: ((A + 1) + (A - 1) * cosW0 - twoSqrtAAlpha) / a0,
  };
}

function makeHighShelfCoeffs(freq: number, sampleRate: number, gainDb: number, slope = 0.8): BiquadCoeffs {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = (sinW0 / 2) * Math.sqrt((A + 1 / A) * (1 / slope - 1) + 2);
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
  const a0 = (A + 1) - (A - 1) * cosW0 + twoSqrtAAlpha;
  return {
    b0: (A * ((A + 1) + (A - 1) * cosW0 + twoSqrtAAlpha)) / a0,
    b1: (-2 * A * ((A - 1) + (A + 1) * cosW0)) / a0,
    b2: (A * ((A + 1) + (A - 1) * cosW0 - twoSqrtAAlpha)) / a0,
    a1: (2 * ((A - 1) - (A + 1) * cosW0)) / a0,
    a2: ((A + 1) - (A - 1) * cosW0 - twoSqrtAAlpha) / a0,
  };
}

function makePeakingCoeffs(freq: number, sampleRate: number, gainDb: number, q = 1.15): BiquadCoeffs {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cosW0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha / A;
  return {
    b0: (1 + alpha * A) / a0,
    b1: (-2 * cosW0) / a0,
    b2: (1 - alpha * A) / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha / A) / a0,
  };
}

function applyBiquadInPlace(samples: Float32Array, c: BiquadCoeffs) {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    samples[i] = y0;
  }
}

export function enhanceStudioVoice(pcmBuffer: Buffer, sampleRate: number): Buffer {
  const sampleCount = Math.floor(pcmBuffer.length / 2);
  if (sampleCount < 16) return pcmBuffer;

  const samples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = pcmBuffer.readInt16LE(i * 2) / 32768;
  }

  // Close-mic studio voice chain: sub-rumble cut, warm chest shelf, clear presence, silky top
  applyBiquadInPlace(samples, makeHighPassCoeffs(75, sampleRate, 0.7071));
  applyBiquadInPlace(samples, makeLowShelfCoeffs(165, sampleRate, 2.6, 0.85));
  applyBiquadInPlace(samples, makePeakingCoeffs(3100, sampleRate, 1.9, 1.15));
  applyBiquadInPlace(samples, makeHighShelfCoeffs(7200, sampleRate, -1.0, 0.8));

  // Gentle envelope follower compressor + broadcast loudness normalization
  const attack = Math.exp(-1 / (sampleRate * 0.008));
  const release = Math.exp(-1 / (sampleRate * 0.14));
  const threshold = 0.28;
  const ratio = 2.4;
  let env = 0;
  let sumSq = 0;

  for (let i = 0; i < sampleCount; i++) {
    const absVal = Math.abs(samples[i]);
    env = absVal > env ? attack * env + (1 - attack) * absVal : release * env + (1 - release) * absVal;
    if (env > threshold) {
      const target = threshold + (env - threshold) / ratio;
      const gain = target / env;
      samples[i] *= gain;
    }
    sumSq += samples[i] * samples[i];
  }

  const rms = Math.sqrt(sumSq / sampleCount);
  const targetRms = 0.185;
  const makeup = rms > 0.005 ? Math.min(2.2, Math.max(0.8, targetRms / rms)) : 1;

  let peak = 0;
  for (let i = 0; i < sampleCount; i++) {
    // Soft-knee saturation prevents harsh digital clipping while keeping fullness
    const driven = samples[i] * makeup;
    const saturated = Math.abs(driven) > 0.78 ? Math.tanh(driven * 1.15) / Math.tanh(1.15) : driven;
    samples[i] = saturated;
    const absS = Math.abs(saturated);
    if (absS > peak) peak = absS;
  }

  const ceilingScale = peak > 0.89 ? 0.89 / peak : 1;
  const out = Buffer.alloc(sampleCount * 2);
  for (let i = 0; i < sampleCount; i++) {
    const scaled = Math.max(-1, Math.min(1, samples[i] * ceilingScale));
    out.writeInt16LE(Math.round(scaled * 32767), i * 2);
  }
  return out;
}

export function prepareNaturalKhmerForTts(text: string, targetModel: TtsModel): string {
  let out = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();

  // Keep clean breathing room around English proper nouns / numbers inside Khmer sentences
  out = out.replace(/([\u1780-\u17FF])([A-Za-z0-9])/g, "$1 $2");
  out = out.replace(/([A-Za-z0-9])([\u1780-\u17FF])/g, "$1 $2");

  // Ensure Khmer Khan (។) always settles cleanly before the next sentence
  out = out.replace(/។(?=[^\s\n"'”»])/g, "។ ");

  // flash-lite-tts reads bracketed burst cues inconsistently; map them to clean natural pauses
  if (targetModel === "gemini-3.8-flash-lite-tts") {
    out = out.replace(/<\s*(breath|pause|sigh)\s*>/gi, ", ");
  }

  return out.replace(/[ \t]{2,}/g, " ").trim();
}

function mergeWavBuffers(
  wavBuffers: Buffer[],
  targetSampleRate: 24000 | 48000 = 24000,
  applyStudioEnhance = true
): { wav: Buffer; durationSec: number; sampleRate: number } {
  if (wavBuffers.length === 0) {
    throw new Error("No audio buffers to merge.");
  }

  const parsed = wavBuffers.map(parseWavBuffer);
  const { sampleRate: sourceRate, numChannels, bitsPerSample } = parsed[0];
  let combinedPcm: Buffer = Buffer.concat(parsed.map((p) => p.pcmData));

  let finalSampleRate = sourceRate;

  if (
    targetSampleRate === 48000 &&
    sourceRate === 24000 &&
    numChannels === 1 &&
    bitsPerSample === 16
  ) {
    combinedPcm = upsamplePcm24kTo48k(combinedPcm);
    finalSampleRate = 48000;
  }

  if (applyStudioEnhance && numChannels === 1 && bitsPerSample === 16) {
    combinedPcm = enhanceStudioVoice(combinedPcm, finalSampleRate);
  }

  const byteRate = (finalSampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = combinedPcm.length;

  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(finalSampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataSize, 40);

  const durationSec = byteRate > 0 ? dataSize / byteRate : 0;
  return {
    wav: Buffer.concat([header, combinedPcm]),
    durationSec: Number(durationSec.toFixed(2)),
    sampleRate: finalSampleRate,
  };
}

function isRateLimitError(err: unknown): boolean {
  const anyErr = err as { status?: number; message?: string; error?: { message?: string; code?: number } };
  const status = anyErr?.status || anyErr?.error?.code;
  const rawMsg = anyErr?.error?.message || anyErr?.message || "";
  return status === 429 || rawMsg.includes("RESOURCE_EXHAUSTED");
}

function isDailyQuotaError(err: unknown): boolean {
  const anyErr = err as { message?: string; error?: { message?: string } };
  const rawMsg = anyErr?.error?.message || anyErr?.message || "";
  return (
    rawMsg.includes("PerDay") ||
    rawMsg.includes("per day") ||
    rawMsg.includes("RPD") ||
    rawMsg.includes("daily")
  );
}

async function withBackoffRetry<T>(fn: () => Promise<T>, delayMs = 1200): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isRateLimitError(err) && !isDailyQuotaError(err)) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return await fn();
    }
    throw err;
  }
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; message?: string; error?: { message?: string; code?: number } };
  const status = anyErr?.status || anyErr?.error?.code || 500;
  const rawMsg = anyErr?.error?.message || anyErr?.message || "Unexpected Gemini API error.";

  if (status === 429 || rawMsg.includes("RESOURCE_EXHAUSTED")) {
    console.warn("[Gemini Quota 429]", rawMsg.slice(0, 220));
    const isDaily = isDailyQuotaError({ message: rawMsg });
    const retryMatch = rawMsg.match(/retry in ([^\s.\n"]+)/i);
    const retryHint = retryMatch ? ` Resets in ${retryMatch[1]}.` : "";

    if (isDaily) {
      return {
        status: 429,
        message: `Free-tier daily TTS limit (10 requests/day per model) reached.${retryHint} To continue generating now, attach a billing-enabled API key (from a separate Google Cloud project) in Settings > Secrets.`,
      };
    }

    return {
      status: 429,
      message: `Gemini API rate limit reached.${retryHint} Wait a moment and try again, or select a billing-enabled API key in Settings > Secrets.`,
    };
  }

  console.error("[Gemini API Error]", status, rawMsg);

  if (status === 403 || rawMsg.includes("PERMISSION_DENIED") || rawMsg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "API key permission error. Please verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }

  return {
    status: typeof status === "number" && status >= 400 && status < 600 ? status : 500,
    message: rawMsg,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "30mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/tts/generate", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured. Check Settings > Secrets.",
      });
      return;
    }

    try {
      const {
        speakerMode = "single",
        text = "",
        model: rawModel,
        voiceName: rawVoice,
        style = "",
        pace = "natural",
        sampleRate: rawSampleRate = 24000,
        studioEnhance = true,
        consistencyLock = true,
        seed: rawSeed,
        speakerA,
        speakerB,
        dialogueLines,
      } = req.body ?? {};

      const applyStudioEnhance = studioEnhance !== false;
      const isConsistencyLocked = consistencyLock !== false;
      const parsedSeed =
        typeof rawSeed === "number" && Number.isFinite(rawSeed)
          ? Math.max(0, Math.min(2147483647, Math.floor(rawSeed)))
          : 4219;
      const effectiveSeed = isConsistencyLocked ? parsedSeed : undefined;

      const targetSampleRate: 24000 | 48000 =
        Number(rawSampleRate) === 48000 ? 48000 : 24000;

      const model: TtsModel = isValidTtsModel(rawModel)
        ? rawModel
        : "gemini-3.8-flash-lite-tts";

      const callTtsWithOptionalSeed = async (
        runCall: (seedToUse: number | undefined) => Promise<any>,
        seedToUse: number | undefined
      ) => {
        try {
          return await runCall(seedToUse);
        } catch (err: any) {
          const msg = String(err?.error?.message || err?.message || "");
          if (
            seedToUse !== undefined &&
            (err?.status === 400 || msg.includes("INVALID_ARGUMENT")) &&
            msg.toLowerCase().includes("seed")
          ) {
            return await runCall(undefined);
          }
          throw err;
        }
      };

      if (speakerMode === "dual") {
        if (!Array.isArray(dialogueLines) || dialogueLines.length === 0) {
          res.status(400).json({ error: "Please provide at least one dialogue line." });
          return;
        }

        const sAName = (speakerA?.name || "Host").trim() || "Host";
        const sBName = (speakerB?.name || "Guest").trim() || "Guest";
        const sAVoice: PrebuiltVoice = isValidVoice(speakerA?.voiceName)
          ? speakerA.voiceName
          : "Charon";
        const sBVoice: PrebuiltVoice = isValidVoice(speakerB?.voiceName)
          ? speakerB.voiceName
          : "Kore";
        const lockStyleSuffix = isConsistencyLocked
          ? " Keep a steady, consistent speaking speed and vocal energy throughout."
          : "";
        const sAStyle =
          ((speakerA?.style || "").trim() ||
            "Warm, expressive Khmer podcast host speaking natural conversational Khmer.") +
          lockStyleSuffix;
        const sBStyle =
          ((speakerB?.style || "").trim() ||
            "Curious, articulate Khmer co-host speaking natural conversational Khmer.") +
          lockStyleSuffix;

        const parts = dialogueLines
          .filter((l: { text?: string }) => typeof l?.text === "string" && l.text.trim().length > 0)
          .map((line: { speaker?: string; text: string }) => {
            const isA = line.speaker !== "B";
            const name = isA ? sAName : sBName;
            const lineStyle = isA ? sAStyle : sBStyle;
            return {
              text: `${name}: ${line.text.trim()}`,
              speechMetadata: {
                speaker: name,
                style: lineStyle,
              },
            };
          });

        if (parts.length === 0) {
          res.status(400).json({ error: "Dialogue lines cannot be empty." });
          return;
        }

        const { ttsAi } = getClients();
        const response = await callTtsWithOptionalSeed(
          (seedVal) =>
            ttsAi.models.generateContent({
              model: "gemini-3.8-flash-tts",
              contents: [{ role: "user", parts }],
              config: {
                ...(seedVal !== undefined ? { seed: seedVal } : {}),
                responseModalities: ["AUDIO"],
                speechConfig: {
                  multiSpeakerVoiceConfig: {
                    speakerVoiceConfigs: [
                      {
                        speaker: sAName,
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: sAVoice } },
                      },
                      {
                        speaker: sBName,
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: sBVoice } },
                      },
                    ],
                  },
                },
              },
            }),
          effectiveSeed
        );

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          res.status(502).json({
            error: "The speech model did not return audio data. Try shortening or adjusting your script.",
          });
          return;
        }

        const wavBuffer = Buffer.from(base64Audio, "base64");
        const { wav, durationSec, sampleRate } = mergeWavBuffers(
          [wavBuffer],
          targetSampleRate,
          applyStudioEnhance
        );

        res.json({
          audioBase64: wav.toString("base64"),
          mimeType: "audio/wav",
          durationSec,
          sampleRate,
          studioEnhanced: applyStudioEnhance,
          consistencyLock: isConsistencyLocked,
          seed: effectiveSeed,
          model: "gemini-3.8-flash-tts",
          voiceName: `${sAVoice} & ${sBVoice}`,
        });
        return;
      }

      // Single-speaker Khmer generation
      if (typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "Please enter Khmer text to read aloud." });
        return;
      }

      const voiceName: PrebuiltVoice = isValidVoice(rawVoice) ? rawVoice : "Charon";
      const paceCue =
        pace === "slow"
          ? "Speak at an unhurried, deliberate storytelling tempo (~120 WPM) with gentle breathing pauses between Khmer clauses."
          : pace === "brisk"
            ? "Speak at an energetic, crisp narration tempo (~160 WPM) while keeping Khmer syllables distinct."
            : "Speak at an unhurried conversational storytelling tempo (~140 WPM), keeping clauses smooth and unclipped with gentle half-beat pauses before English proper nouns.";

      const consistencyAnchor = isConsistencyLocked
        ? "Maintain a strictly uniform speaking speed, steady pitch baseline, and consistent narrator persona across every sentence—do not speed up on long clauses or shift into exaggerated acting regardless of script topic."
        : "";

      const baseStyle =
        typeof style === "string" && style.trim()
          ? style.trim()
          : "Warm close-mic male Khmer storyteller voice with podcast studio warmth, friendly opening pitch lift, natural conversational clause phrasing, and smooth, clear pronunciation of English names inside Khmer narration.";

      const fullStyle = [baseStyle, paceCue, consistencyAnchor]
        .filter(Boolean)
        .join(" ");
      const normalizedText = prepareNaturalKhmerForTts(text, model);
      const chunks = splitKhmerScript(normalizedText, 3500);
      const wavBuffers: Buffer[] = [];
      let usedModel: TtsModel = model;
      const { ttsAi } = getClients();

      for (let i = 0; i < chunks.length; i++) {
        const chunkText = chunks[i];
        const cacheKey = `${usedModel}::${voiceName}::${effectiveSeed ?? "rand"}::${fullStyle}::${chunkText}`;
        const cached = ttsChunkCache.get(cacheKey);
        if (cached) {
          wavBuffers.push(cached);
          continue;
        }

        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 450));
        }

        const synthesizeWithModel = (targetModel: TtsModel) => {
          const modelSpecificText = prepareNaturalKhmerForTts(chunkText, targetModel);
          return callTtsWithOptionalSeed(
            (seedVal) =>
              ttsAi.models.generateContent({
                model: targetModel,
                contents: [
                  {
                    role: "user",
                    parts: [
                      {
                        text: modelSpecificText,
                        speechMetadata: {
                          style: fullStyle,
                        },
                      },
                    ],
                  },
                ],
                config: {
                  ...(seedVal !== undefined ? { seed: seedVal } : {}),
                  responseModalities: ["AUDIO"],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName },
                    },
                  },
                },
              }),
            effectiveSeed
          );
        };

        let response;
        try {
          response = await withBackoffRetry(() => synthesizeWithModel(usedModel));
        } catch (err) {
          if (!isConsistencyLocked && isRateLimitError(err)) {
            const fallbackModel: TtsModel =
              usedModel === "gemini-3.8-flash-tts"
                ? "gemini-3.8-flash-lite-tts"
                : "gemini-3.8-flash-tts";
            usedModel = fallbackModel;
            response = await withBackoffRetry(() => synthesizeWithModel(usedModel));
          } else {
            throw err;
          }
        }

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          res.status(502).json({
            error: "No audio was returned for a section of the script. Try simplifying unusual symbols.",
          });
          return;
        }

        const buf = Buffer.from(base64Audio, "base64");
        setTtsCache(cacheKey, buf);
        wavBuffers.push(buf);
      }

      const { wav, durationSec, sampleRate } = mergeWavBuffers(
        wavBuffers,
        targetSampleRate,
        applyStudioEnhance
      );
      res.json({
        audioBase64: wav.toString("base64"),
        mimeType: "audio/wav",
        durationSec,
        sampleRate,
        studioEnhanced: applyStudioEnhance,
        consistencyLock: isConsistencyLocked,
        seed: effectiveSeed,
        model: usedModel,
        voiceName,
        chunksCount: chunks.length,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  async function analyzeMediaBuffer(mediaBase64: string, mediaMime: string) {
    const { ai } = getClients();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mediaMime,
              data: mediaBase64,
            },
          },
          {
            text: [
              "Listen carefully to the voice in this media clip (which may be Khmer narration or speech).",
              "Analyze its vocal identity, timbre, pitch range, emotional tone, phrasing rhythm, pause behavior, and how it pronounces mixed Khmer and English proper nouns.",
              "Produce a structured voice profile and a concise, actionable speechMetadata style prompt that a TTS model can follow to read new Khmer text in the closest possible natural style.",
              "Also provide an accurate Khmer transcript of the spoken audio and a fresh 1-2 sentence Khmer test script written in that same voice and register.",
            ].join(" "),
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transcript: {
              type: Type.STRING,
              description:
                "Accurate transcript in Khmer script (preserving any English proper nouns).",
            },
            tone: {
              type: Type.STRING,
              description: "Short 3-6 word label describing vocal tone and register.",
            },
            pacing: {
              type: Type.STRING,
              description: "Short 4-8 word description of speaking speed and pause cadence.",
            },
            articulation: {
              type: Type.STRING,
              description:
                "Short description of pronunciation clarity and language switching.",
            },
            summary: {
              type: Type.STRING,
              description:
                "1-2 sentence plain-English summary of why this voice sounds natural.",
            },
            recommendedBaseVoice: {
              type: Type.STRING,
              description: "Best match from: Charon, Fenrir, Puck, Kore, Zephyr.",
            },
            stylePrompt: {
              type: Type.STRING,
              description:
                "Detailed speechMetadata.style prompt in English directing a TTS engine to match this voice.",
            },
            sampleTestScript: {
              type: Type.STRING,
              description:
                "A natural 1-2 sentence Khmer test script written in the same tone and style.",
            },
          },
          required: [
            "transcript",
            "tone",
            "pacing",
            "articulation",
            "summary",
            "recommendedBaseVoice",
            "stylePrompt",
            "sampleTestScript",
          ],
        },
      },
    });

    const rawJson = (response.text ?? "{}").trim();
    const parsed = JSON.parse(rawJson);
    if (!isValidVoice(parsed.recommendedBaseVoice)) {
      parsed.recommendedBaseVoice = "Charon";
    }
    return parsed;
  }

  function normalizeMediaMime(rawMime: string): string {
    const clean = (rawMime || "").split(";")[0].trim().toLowerCase();
    if (clean === "audio/x-m4a" || clean === "audio/m4a") return "audio/mp4";
    if (clean === "audio/x-wav" || clean === "audio/wave") return "audio/wav";
    if (clean === "video/quicktime") return "video/mp4";
    if (clean.startsWith("audio/") || clean.startsWith("video/")) return clean;
    return "audio/mp3";
  }

  app.post(
    "/api/voice/analyze-reference-upload",
    express.raw({
      type: ["audio/*", "video/*", "application/octet-stream"],
      limit: "25mb",
    }),
    async (req, res) => {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured. Check Settings > Secrets.",
        });
        return;
      }

      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: "No uploaded audio or video data received." });
          return;
        }
        const headerMime =
          (typeof req.headers["x-mime-type"] === "string" &&
            req.headers["x-mime-type"]) ||
          (typeof req.headers["content-type"] === "string" &&
            req.headers["content-type"]) ||
          "audio/mp3";
        const mediaMime = normalizeMediaMime(headerMime);
        const mediaBase64 = req.body.toString("base64");
        const parsed = await analyzeMediaBuffer(mediaBase64, mediaMime);
        res.json(parsed);
      } catch (err) {
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post("/api/voice/analyze-reference", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured. Check Settings > Secrets.",
      });
      return;
    }

    try {
      const { useDefaultSample, sampleId, audioBase64, mimeType } = req.body ?? {};
      let mediaBase64 = typeof audioBase64 === "string" ? audioBase64 : "";
      let mediaMime = normalizeMediaMime(
        typeof mimeType === "string" ? mimeType : "audio/mp3"
      );

      if (useDefaultSample) {
        const relativeSamplePath =
          sampleId === "ghost-ship"
            ? "public/assets/aistudio/_4_______________________________Ghost_Ship_-___________-_YouTube_-_Google_Chrome_2026-12-10_11-55-08_6e063ae1.mp4"
            : sampleId === "kdr-recap"
              ? "public/assets/aistudio/_4___________________________________________________________________Game_Changer_-___________-_YouTube_-_Google_Chrome_2026-12-10_11-25-50_9668fac7.mp4"
              : sampleId === "kamvox"
                ? "public/assets/aistudio/Voice_for_Kamvox_2_a6d8bc7e.mp4"
                : "public/assets/aistudio/kamvox_voice_2_enhance_cb6d78ca.mp4";
        const defaultPath = path.resolve(process.cwd(), relativeSamplePath);
        if (!fs.existsSync(defaultPath)) {
          res.status(404).json({ error: "Reference clip was not found on the server." });
          return;
        }
        mediaBase64 = fs.readFileSync(defaultPath).toString("base64");
        mediaMime = "video/mp4";
      } else if (!mediaBase64) {
        res.status(400).json({ error: "No reference audio or video was provided." });
        return;
      }

      const parsed = await analyzeMediaBuffer(mediaBase64, mediaMime);
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/script/prepare-khmer", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured. Check Settings > Secrets.",
      });
      return;
    }

    try {
      const { text, mode = "naturalize", styleContext = "" } = req.body ?? {};
      if (typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "Enter text first so it can be prepared for Khmer speech." });
        return;
      }

      let taskPrompt = "";
      if (mode === "translate") {
        taskPrompt =
          "Translate the following text into natural, warm, spoken Khmer narration suitable for reading aloud. Do NOT produce stiff literal textbook Khmer; use smooth everyday Khmer connectors and keep well-known foreign proper nouns in English where appropriate.";
      } else if (mode === "pauses") {
        taskPrompt =
          "Refine the Khmer punctuation and insert subtle <breath> cues only at major story beats or dramatic transitions so a Khmer text-to-speech narrator breathes and pauses naturally. Keep every Khmer word faithful to the original text.";
      } else if (mode === "recap") {
        taskPrompt =
          "Rewrite these notes or text into an engaging spoken Khmer movie-recap / storytelling script with a warm greeting hook (like 'សួស្តីអ្នកទាំងអស់គ្នា...') and smooth narrative flow ready for voiceover.";
      } else {
        taskPrompt =
          "Polish this Khmer text so it sounds like natural, fluent spoken narration rather than stiff written text. Fix awkward phrasing or missing Khan (។) sentence breaks while keeping the exact meaning intact.";
      }

      const { ai } = getClients();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `${taskPrompt}\n${styleContext ? `\nTarget voice style: ${styleContext}\n` : ""}\nInput text:\n${text.trim()}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "You are a native Cambodian voiceover scriptwriter. Output ONLY the ready-to-read Khmer script with clean spacing and natural Khmer punctuation (។). Do not include markdown fences, labels, or explanations.",
        },
      });

      const preparedText = (response.text ?? "").trim();
      if (!preparedText) {
        res.status(502).json({ error: "Could not prepare the Khmer script. Please try again." });
        return;
      }

      res.json({ preparedText });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith("/api")) {
        const anyErr = err as { status?: number; type?: string; message?: string };
        const status =
          anyErr?.status || (anyErr?.type === "entity.too.large" ? 413 : 500);
        const message =
          anyErr?.type === "entity.too.large"
            ? "Uploaded file is too large for analysis. Please use a clip under 18 MB."
            : anyErr?.message || "Server error processing API request.";
        res.status(status).json({ error: message });
        return;
      }
      next(err);
    }
  );

  if (!IS_PROD) {
    const vite = await import("vite");
    const viteServer = await vite.createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.use("/assets", express.static(path.resolve(process.cwd(), "public/assets")));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Kamvox Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
