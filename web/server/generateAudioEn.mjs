import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EdgeTTS } from 'node-edge-tts';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(serverDir, '..');
const seedPath = path.join(serverDir, 'seedCards.json');
const cardsDir = path.join(webRoot, 'public', 'audio', 'cards-en');
const feedbackDir = path.join(webRoot, 'public', 'audio', 'feedback-en');

const VOICE = process.env.EDGE_TTS_EN_VOICE || 'en-US-AriaNeural';
const LANG = 'en-US';
const OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';
const CONCURRENCY = 5;
const MAX_ATTEMPTS = 3;

const args = process.argv.slice(2);
const force = args.includes('--force');
const limitArg = args.find((arg) => arg.startsWith('--limit='));
const limit = limitArg ? Number(limitArg.split('=')[1]) : null;

function createTts() {
  return new EdgeTTS({
    voice: VOICE,
    lang: LANG,
    outputFormat: OUTPUT_FORMAT,
    rate: '-10%',
    pitch: '+5%',
    timeout: 30000,
  });
}

async function synthesize(text, filePath) {
  if (!force && fs.existsSync(filePath) && fs.statSync(filePath).size > 1000) {
    return 'skipped';
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const tts = createTts();
      await tts.ttsPromise(text, filePath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).size > 1000) return 'generated';
      throw new Error('File audio tidak terbuat.');
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
  }
  throw lastError ?? new Error('Audio gagal dibuat.');
}

async function runJobs(jobs, onDone) {
  const failures = [];
  let nextIndex = 0;
  let completed = 0;

  async function worker() {
    while (nextIndex < jobs.length) {
      const job = jobs[nextIndex++];
      try {
        await job.run();
      } catch (error) {
        failures.push({ label: job.label, message: error instanceof Error ? error.message : String(error) });
      }
      completed++;
      onDone?.(completed, jobs.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, () => worker()));
  return failures;
}

async function main() {
  const cards = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const selected = cards.filter((item) => item.audioTextEn?.trim());
  const limited = limit ? selected.slice(0, limit) : selected;

  const jobs = limited.map((item) => ({
    label: item.id,
    run: async () => {
      const filePath = path.join(cardsDir, `${item.id}.mp3`);
      await synthesize(item.audioTextEn, filePath);
      item.audioUrlEn = `/audio/cards-en/${item.id}.mp3`;
    },
  }));

  jobs.push({
    label: 'feedback-en/benar',
    run: async () => {
      await synthesize('You are right!', path.join(feedbackDir, 'benar.mp3'));
    },
  });
  jobs.push({
    label: 'feedback-en/salah',
    run: async () => {
      await synthesize("Oops, that's wrong!", path.join(feedbackDir, 'salah.mp3'));
    },
  });

  console.log(`Generating English audio for ${limited.length} cards + 2 feedback files (voice=${VOICE})...`);
  let lastLoggedBucket = -1;
  const failures = await runJobs(jobs, (done, total) => {
    const bucket = Math.floor((done / total) * 10);
    if (bucket !== lastLoggedBucket) {
      lastLoggedBucket = bucket;
      console.log(`Progress: ${done}/${total}`);
    }
  });

  fs.writeFileSync(seedPath, `${JSON.stringify(cards, null, 2)}\n`);
  console.log(`Seed updated: ${seedPath}`);

  if (failures.length > 0) {
    console.error(`Failed: ${failures.length}`);
    for (const failure of failures) console.error(`- ${failure.label}: ${failure.message}`);
    process.exitCode = 1;
    return;
  }

  console.log('All English audio generated successfully.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
