import type { GeneratedTake, GeneratedTakeMeta } from "../types/voice";

const DB_NAME = "kamvox_khmer_studio";
const DB_VERSION = 1;
const STORE_NAME = "audio_blobs";
const META_STORAGE_KEY = "kamvox_takes_meta_v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putAudioBuffer(id: string, buffer: ArrayBuffer): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(buffer, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAudioBuffer(id: string): Promise<ArrayBuffer | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result as ArrayBuffer | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function deleteAudioBuffer(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readMetaList(): GeneratedTakeMeta[] {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMetaList(list: GeneratedTakeMeta[]): void {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export function arrayBufferToWavUrl(buffer: ArrayBuffer): string {
  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

export async function saveTake(
  meta: GeneratedTakeMeta,
  audioBase64: string
): Promise<GeneratedTake> {
  const audioBuffer = base64ToArrayBuffer(audioBase64);
  await putAudioBuffer(meta.id, audioBuffer);
  const existing = readMetaList().filter((item) => item.id !== meta.id);
  writeMetaList([meta, ...existing].slice(0, 30));
  const audioUrl = arrayBufferToWavUrl(audioBuffer);
  return { ...meta, audioBuffer, audioUrl };
}

export async function loadSavedTakes(): Promise<GeneratedTake[]> {
  const metas = readMetaList();
  const results: GeneratedTake[] = [];

  for (const meta of metas) {
    try {
      const buf = await getAudioBuffer(meta.id);
      if (buf) {
        results.push({
          ...meta,
          audioBuffer: buf,
          audioUrl: arrayBufferToWavUrl(buf),
        });
      }
    } catch {
      // Skip corrupted item
    }
  }

  return results;
}

export async function removeSavedTake(id: string): Promise<void> {
  const metas = readMetaList().filter((item) => item.id !== id);
  writeMetaList(metas);
  await deleteAudioBuffer(id);
}

