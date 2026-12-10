import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EdgeTTS } from 'node-edge-tts';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const cardsDir = path.join(serverDir, '..', 'public', 'audio', 'cards');
const VOICE = process.env.EDGE_TTS_VOICE || 'id-ID-GadisNeural';

export function generatedCardAudioUrl(cardId) {
  return `/audio/cards/${cardId}.mp3`;
}

export async function synthesizeCardAudio(card) {
  fs.mkdirSync(cardsDir, { recursive: true });
  const finalPath = path.join(cardsDir, `${card.id}.mp3`);
  const tempPath = path.join(cardsDir, `.${card.id}.${process.pid}.tmp.mp3`);

  let lastError;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const tts = new EdgeTTS({
        voice: VOICE,
        lang: 'id-ID',
        outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
        rate: '-10%',
        pitch: '+5%',
        timeout: 30000,
      });
      await tts.ttsPromise(card.audioText, tempPath);
      const stat = fs.statSync(tempPath);
      if (stat.size <= 1000) throw new Error('File audio tidak terbuat.');
      fs.renameSync(tempPath, finalPath);
      return generatedCardAudioUrl(card.id);
    } catch (error) {
      lastError = error;
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // File sementara mungkin belum terbuat.
      }
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
  }

  throw lastError ?? new Error('Audio gagal dibuat.');
}
