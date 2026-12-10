/**
 * Audio soal dan feedback diputar dari file pre-generate bila tersedia.
 * Bila file gagal diputar, fallback memakai speechSynthesis browser (id-ID / en-US).
 */

export type SpeechLanguage = 'id' | 'en';

let currentAudio: HTMLAudioElement | null = null;
let rejectCurrentAudio: ((error: Error) => void) | null = null;

const CANCELLED_MESSAGE = 'Audio dibatalkan.';

function isAudioCancelled(error: unknown): boolean {
  return error instanceof Error && error.message === CANCELLED_MESSAGE;
}

function stopCurrentAudio(): void {
  const audio = currentAudio;
  const reject = rejectCurrentAudio;
  currentAudio = null;
  rejectCurrentAudio = null;
  if (audio) audio.pause();
  reject?.(new Error(CANCELLED_MESSAGE));
}

export function cancelSpeech(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  stopCurrentAudio();
}

function playAudioFile(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio(url);
    currentAudio = audio;
    let settled = false;

    const cleanup = (action: () => void) => {
      if (settled) return;
      settled = true;
      if (currentAudio === audio) {
        currentAudio = null;
        rejectCurrentAudio = null;
      }
      action();
    };

    rejectCurrentAudio = (error) => cleanup(() => reject(error));
    audio.onended = () => cleanup(resolve);
    audio.onerror = () => cleanup(() => reject(new Error('Audio gagal diputar.')));
    audio.play().catch((error: unknown) =>
      cleanup(() => reject(error instanceof Error ? error : new Error('Audio gagal diputar.'))),
    );
  });
}

/**
 * Prototipe fallback: memakai speechSynthesis bawaan browser sebagai pengganti
 * berkas audio pre-generate yang gagal diputar.
 */
export function speak(text: string, language: SpeechLanguage = 'id'): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) {
      reject(new Error('Browser ini tidak mendukung suara otomatis.'));
      return;
    }

    stopCurrentAudio();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'en' ? 'en-US' : 'id-ID';
    utterance.rate = 0.85;
    utterance.pitch = 1.05;

    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((voice) =>
      voice.lang.toLowerCase().startsWith(language === 'en' ? 'en' : 'id'),
    );
    if (preferred) utterance.voice = preferred;

    let timer: number | undefined;
    const clear = () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };

    utterance.onend = () => {
      clear();
      resolve();
    };
    utterance.onerror = () => {
      clear();
      reject(new Error('Suara gagal diputar.'));
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);

    timer = window.setTimeout(() => {
      window.speechSynthesis.cancel();
      reject(new Error('Suara terlalu lama diputar.'));
    }, 10000);
  });
}

export async function speakCard(
  card: { audioUrl?: string; audioText: string },
  language: SpeechLanguage = 'id',
): Promise<void> {
  if (card.audioUrl) {
    try {
      await playAudioFile(card.audioUrl);
      return;
    } catch (error) {
      if (isAudioCancelled(error)) throw error;
      // Jatuh ke TTS browser bila file audio tidak dapat diputar.
    }
  }
  await speak(card.audioText, language);
}

export async function speakFeedback(correct: boolean, language: SpeechLanguage = 'id'): Promise<void> {
  const url =
    language === 'en'
      ? correct
        ? '/audio/feedback-en/benar.mp3'
        : '/audio/feedback-en/salah.mp3'
      : correct
        ? '/audio/feedback/benar.mp3'
        : '/audio/feedback/salah.mp3';
  const fallbackText =
    language === 'en' ? (correct ? 'You are right!' : "Oops, that's wrong!") : correct ? 'Kamu Benar!' : 'Yahh Kamu Salah!';
  try {
    await playAudioFile(url);
  } catch (error) {
    if (isAudioCancelled(error)) return;
    await speak(fallbackText, language).catch(() => undefined);
  }
}