export function computeWavPeaks(buffer: ArrayBuffer, barCount = 72): number[] {
  const view = new DataView(buffer);
  // Locate 'data' chunk offset
  let dataOffset = 44;
  let dataLength = Math.max(0, buffer.byteLength - 44);

  if (buffer.byteLength >= 44) {
    let offset = 12;
    while (offset + 8 <= buffer.byteLength) {
      const id =
        String.fromCharCode(view.getUint8(offset)) +
        String.fromCharCode(view.getUint8(offset + 1)) +
        String.fromCharCode(view.getUint8(offset + 2)) +
        String.fromCharCode(view.getUint8(offset + 3));
      const size = view.getUint32(offset + 4, true);
      if (id === "data") {
        dataOffset = offset + 8;
        dataLength = Math.min(size, buffer.byteLength - dataOffset);
        break;
      }
      offset += 8 + size + (size % 2);
    }
  }

  const totalSamples = Math.floor(dataLength / 2);
  if (totalSamples <= 0) {
    return Array.from({ length: barCount }, () => 0.15);
  }

  const samplesPerBar = Math.max(1, Math.floor(totalSamples / barCount));
  const peaks: number[] = [];

  for (let i = 0; i < barCount; i++) {
    const startSample = i * samplesPerBar;
    const endSample = Math.min(totalSamples, startSample + samplesPerBar);
    let maxAmp = 0;
    const step = Math.max(1, Math.floor((endSample - startSample) / 64));

    for (let s = startSample; s < endSample; s += step) {
      const bytePos = dataOffset + s * 2;
      if (bytePos + 2 <= buffer.byteLength) {
        const sample = Math.abs(view.getInt16(bytePos, true)) / 32768;
        if (sample > maxAmp) maxAmp = sample;
      }
    }
    peaks.push(Math.max(0.08, Math.min(1, maxAmp)));
  }

  return peaks;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function timeStretchWavBuffer(
  buffer: ArrayBuffer,
  rate: number
): ArrayBuffer {
  if (!Number.isFinite(rate) || Math.abs(rate - 1.0) < 0.01) {
    return buffer;
  }

  const clampedRate = Math.max(0.65, Math.min(1.5, rate));
  const view = new DataView(buffer);
  if (buffer.byteLength < 44) return buffer;

  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let dataOffset = 44;
  let dataLength = buffer.byteLength - 44;

  let offset = 12;
  while (offset + 8 <= buffer.byteLength) {
    const id =
      String.fromCharCode(view.getUint8(offset)) +
      String.fromCharCode(view.getUint8(offset + 1)) +
      String.fromCharCode(view.getUint8(offset + 2)) +
      String.fromCharCode(view.getUint8(offset + 3));
    const size = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;
    if (id === "fmt " && size >= 16 && bodyStart + 16 <= buffer.byteLength) {
      numChannels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);
    } else if (id === "data") {
      dataOffset = bodyStart;
      dataLength = Math.min(size, buffer.byteLength - dataOffset);
      break;
    }
    offset = bodyStart + size + (size % 2);
  }

  if (numChannels !== 1 || bitsPerSample !== 16) {
    return buffer;
  }

  const totalSamples = Math.floor(dataLength / 2);
  if (totalSamples < Math.round(sampleRate * 0.1)) {
    return buffer;
  }

  const input = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    input[i] = view.getInt16(dataOffset + i * 2, true) / 32768;
  }

  // WSOLA pitch-preserving time-scale modification (50% overlap Hann window)
  const winLen = Math.max(256, Math.round(sampleRate * 0.044) & ~1);
  const hopOut = winLen >> 1;
  const searchRadius = Math.round(sampleRate * 0.012);
  const hann = new Float32Array(winLen);
  for (let i = 0; i < winLen; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / winLen));
  }

  const outLength = Math.max(winLen, Math.round(totalSamples / clampedRate));
  const output = new Float32Array(outLength + winLen);
  const norm = new Float32Array(outLength + winLen);

  let outPos = 0;
  let prevInPos = 0;

  while (outPos < outLength) {
    const nominalIn = Math.round(outPos * clampedRate);
    if (nominalIn + winLen >= totalSamples) break;

    let bestIn = nominalIn;
    if (outPos > 0) {
      const targetStart = Math.min(totalSamples - hopOut, prevInPos + hopOut);
      const minSearch = Math.max(0, nominalIn - searchRadius);
      const maxSearch = Math.min(totalSamples - winLen, nominalIn + searchRadius);
      let bestCorr = -Infinity;

      for (let cand = minSearch; cand <= maxSearch; cand += 2) {
        let dot = 0;
        let energyA = 0;
        let energyB = 0;
        for (let j = 0; j < hopOut; j += 4) {
          const a = input[targetStart + j];
          const b = input[cand + j];
          dot += a * b;
          energyA += a * a;
          energyB += b * b;
        }
        const denom = Math.sqrt(energyA * energyB) + 1e-8;
        const score = dot / denom;
        if (score > bestCorr) {
          bestCorr = score;
          bestIn = cand;
        }
      }
    }

    for (let i = 0; i < winLen; i++) {
      const w = hann[i];
      output[outPos + i] += input[bestIn + i] * w;
      norm[outPos + i] += w;
    }

    prevInPos = bestIn;
    outPos += hopOut;
  }

  const finalSamples = Math.max(1, outPos + hopOut);
  const pcmBytes = finalSamples * 2;
  const outBuf = new ArrayBuffer(44 + pcmBytes);
  const outView = new DataView(outBuf);

  const writeStr = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      outView.setUint8(pos + i, s.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  outView.setUint32(4, 36 + pcmBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  outView.setUint32(16, 16, true);
  outView.setUint16(20, 1, true);
  outView.setUint16(22, 1, true);
  outView.setUint32(24, sampleRate, true);
  outView.setUint32(28, sampleRate * 2, true);
  outView.setUint16(32, 2, true);
  outView.setUint16(34, 16, true);
  writeStr(36, "data");
  outView.setUint32(40, pcmBytes, true);

  for (let i = 0; i < finalSamples; i++) {
    const n = norm[i];
    const val = n > 1e-4 ? output[i] / n : output[i];
    const clamped = Math.max(-1, Math.min(1, val));
    outView.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return outBuf;
}

export function triggerWavDownload(buffer: ArrayBuffer, filename: string): void {
  const blob = new Blob([buffer], { type: "audio/wav" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".wav") ? filename : `${filename}.wav`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
