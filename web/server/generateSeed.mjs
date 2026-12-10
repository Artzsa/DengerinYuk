import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const seedPath = path.join(serverDir, 'seedCards.json');

const NUMBER_WORDS = [
  'nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh',
  'sebelas', 'dua belas', 'tiga belas', 'empat belas', 'lima belas', 'enam belas', 'tujuh belas',
  'delapan belas', 'sembilan belas', 'dua puluh',
];
const words = (n) => NUMBER_WORDS[n] ?? String(n);
const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];

const NAMES = ['Sinta', 'Budi', 'Rina', 'Dodi', 'Lala', 'Mira', 'Tara', 'Bima', 'Nita', 'Raka'];
const COUNT_OBJECTS = [
  { kind: 'apel', name: 'apel' },
  { kind: 'semangka', name: 'semangka' },
  { kind: 'jeruk', name: 'jeruk' },
  { kind: 'bola', name: 'bola' },
  { kind: 'buku', name: 'buku' },
  { kind: 'ikan', name: 'ikan' },
  { kind: 'permen', name: 'permen' },
];
const THINGS = [
  ...COUNT_OBJECTS,
  { kind: 'bunga', name: 'bunga' },
  { kind: 'kucing', name: 'kucing' },
  { kind: 'mobil', name: 'mobil' },
  { kind: 'payung', name: 'payung' },
  { kind: 'lampu', name: 'lampu' },
  { kind: 'rumah', name: 'rumah' },
  { kind: 'air', name: 'air' },
];
const PLACES = ['di atas meja', 'di bawah kursi', 'di dalam kotak', 'di atas buku'];
const COLORS = ['merah', 'biru', 'kuning', 'hijau'];

const CATEGORIES = [
  { id: 'matematika', prefix: 'MAT', baseCount: 20, types: { PILIH_GAMBAR: 50, YA_TIDAK: 30, LISAN: 20 } },
  { id: 'memory', prefix: 'MEM', baseCount: 8, types: { PILIH_GAMBAR: 40, YA_TIDAK: 40, LISAN: 20 } },
  { id: 'logika', prefix: 'LOG', baseCount: 8, types: { PILIH_GAMBAR: 40, YA_TIDAK: 40, LISAN: 20 } },
  { id: 'nilai', prefix: 'NIL', baseCount: 8, types: { PILIH_GAMBAR: 20, YA_TIDAK: 50, LISAN: 30 } },
  { id: 'kemandirian', prefix: 'KEM', baseCount: 8, types: { PILIH_GAMBAR: 20, YA_TIDAK: 40, LISAN: 40 } },
  { id: 'keamanan', prefix: 'AAM', baseCount: 8, types: { PILIH_GAMBAR: 20, YA_TIDAK: 60, LISAN: 20 } },
];

function card({ id, category, title, question, audioText, type, options, correctAnswer, explanation, level = 1, illustration }) {
  return {
    id,
    category,
    title,
    question,
    audioText: audioText ?? question,
    explanation,
    level,
    illustration,
    type,
    ...(options ? { options } : {}),
    correctAnswer,
  };
}

const pad = (n) => String(n).padStart(3, '0');
const levelFor = (n) => (n <= 60 ? 1 : 2);
const neutral = (kind) => ({ kind, total: 1, present: 1 });

function rotateOptions(options, i) {
  const shift = i % options.length;
  return [...options.slice(shift), ...options.slice(0, shift)];
}

function countOptions(kind, result, i) {
  const candidates = [result];
  for (const value of [result - 1, result + 1, result - 2, result + 2, result - 3, result + 3]) {
    if (value >= 1 && value <= 20 && !candidates.includes(value)) candidates.push(value);
    if (candidates.length === 3) break;
  }
  candidates.sort((a, b) => a - b);
  return rotateOptions(candidates.map((value) => `${kind}:${value}`), i);
}

const QUESTION_CONTEXTS = ['', 'Pada pagi hari', 'Pada siang hari', 'Pada sore hari', 'Setelah bermain', 'Sebelum makan', 'Setelah makan'];

function withContext(text, contextIndex) {
  const context = QUESTION_CONTEXTS[((contextIndex % QUESTION_CONTEXTS.length) + QUESTION_CONTEXTS.length) % QUESTION_CONTEXTS.length];
  if (!context) return text;
  if (/^di mana\b/i.test(text)) {
    const rest = text.replace(/^di mana\s+/i, '');
    const firstWord = rest.split(' ')[0];
    if (contextIndex % 3 === 2) {
      const statement = rest.endsWith('?') ? rest.slice(0, -1) : rest;
      const timeMatch = statement.match(/^(.*?) (pada .+)$/);
      if (timeMatch) return `${timeMatch[1]} di mana ${timeMatch[2]}?`;
      return `${statement.charAt(0).toUpperCase()}${statement.slice(1)} di mana?`;
    }
    const adjustedRest = NAMES.includes(firstWord) ? rest : `${rest.charAt(0).toLowerCase()}${rest.slice(1)}`;
    return `Di tempat apa ${adjustedRest}`;
  }
  const firstWord = text.split(' ')[0];
  const adjusted = NAMES.includes(firstWord) ? text : `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  return `${context}, ${adjusted}`;
}

// Revisi kartu lama yang kalimat/jawaban/ilustrasinya perlu diluruskan.
const REVISIONS = {
  'MAT-001': {
    question: 'Ibu punya 4 apel. Sudah ada 3 apel. Kurang berapa lagi apelnya?',
    audioText: 'Ibu punya empat apel. Sudah ada tiga apel. Kurang berapa lagi apelnya?',
  },
  'MAT-003': {
    question: 'Di piring ada 5 jeruk. Diambil 2 jeruk. Sisa berapa jeruk?',
    audioText: 'Di piring ada lima jeruk. Diambil dua jeruk. Sisa berapa jeruk?',
  },
  'MAT-005': {
    question: 'Sinta punya 6 buku. Dipinjamkan 2 buku. Sisa berapa buku?',
    audioText: 'Sinta punya enam buku. Dipinjamkan dua buku. Sisa berapa buku?',
  },
  'MAT-008': {
    question: 'Ada 7 semangka. Diambil 3 semangka. Sisa berapa semangka?',
    audioText: 'Ada tujuh semangka. Diambil tiga semangka. Sisa berapa semangka?',
  },
  'MAT-009': {
    question: 'Ayah punya 2 jeruk. Ibu punya 4 jeruk. Berapa jumlah semua jeruk mereka?',
    audioText: 'Ayah punya dua jeruk. Ibu punya empat jeruk. Berapa jumlah semua jeruk mereka?',
  },
  'MAT-010': {
    question: 'Di kotak ada 8 bola. Diambil 4 bola. Sisa berapa bola?',
    audioText: 'Di kotak ada delapan bola. Diambil empat bola. Sisa berapa bola?',
  },
  'MAT-011': { illustration: { kind: 'apel', total: 1, present: 1 } },
  'MAT-012': { illustration: { kind: 'apel', total: 1, present: 1 } },
  'MAT-014': { illustration: { kind: 'jeruk', total: 1, present: 1 } },
  'MAT-013': { illustration: { kind: 'apel', total: 1, present: 1 } },
  'MAT-015': { illustration: { kind: 'bola', total: 1, present: 1 } },
  'MAT-016': { illustration: { kind: 'bola', total: 1, present: 1 } },
  'MAT-017': {
    question: 'Ibu punya 3 apel. Lalu membeli 2 apel lagi. Berapa semua apel Ibu? Coba jawab dengan suaramu.',
    audioText: 'Ibu punya tiga apel. Lalu membeli dua apel lagi. Berapa semua apel Ibu? Coba jawab dengan suaramu.',
  },
  'MAT-018': {
    question: 'Ada 10 permen. Kamu makan 4 permen. Sisa berapa permen? Jawab dengan suaramu.',
    audioText: 'Ada sepuluh permen. Kamu makan empat permen. Sisa berapa permen? Jawab dengan suaramu.',
  },
  'MAT-019': {
    question: 'Sinta punya 2 buku. Budi punya 3 buku. Berapa jumlah seluruh buku mereka? Jawab dengan suaramu.',
    audioText: 'Sinta punya dua buku. Budi punya tiga buku. Berapa jumlah seluruh buku mereka? Jawab dengan suaramu.',
  },
  'MEM-002': {
    question: 'Tadi Adik membaca urutan ini: kucing, bola, bunga. Apa yang dibaca paling dulu?',
    audioText: 'Tadi Adik membaca urutan ini: kucing, bola, bunga. Apa yang dibaca paling dulu?',
  },
  'MEM-003': { illustration: { kind: 'baju', total: 1, present: 1 } },
  'MEM-005': {
    question: 'Tadi Adik sebut: bola, mobil, ikan. Apa yang disebut di tengah?',
    audioText: 'Tadi Adik sebut: bola, mobil, ikan. Apa yang disebut di tengah?',
  },
  'MEM-006': {
    question: 'Tadi Ibu menunjukkan 2 apel, lalu 3 apel. Berapa apel yang ditunjukkan terakhir?',
    audioText: 'Tadi Ibu menunjukkan dua apel, lalu tiga apel. Berapa apel yang ditunjukkan terakhir?',
    illustration: { kind: 'apel', total: 1, present: 1 },
  },
  'MEM-007': {
    question: 'Tadi aku bilang: bangun tidur, sikat gigi, lalu sarapan. Benarkah aku sikat gigi sebelum sarapan?',
    audioText: 'Tadi aku bilang: bangun tidur, sikat gigi, lalu sarapan. Benarkah aku sikat gigi sebelum sarapan?',
  },
  'MEM-008': { correctAnswer: 'di bawah meja' },
  'LOG-003': {
    question: 'Batu yang besar lebih berat daripada kapas yang kecil. Benarkah?',
    audioText: 'Batu yang besar lebih berat daripada kapas yang kecil. Benarkah?',
    explanation: 'Iya, batu yang besar lebih berat daripada kapas yang kecil.',
  },
  'LOG-004': { illustration: { kind: 'bola', total: 1, present: 1 } },
  'LOG-005': {
    question: 'Mana yang bentuknya bulat?',
    audioText: 'Mana yang bentuknya bulat?',
    explanation: 'Bola bentuknya bulat.',
  },
  'LOG-006': { correctAnswer: 'lampu' },
  'LOG-008': {
    question: 'Apel merah dan semangka hijau mempunyai warna yang sama. Benarkah?',
    audioText: 'Apel merah dan semangka hijau mempunyai warna yang sama. Benarkah?',
    explanation: 'Apel merah dan semangka hijau, jadi warnanya berbeda.',
  },
  'NIL-002': { explanation: 'Mengatakan yang sebenarnya adalah sikap jujur dan lebih baik.' },
  'NIL-004': { correctAnswer: 'Terima kasih, Bunda' },
  'NIL-005': { correctAnswer: 'Maaf, aku tidak sengaja' },
  'NIL-006': {
    question: 'Apakah kamu boleh meminjamkan bolamu kepada teman?',
    audioText: 'Apakah kamu boleh meminjamkan bolamu kepada teman?',
    explanation: 'Iya. Meminjamkan mainan kepada teman termasuk berbagi.',
  },
  'NIL-007': {
    question: 'Kamu makan kue, tetapi kamu bilang tidak makan. Apakah itu baik?',
    audioText: 'Kamu makan kue, tetapi kamu bilang tidak makan. Apakah itu baik?',
    explanation: 'Tidak baik. Lebih baik jujur dan mengakuinya.',
    illustration: { kind: 'kue', total: 1, present: 1 },
  },
  'KEM-001': { correctAnswer: 'Minta tolong kepada Ibu atau Ayah' },
  'KEM-002': {
    question: 'Apakah memakai sepatu sendiri termasuk kemandirian?',
    audioText: 'Apakah memakai sepatu sendiri termasuk kemandirian?',
    explanation: 'Iya. Memakai sepatu sendiri adalah contoh kemandirian.',
  },
  'KEM-003': {
    question: 'Sebaiknya kamu merapikan mainanmu sendiri setelah bermain. Benarkah?',
    audioText: 'Sebaiknya kamu merapikan mainanmu sendiri setelah bermain. Benarkah?',
  },
  'KEM-006': {
    question: 'Gambar puzzle kamu belum selesai. Sebaiknya kamu langsung menyerah. Benarkah?',
    audioText: 'Gambar puzzle kamu belum selesai. Sebaiknya kamu langsung menyerah. Benarkah?',
    illustration: { kind: 'puzzle', total: 1, present: 1 },
  },
  'KEM-007': {
    question: 'Memilih baju sendiri pada pagi hari termasuk kemandirian. Benarkah?',
    audioText: 'Memilih baju sendiri pada pagi hari termasuk kemandirian. Benarkah?',
  },
  'KEM-008': {
    question: 'Sebaiknya kamu membantu Ibu merapikan buku. Benarkah?',
    audioText: 'Sebaiknya kamu membantu Ibu merapikan buku. Benarkah?',
  },
  'AAM-002': {
    question: 'Orang asing memberimu permen dan mengajakmu pergi. Apakah boleh kamu ikut?',
    audioText: 'Orang asing memberimu permen dan mengajakmu pergi. Apakah boleh kamu ikut?',
    explanation: 'Tidak boleh. Jangan pergi dengan orang yang belum kamu kenal.',
  },
  'AAM-003': { correctAnswer: 'Lihat kiri dan kanan, lalu pegang tangan orang dewasa' },
  'AAM-004': { illustration: { kind: 'api', total: 1, present: 1 } },
  'AAM-005': { explanation: 'Tidak boleh. Air panas dapat melukai kulitmu.' },
  'AAM-007': {
    question: 'Ibu tidak ada di rumah. Orang asing mengetuk pintu. Bolehkah kamu membukanya?',
    audioText: 'Ibu tidak ada di rumah. Orang asing mengetuk pintu. Bolehkah kamu membukanya?',
    explanation: 'Tidak boleh. Jangan buka pintu untuk orang yang belum dikenal.',
  },
};

// ---------- Matematika ----------
function mathPicture(i, idNum) {
  const obj = pick(COUNT_OBJECTS, i);
  const name = pick(NAMES, Math.floor(i / 2));
  const add = i % 2 === 0;
  let a;
  let b;
  let result;
  if (add) {
    a = pick([2, 3, 4, 5, 6, 7, 8, 9], i * 3);
    b = pick([1, 2, 3], Math.floor(i / 3));
    if (a + b > 12) b = 12 - a;
    result = a + b;
  } else {
    a = pick([5, 6, 7, 8, 9, 10, 12], i * 2);
    b = 1 + ((i * 3) % Math.min(6, a - 1));
    result = a - b;
  }

  const templates = add
    ? [
        [`${name} punya ${a} ${obj.name}. Ibu memberi ${b} ${obj.name} lagi. Berapa ${obj.name} yang dimiliki ${name} sekarang?`,
         `${name} punya ${words(a)} ${obj.name}. Ibu memberi ${words(b)} ${obj.name} lagi. Berapa ${obj.name} yang dimiliki ${name} sekarang?`],
        [`${name} membeli ${a} ${obj.name}. Lalu membeli ${b} ${obj.name} lagi. Berapa jumlah ${obj.name} ${name}?`,
         `${name} membeli ${words(a)} ${obj.name}. Lalu membeli ${words(b)} ${obj.name} lagi. Berapa jumlah ${obj.name} ${name}?`],
        [`Di kotak ada ${a} ${obj.name}. Ditambah ${b} ${obj.name}. Berapa ${obj.name} di kotak sekarang?`,
         `Di kotak ada ${words(a)} ${obj.name}. Ditambah ${words(b)} ${obj.name}. Berapa ${obj.name} di kotak sekarang?`],
      ]
    : [
        [`Di piring ada ${a} ${obj.name}. Diambil ${b} ${obj.name}. Sisa berapa ${obj.name}?`,
         `Di piring ada ${words(a)} ${obj.name}. Diambil ${words(b)} ${obj.name}. Sisa berapa ${obj.name}?`],
        [`${name} punya ${a} ${obj.name}. Diberikan kepada teman sebanyak ${b} ${obj.name}. Sisa berapa ${obj.name} ${name}?`,
         `${name} punya ${words(a)} ${obj.name}. Diberikan kepada teman sebanyak ${words(b)} ${obj.name}. Sisa berapa ${obj.name} ${name}?`],
        [`${name} mempunyai ${a} ${obj.name}. Dipakai ${b} ${obj.name}. Sisa berapa ${obj.name}?`,
         `${name} mempunyai ${words(a)} ${obj.name}. Dipakai ${words(b)} ${obj.name}. Sisa berapa ${obj.name}?`],
      ];
  const [rawQuestion, rawAudioText] = pick(templates, Math.floor(i / 4));
  const place = pick(['kotak', 'meja', 'keranjang'], i);
  const withPlace = (text) => text
    .replace(/^Di kotak ada/, `Di ${place} ada`)
    .replace(/^Di piring ada/, `Di ${place} ada`);
  const question = withPlace(rawQuestion);
  const audioText = withPlace(rawAudioText);

  return card({
    id: `MAT-${pad(idNum)}`,
    category: 'matematika',
    title: `${obj.name.charAt(0).toUpperCase()}${obj.name.slice(1)} ${name}`,
    question,
    audioText,
    type: 'PILIH_GAMBAR',
    options: countOptions(obj.kind, result, i),
    correctAnswer: `${obj.kind}:${result}`,
    explanation: add ? `${a} ditambah ${b} sama dengan ${result}.` : `${a} dikurangi ${b} sama dengan ${result}.`,
    level: levelFor(idNum),
    illustration: add ? { kind: obj.kind, total: result, present: a } : { kind: obj.kind, total: a, present: result },
  });
}

function mathYesNo(i, idNum) {
  const mode = i % 3;
  let statement;
  let audioStatement;
  let correct;
  let explanation;
  if (mode === 0) {
    const pairs = [[7, 4], [3, 9], [12, 5], [6, 15], [18, 11], [9, 9], [14, 20]];
    const [a, b] = pick(pairs, Math.floor(i / 3));
    const greater = i % 2 === 0;
    correct = greater ? (a > b ? 'ya' : 'tidak') : (a < b ? 'ya' : 'tidak');
    statement = greater ? `${a} lebih besar dari ${b}.` : `${a} lebih kecil dari ${b}.`;
    audioStatement = greater ? `${words(a)} lebih besar dari ${words(b)}.` : `${words(a)} lebih kecil dari ${words(b)}.`;
    explanation = correct === 'ya' ? statement : `Pernyataan itu tidak benar. ${a} ${greater ? 'tidak lebih besar' : 'tidak lebih kecil'} dari ${b}.`;
  } else if (mode === 1) {
    const a = pick([4, 6, 8, 10, 12, 15], i);
    const b = pick([2, 3, 5, 7], Math.floor(i / 2));
    const result = a + b;
    const truthful = i % 2 === 0;
    const shown = truthful ? result : result + pick([-2, -1, 1, 2], i);
    correct = truthful ? 'ya' : 'tidak';
    statement = `${a} ditambah ${b} sama dengan ${shown}.`;
    audioStatement = `${words(a)} ditambah ${words(b)} sama dengan ${words(shown)}.`;
    explanation = truthful ? statement : `Yang benar adalah ${a} ditambah ${b} sama dengan ${result}.`;
  } else {
    const a = pick([9, 12, 15, 18, 20, 7], i);
    const b = pick([3, 4, 5, 6], Math.floor(i / 2));
    const result = a - b;
    const truthful = i % 2 === 1;
    const shown = truthful ? result : result + pick([-1, 1, 2], i);
    correct = truthful ? 'ya' : 'tidak';
    statement = `${a} dikurangi ${b} sama dengan ${shown}.`;
    audioStatement = `${words(a)} dikurangi ${words(b)} sama dengan ${words(shown)}.`;
    explanation = truthful ? statement : `Yang benar adalah ${a} dikurangi ${b} sama dengan ${result}.`;
  }

  return card({
    id: `MAT-${pad(idNum)}`,
    category: 'matematika',
    title: 'Benar atau tidak',
    question: `${statement} Benarkah?`,
    audioText: `${audioStatement} Benarkah?`,
    type: 'YA_TIDAK',
    options: ['ya', 'tidak'],
    correctAnswer: correct,
    explanation,
    level: levelFor(idNum),
    illustration: neutral(pick(COUNT_OBJECTS, i).kind),
  });
}

function mathLisan(i, idNum) {
  const obj = pick(COUNT_OBJECTS, i * 2);
  const name = pick(NAMES, i * 3);
  const add = i % 2 === 0;
  const a = add ? pick([3, 5, 7, 9], i) : pick([7, 9, 11, 12], i);
  const b = add ? pick([2, 3], i) : pick([2, 3, 4], i);
  const result = add ? a + b : a - b;
  const question = add
    ? `${name} mempunyai ${a} ${obj.name}. Lalu ${name} membeli ${b} ${obj.name} lagi. Berapa jumlah ${obj.name} ${name}? Coba jawab dengan suaramu.`
    : `${name} mempunyai ${a} ${obj.name}. Sebanyak ${b} ${obj.name} diberikan kepada teman. Sisa berapa ${obj.name} ${name}? Coba jawab dengan suaramu.`;
  const audioText = add
    ? `${name} mempunyai ${words(a)} ${obj.name}. Lalu ${name} membeli ${words(b)} ${obj.name} lagi. Berapa jumlah ${obj.name} ${name}? Coba jawab dengan suaramu.`
    : `${name} mempunyai ${words(a)} ${obj.name}. Sebanyak ${words(b)} ${obj.name} diberikan kepada teman. Sisa berapa ${obj.name} ${name}? Coba jawab dengan suaramu.`;

  return card({
    id: `MAT-${pad(idNum)}`,
    category: 'matematika',
    title: `Jawab ${obj.name}`,
    question,
    audioText,
    type: 'LISAN',
    correctAnswer: String(result),
    explanation: `Jawaban yang benar: ${result}. Karena ${a} ${add ? 'ditambah' : 'dikurangi'} ${b} sama dengan ${result}.`,
    level: levelFor(idNum),
    illustration: add ? { kind: obj.kind, total: result, present: a } : { kind: obj.kind, total: a, present: result },
  });
}

// ---------- Bank skenario non-Matematika ----------
function scenarioCard({ id, category, title, question, audioText, type, options, correctAnswer, explanation, level = 1, illustration }) {
  return card({ id, category, title, question, audioText: audioText ?? question, type, options, correctAnswer, explanation, level, illustration });
}

const fill = (text, name) => text.replaceAll('{name}', name);

const HERO_KEYWORDS = [
  ['semangka', 'semangka'], ['apel', 'apel'], ['jeruk', 'jeruk'], ['pisang', 'semangka'],
  ['bola', 'bola'], ['buku', 'buku'], ['membaca', 'buku'], ['ikan', 'ikan'], ['permen', 'permen'],
  ['bunga', 'bunga'], ['kucing', 'kucing'], ['mobil', 'mobil'], ['payung', 'payung'], ['lampu', 'lampu'],
  ['rumah', 'rumah'], ['pintu', 'rumah'], ['kolam', 'air'], ['air', 'air'], ['jalan', 'mobil'],
  ['hujan', 'payung'], ['petir', 'rumah'], ['panas', 'air'], ['gelap', 'lampu'], ['haus', 'air'],
];

function heroKindForText(text, fallback = 'buku') {
  const lower = ` ${text.toLowerCase()} `;
  for (const [keyword, kind] of HERO_KEYWORDS) {
    if (new RegExp(`\\b${keyword}\\b`).test(lower)) return kind;
  }
  return fallback;
}

function categoryHeroFallback(category) {
  return { logika: 'buku', nilai: 'hati', kemandirian: 'tangan', keamanan: 'rumah' }[category] ?? 'buku';
}

function memoryPicture(i, idNum) {
  const start = (i * 3) % THINGS.length;
  const seq = [0, 1, 2].map((offset) => THINGS[(start + offset) % THINGS.length]);
  const neutralKind = THINGS[(start + 5) % THINGS.length].kind;
  if (i % 3 === 2) {
    const obj = pick(COUNT_OBJECTS, i);
    const last = 2 + (i % 6);
    return scenarioCard({
      id: `MEM-${pad(idNum)}`, category: 'memory', title: 'Jumlah terakhir',
      question: `Tadi Ibu menunjukkan ${2 + (i % 4)} ${obj.name}, lalu ${last} ${obj.name}. Berapa ${obj.name} yang ditunjukkan terakhir?`,
      audioText: `Tadi Ibu menunjukkan ${words(2 + (i % 4))} ${obj.name}, lalu ${words(last)} ${obj.name}. Berapa ${obj.name} yang ditunjukkan terakhir?`,
      type: 'PILIH_GAMBAR',
      options: countOptions(obj.kind, last, i),
      correctAnswer: `${obj.kind}:${last}`,
      explanation: `Yang ditunjukkan terakhir ada ${last} ${obj.name}.`,
      level: levelFor(idNum),
      illustration: neutral(obj.kind),
    });
  }
  const askIndex = i % 3;
  const askLabel = ['paling dulu', 'di tengah', 'paling akhir'][askIndex];
  const names = seq.map((item) => item.name).join(', ');
  return scenarioCard({
    id: `MEM-${pad(idNum)}`, category: 'memory', title: 'Urutan benda',
    question: `Tadi Ibu menyebutkan ${names}. Apa yang disebut ${askLabel}?`,
    type: 'PILIH_GAMBAR',
    options: rotateOptions(seq.map((item) => `${item.kind}:1`), i),
    correctAnswer: `${seq[askIndex].kind}:1`,
    explanation: `Yang disebut ${askLabel} adalah ${seq[askIndex].name}.`,
    level: levelFor(idNum),
    illustration: neutral(['buku', 'bunga', 'lampu'].find((kind) => !seq.some((item) => item.kind === kind)) ?? 'hati'),
  });
}

function memoryYesNo(i, idNum) {
  const mode = i % 3;
  let statement;
  let audioStatement;
  let correct;
  let explanation;
  const name = pick(NAMES, i);
  if (mode === 0) {
    const start = (i * 4) % THINGS.length;
    const seq = [0, 1, 2].map((offset) => THINGS[(start + offset) % THINGS.length]);
    const truthful = i % 2 === 0;
    const position = truthful ? i % 3 : (i + 1) % 3;
    const item = truthful ? seq[position] : seq[(position + 1) % 3];
    const posLabel = ['paling dulu', 'di tengah', 'paling akhir'][position];
    statement = `Tadi urutannya ${seq.map((item) => item.name).join(', ')}. ${item.name} disebut ${posLabel}.`;
    audioStatement = statement;
    correct = truthful ? 'ya' : 'tidak';
    explanation = truthful ? `Iya, ${item.name} memang disebut ${posLabel}.` : `Urutan yang benar adalah ${seq.map((item) => item.name).join(', ')}.`;
  } else if (mode === 1) {
    const obj = pick(COUNT_OBJECTS, i * 2);
    const shown = 2 + (i % 7);
    const truthful = i % 2 === 1;
    const claimed = truthful ? shown : shown + pick([-1, 1, 2], i);
    statement = `Tadi ${name} menunjukkan ${shown} ${obj.name}. Benarkah jumlahnya ${claimed}?`;
    audioStatement = `Tadi ${name} menunjukkan ${words(shown)} ${obj.name}. Benarkah jumlahnya ${words(claimed)}?`;
    correct = truthful ? 'ya' : 'tidak';
    explanation = truthful ? `Iya, jumlahnya ${shown} ${obj.name}.` : `Jumlah yang ditunjukkan adalah ${shown} ${obj.name}.`;
  } else {
    const obj = pick(THINGS, i * 3);
    const actual = pick(PLACES, i);
    const truthful = i % 2 === 0;
    const claimed = truthful ? actual : pick(PLACES.filter((place) => place !== actual), i);
    statement = `Tadi ${name} meletakkan ${obj.name} ${actual}. Benarkah benda itu ada ${claimed}?`;
    audioStatement = statement;
    correct = truthful ? 'ya' : 'tidak';
    explanation = truthful ? `Iya, benda itu ada ${actual}.` : `Benda itu ada ${actual}.`;
  }
  return scenarioCard({
    id: `MEM-${pad(idNum)}`, category: 'memory', title: 'Ingat kembali',
    question: statement.includes('Benarkah') ? statement : `${statement} Benarkah?`,
    audioText: audioStatement.includes('Benarkah') ? audioStatement : `${audioStatement} Benarkah?`,
    type: 'YA_TIDAK', options: ['ya', 'tidak'], correctAnswer: correct, explanation,
    level: levelFor(idNum), illustration: neutral(heroKindForText(statement, 'buku')),
  });
}

function memoryLisan(i, idNum) {
  const mode = i % 3;
  const name = pick(NAMES, i * 2);
  let question;
  let correctAnswer;
  let explanation;
  if (mode === 0) {
    const start = (i * 5) % THINGS.length;
    const seq = [0, 1, 2].map((offset) => THINGS[(start + offset) % THINGS.length]);
    const askIndex = i % 3;
    const askLabel = ['paling dulu', 'di tengah', 'paling akhir'][askIndex];
    question = `Tadi Ibu menyebutkan ${seq.map((item) => item.name).join(', ')}. Apa yang disebut ${askLabel}? Jawab dengan suaramu.`;
    correctAnswer = seq[askIndex].name;
    explanation = `Jawaban yang benar: ${correctAnswer}.`;
    return scenarioCard({ id: `MEM-${pad(idNum)}`, category: 'memory', title: 'Urutan benda', question, type: 'LISAN', correctAnswer, explanation, level: levelFor(idNum), illustration: neutral(['buku', 'bunga', 'lampu'].find((kind) => !seq.some((item) => item.kind === kind)) ?? 'hati') });
  }
  if (mode === 1) {
    const obj = pick(THINGS, i * 4);
    const place = pick(PLACES, i);
    question = `Tadi ${name} meletakkan ${obj.name} ${place}. Di mana benda itu sekarang? Jawab dengan suaramu.`;
    correctAnswer = place;
    explanation = `Jawaban yang benar: ${place}.`;
    return scenarioCard({ id: `MEM-${pad(idNum)}`, category: 'memory', title: 'Posisi benda', question, type: 'LISAN', correctAnswer, explanation, level: levelFor(idNum), illustration: neutral(obj.kind) });
  }
  const obj = pick(COUNT_OBJECTS, i * 3);
  const last = 3 + (i % 6);
  question = `Tadi ${name} menunjukkan ${2 + (i % 3)} ${obj.name}, lalu ${last} ${obj.name}. Berapa ${obj.name} yang ditunjukkan terakhir? Jawab dengan suaramu.`;
  const audioText = `Tadi ${name} menunjukkan ${words(2 + (i % 3))} ${obj.name}, lalu ${words(last)} ${obj.name}. Berapa ${obj.name} yang ditunjukkan terakhir? Jawab dengan suaramu.`;
  correctAnswer = String(last);
  explanation = `Jawaban yang benar: ${last}.`;
  return scenarioCard({ id: `MEM-${pad(idNum)}`, category: 'memory', title: 'Jumlah terakhir', question, audioText, type: 'LISAN', correctAnswer, explanation, level: levelFor(idNum), illustration: neutral(obj.kind) });
}

const PICTURE_SCENARIOS = {
  logika: [
    ['Hujan turun. Apa yang perlu dibawa {name}?', 'payung', 'payung', ['bola', 'buku'], 'Payung dipakai supaya tidak basah saat hujan.'],
    ['Kamar menjadi gelap. Apa yang perlu dinyalakan {name}?', 'lampu', 'lampu', ['bunga', 'air'], 'Lampu menerangi kamar yang gelap.'],
    ['{name} ingin membaca cerita. Apa yang perlu diambil {name}?', 'buku', 'buku', ['bola', 'apel'], 'Cerita dibaca dalam buku.'],
    ['Ikan hidup di dalam air. Apa tempat hidup ikan?', 'air', 'air', ['rumah', 'bola'], 'Ikan hidup di dalam air.'],
    ['Apa kendaraan yang berjalan di jalan raya?', 'mobil', 'mobil', ['ikan', 'bunga'], 'Mobil berjalan di jalan raya.'],
    ['Apa yang digunakan untuk melihat bunga di taman?', 'bunga', 'bunga', ['buku', 'lampu'], 'Bunga dilihat di taman.'],
    ['{name} haus. Apa yang perlu diminum {name}?', 'air', 'air', ['buku', 'bola'], 'Air diminum saat haus.'],
    ['Di mana {name} tidur pada malam hari?', 'rumah', 'rumah', ['air', 'mobil'], 'Tempat tidur ada di rumah.'],
  ],
  nilai: [
    ['Temanmu belum mempunyai permen. Apa yang dapat kamu bagikan kepadanya?', 'permen', 'permen', ['bola', 'buku'], 'Permen dapat dibagi kepada teman.'],
    ['Temanmu ingin membaca cerita. Apa yang dapat kamu pinjamkan?', 'buku', 'buku', ['apel', 'air'], 'Buku cerita dapat dipinjamkan kepada teman.'],
    ['Temanmu ingin bermain bersama. Apa yang dapat kamu ajak untuk bermain bersama?', 'bola', 'bola', ['buku', 'lampu'], 'Bola dipakai untuk bermain bersama.'],
    ['Temanmu sedang sakit. Apa yang dapat kamu berikan?', 'bunga', 'bunga', ['mobil', 'bola'], 'Bunga dapat diberikan kepada teman yang sakit.'],
  ],
  kemandirian: [
    ['{name} haus setelah bermain. Apa yang diambil {name} untuk minum?', 'air', 'air', ['buku', 'bola'], 'Air diambil untuk menghilangkan haus.'],
    ['{name} ingin membaca cerita. Apa yang diambil {name}?', 'buku', 'buku', ['apel', 'air'], 'Buku diambil untuk membaca cerita.'],
    ['Hujan turun saat {name} keluar rumah. Apa yang perlu dibawa {name}?', 'payung', 'payung', ['bola', 'buku'], 'Payung dibawa supaya tidak basah saat hujan.'],
    ['Kamar {name} gelap. Apa yang dinyalakan {name}?', 'lampu', 'lampu', ['bunga', 'air'], 'Lampu dinyalakan supaya kamar terang.'],
  ],
  keamanan: [
    ['Saat hujan dan petir, di mana tempat yang aman untuk berada?', 'rumah', 'rumah', ['payung', 'bola'], 'Di dalam rumah adalah tempat yang aman saat hujan dan petir.'],
    ['Saat hujan turun, apa yang dipakai supaya tidak basah?', 'payung', 'payung', ['bola', 'buku'], 'Payung dipakai supaya tidak basah.'],
    ['Orang dewasa memegang tangan anak saat menyeberang. Bagian tubuh apa yang dipegang?', 'tangan', 'tangan', ['mobil', 'bola'], 'Tangan orang dewasa dipegang saat menyeberang jalan.'],
    ['Ikan hidup dengan aman di dalam apa?', 'air', 'air', ['rumah', 'mobil'], 'Ikan hidup di dalam air.'],
  ],
};

function pictureFromBank(bank, category, prefix, i, idNum) {
  const [template, correctKind, illustrationKind, distractors, explanation] = pick(bank, i);
  const name = pick(NAMES, i);
  const question = withContext(fill(template, name), Math.floor(i / bank.length));
  const options = rotateOptions([`${correctKind}:1`, ...distractors.map((kind) => `${kind}:1`)], i);
  return scenarioCard({
    id: `${prefix}-${pad(idNum)}`, category, title: 'Pilih gambar',
    question, type: 'PILIH_GAMBAR', options,
    correctAnswer: `${correctKind}:1`, explanation,
    level: levelFor(idNum), illustration: neutral(illustrationKind),
  });
}

function yesNoFromBank(trueBank, falseBank, category, prefix, i, idNum) {
  const truthful = i % 2 === 0;
  const rawStatement = fill(pick(truthful ? trueBank : falseBank, Math.floor(i / 2)), pick(NAMES, i));
  const statement = withContext(rawStatement, Math.floor(i / 2));
  return scenarioCard({
    id: `${prefix}-${pad(idNum)}`, category, title: 'Benar atau tidak',
    question: `${statement} Benarkah?`, type: 'YA_TIDAK', options: ['ya', 'tidak'],
    correctAnswer: truthful ? 'ya' : 'tidak',
    explanation: truthful ? `Iya. ${statement}` : `Tidak. ${statement} Pernyataan itu tidak benar.`,
    level: levelFor(idNum), illustration: neutral(heroKindForText(statement, categoryHeroFallback(category))),
  });
}

function lisanFromBank(bank, category, prefix, i, idNum) {
  const [template, correctAnswer, explanation, kind] = pick(bank, i);
  const prompted = withContext(fill(template, pick(NAMES, i)), 1 + Math.floor(i / bank.length));
  return scenarioCard({
    id: `${prefix}-${pad(idNum)}`, category, title: 'Jawab lisan',
    question: `${prompted} Jawab dengan suaramu.`,
    type: 'LISAN', correctAnswer,
    explanation: explanation ?? `Jawaban yang benar: ${correctAnswer}.`,
    level: levelFor(idNum), illustration: neutral(kind),
  });
}

const LOGIC_TRUE = [
  'Ikan hidup di dalam air.', 'Bola bentuknya bulat.', 'Buku dibaca untuk membaca cerita.',
  'Mobil berjalan di jalan raya.', 'Payung dipakai saat hujan.', 'Lampu menerangi kamar yang gelap.',
  'Bunga tumbuh di taman.', 'Kucing mempunyai ekor.', 'Apel dapat dimakan.', 'Air diminum saat haus.',
  'Rumah adalah tempat tinggal.', 'Semangka mempunyai kulit yang hijau.',
  'Matahari terbit pada pagi hari.', 'Es terasa dingin saat dipegang.', 'Buku mempunyai halaman.',
  'Kaki digunakan untuk berjalan.', 'Tangan digunakan untuk memegang benda.', 'Ikan berenang dengan siripnya.',
];
const LOGIC_FALSE = [
  'Ikan dapat terbang di awan.', 'Buku dapat dimakan.', 'Mobil berenang di kolam.',
  'Bola mempunyai ekor.', 'Payung diminum seperti air.', 'Lampu dapat dimakan.',
  'Bunga menggonggong seperti anjing.', 'Kucing dapat terbang.', 'Rumah dapat dimakan.',
  'Apel berwarna ungu terang.', 'Es terasa panas.', 'Matahari terbit pada tengah malam.',
  'Kaki digunakan untuk membaca.', 'Buku mempunyai sirip untuk berenang.', 'Semangka tumbuh di dalam air.',
  'Mobil mempunyai sayap untuk terbang.', 'Lampu tumbuh di taman.', 'Bunga mengeluarkan suara seperti kucing.',
];
const LOGIC_LISAN = [
  ['Hujan turun deras. Apa yang perlu dibawa {name} saat keluar rumah?', 'payung', 'Jawaban yang benar: payung.', 'payung'],
  ['Kamar {name} menjadi gelap. Apa yang perlu dinyalakan?', 'lampu', 'Jawaban yang benar: lampu.', 'lampu'],
  ['{name} haus setelah bermain. Apa yang perlu diminum?', 'air', 'Jawaban yang benar: air.', 'air'],
  ['{name} ingin membaca cerita. Apa yang perlu diambil?', 'buku', 'Jawaban yang benar: buku.', 'buku'],
  ['Di mana ikan hidup?', 'di dalam air', 'Jawaban yang benar: di dalam air.', 'air'],
  ['Di mana {name} tidur pada malam hari?', 'di rumah', 'Jawaban yang benar: di rumah.', 'rumah'],
  ['Apa yang digunakan {name} untuk berjalan?', 'kaki', 'Jawaban yang benar: kaki.', 'tangan'],
  ['Apa yang digunakan {name} untuk memegang pensil?', 'tangan', 'Jawaban yang benar: tangan.', 'tangan'],
];

const NILAI_TRUE = [
  '{name} membagi permen kepada teman.', 'Berbagi makanan dengan teman adalah perbuatan baik.',
  'Mengatakan yang sebenarnya adalah sikap jujur.', 'Menghibur teman yang sedih adalah sikap baik.',
  '{name} mengucapkan terima kasih setelah menerima bantuan.', '{name} meminta maaf setelah tidak sengaja mendorong teman.',
  'Meminjamkan buku kepada teman termasuk berbagi.', 'Menolong teman yang kesulitan adalah perbuatan baik.',
  '{name} tidak mengambil mainan teman tanpa izin.', 'Merawat hewan dengan lembut adalah sikap baik.',
  'Mengakui kesalahan adalah sikap jujur.', '{name} memberi bunga kepada teman yang sakit.',
];
const NILAI_FALSE = [
  '{name} mengambil permen teman tanpa izin.', 'Berbohong setelah memecahkan gelas adalah perbuatan baik.',
  'Membiarkan teman yang sedih sendirian adalah sikap baik.', '{name} tidak perlu meminta maaf setelah mendorong teman.',
  'Memukul kucing yang sedang tidur adalah perbuatan baik.', 'Mengambil buku teman tanpa izin adalah sikap jujur.',
  '{name} mengejek teman yang terjatuh.', 'Menyembunyikan kesalahan adalah sikap jujur.',
  '{name} tidak mau berbagi mainan sama sekali.', 'Membiarkan sampah di kelas setiap hari adalah kebiasaan baik.',
];
const NILAI_LISAN = [
  ['Ibu memberikan buku kepadamu. Apa yang sebaiknya kamu katakan?', 'Terima kasih, Bunda', 'Jawaban yang benar: terima kasih, Bunda.', 'buku'],
  ['Kamu tidak sengaja mendorong teman. Apa yang sebaiknya kamu katakan?', 'Maaf, aku tidak sengaja', 'Jawaban yang benar: maaf, aku tidak sengaja.', 'tangan'],
  ['Temanmu sedih karena mainannya rusak. Apa yang dapat kamu katakan kepadanya?', 'Kamu tidak sendirian', 'Jawaban yang benar: kamu tidak sendirian.', 'hati'],
  ['Kamu tidak sengaja memecahkan gelas. Apa yang sebaiknya kamu katakan kepada Ibu?', 'Aku yang memecahkan gelas itu', 'Jawaban yang benar: aku yang memecahkan gelas itu.', 'hati'],
  ['Temanmu membutuhkan bantuan membawa buku. Apa yang dapat kamu katakan?', 'Biar aku bantu', 'Jawaban yang benar: biar aku bantu.', 'buku'],
  ['Kamu menerima permen dari teman. Apa yang sebaiknya kamu katakan?', 'Terima kasih', 'Jawaban yang benar: terima kasih.', 'permen'],
];

const KEMANDIRIAN_TRUE = [
  '{name} memakai sepatu sendiri sebelum berangkat.', 'Mencuci tangan sebelum makan adalah kebiasaan baik.',
  '{name} merapikan mainan setelah bermain.', 'Meminta tolong kepada orang dewasa termasuk kemandirian.',
  '{name} mencoba lagi setelah gambarnya belum selesai.', 'Memilih baju sendiri pada pagi hari melatih kemandirian.',
  'Makan dan minum sendiri sesuai kemampuan adalah kemandirian.', '{name} membereskan buku setelah membaca.',
  'Mengambil air minum sendiri adalah contoh kemandirian.', '{name} mencoba membuka kotak bekal sendiri.',
];
const KEMANDIRIAN_FALSE = [
  '{name} langsung menyerah ketika tugasnya sulit.', 'Menunggu disuapi setiap kali makan adalah kemandirian.',
  '{name} membiarkan mainannya berserakan setiap hari.', 'Tidak mau mencoba sama sekali adalah sikap mandiri.',
  '{name} selalu menunggu orang lain memakai sepatunya.', 'Tidak mencuci tangan sebelum makan adalah kebiasaan baik.',
];
const KEMANDIRIAN_LISAN = [
  ['Kamu tidak dapat membuka botol. Apa yang dapat kamu katakan?', 'Minta tolong kepada Ibu atau Ayah', 'Jawaban yang benar: minta tolong kepada Ibu atau Ayah.', 'tangan'],
  ['Sebelum makan, apa yang sebaiknya kamu lakukan?', 'Cuci tangan dulu', 'Jawaban yang benar: cuci tangan dulu.', 'tangan'],
  ['Kamu haus dan ingin minum. Apa yang dapat kamu katakan?', 'Bunda, saya haus. Boleh minum?', 'Jawaban yang benar: Bunda, saya haus. Boleh minum?', 'air'],
  ['Mainanmu berserakan setelah bermain. Apa yang sebaiknya kamu lakukan?', 'Merapikan mainan sendiri', 'Jawaban yang benar: merapikan mainan sendiri.', 'bola'],
  ['Kamu tidak dapat memakai sepatu sendiri. Apa yang dapat kamu lakukan?', 'Minta bantuan kepada orang dewasa', 'Jawaban yang benar: minta bantuan kepada orang dewasa.', 'tangan'],
  ['Gambar puzzle-mu belum selesai. Apa yang sebaiknya kamu lakukan?', 'Mencoba lagi', 'Jawaban yang benar: mencoba lagi.', 'puzzle'],
  ['Kamu ingin memakai sepatu sendiri. Apa yang sebaiknya kamu lakukan?', 'Memakai sepatu sendiri semampumu', 'Jawaban yang benar: memakai sepatu sendiri semampumu.', 'tangan'],
  ['Setelah makan, apa yang sebaiknya kamu lakukan?', 'Mencuci tangan dan berkumur', 'Jawaban yang benar: mencuci tangan dan berkumur.', 'tangan'],
];

const KEAMANAN_TRUE = [
  'Kamu tidak boleh bermain dekat kolam tanpa pengawasan orang dewasa.',
  'Kamu tidak boleh ikut pergi dengan orang yang belum dikenal.',
  'Kamu harus melihat kiri dan kanan sebelum menyeberang jalan.',
  'Kamu tidak boleh menyentuh air panas.',
  'Kamu tidak boleh bermain dengan api atau korek api.',
  'Kamu tidak boleh membuka pintu untuk orang yang belum dikenal.',
  'Saat hujan dan petir, kamu sebaiknya berada di dalam rumah.',
  'Kamu harus menghafal nomor telepon orang tuamu.',
  'Kamu harus memegang tangan orang dewasa saat menyeberang jalan.',
  'Kamu tidak boleh bermain di jalan raya.',
];
const KEAMANAN_FALSE = [
  'Kamu boleh bermain dekat kolam tanpa pengawasan orang dewasa.',
  'Kamu boleh ikut pergi dengan orang asing yang memberi permen.',
  'Kamu boleh menyeberang jalan tanpa melihat kiri dan kanan.',
  'Kamu boleh menyentuh air panas dengan tangan kosong.',
  'Kamu boleh bermain dengan korek api.',
  'Kamu boleh membuka pintu untuk orang yang belum dikenal.',
  'Saat hujan dan petir, kamu boleh bermain di bawah pohon.',
  'Kamu boleh bermain di jalan raya bersama teman.',
  'Kamu boleh membagikan alamat rumah kepada orang asing.',
  'Kamu boleh berlari keluar rumah tanpa memberi tahu orang dewasa.',
];
const KEAMANAN_LISAN = [
  ['Sebelum menyeberang jalan, apa yang harus kamu lakukan?', 'Lihat kiri dan kanan, lalu pegang tangan orang dewasa', 'Jawaban yang benar: lihat kiri dan kanan, lalu pegang tangan orang dewasa.', 'mobil'],
  ['Orang asing mengajakmu pergi. Apa yang sebaiknya kamu lakukan?', 'Tidak ikut dan panggil orang dewasa', 'Jawaban yang benar: tidak ikut dan panggil orang dewasa.', 'tangan'],
  ['Ibu tidak ada di rumah dan orang asing mengetuk pintu. Apa yang sebaiknya kamu lakukan?', 'Jangan buka pintu dan panggil orang dewasa', 'Jawaban yang benar: jangan buka pintu dan panggil orang dewasa.', 'rumah'],
  ['Tempat air itu panas. Apa yang sebaiknya kamu lakukan?', 'Tidak menyentuhnya dan minta bantuan orang dewasa', 'Jawaban yang benar: tidak menyentuhnya dan minta bantuan orang dewasa.', 'air'],
  ['Hujan turun dengan petir saat kamu di luar. Di mana tempat yang aman?', 'di dalam rumah', 'Jawaban yang benar: di dalam rumah.', 'rumah'],
  ['Kamu ingin bermain di luar rumah. Apa yang sebaiknya kamu lakukan terlebih dulu?', 'Memberi tahu orang dewasa', 'Jawaban yang benar: memberi tahu orang dewasa.', 'hati'],
];

function genericYesNo({ id: category, prefix }, i, idNum, trueBank, falseBank) {
  return yesNoFromBank(trueBank, falseBank, category, prefix, i, idNum);
}

const PICTURE_BANKS = {
  nilai: PICTURE_SCENARIOS.nilai,
  kemandirian: PICTURE_SCENARIOS.kemandirian,
  keamanan: PICTURE_SCENARIOS.keamanan,
};

function generateCategory(def, startNumber) {
  const out = [];
  let next = startNumber;
  const take = () => next++;

  if (def.id === 'matematika') {
    for (let i = 0; i < 40; i++) out.push(mathPicture(i, take()));
    for (let i = 0; i < 24; i++) out.push(mathYesNo(i, take()));
    for (let i = 0; i < 16; i++) out.push(mathLisan(i, take()));
    return out;
  }

  if (def.id === 'memory') {
    for (let i = 0; i < 36; i++) out.push(memoryPicture(i, take()));
    for (let i = 0; i < 37; i++) out.push(memoryYesNo(i, take()));
    for (let i = 0; i < 19; i++) out.push(memoryLisan(i, take()));
    return out;
  }

  if (def.id === 'logika') {
    const bank = PICTURE_SCENARIOS.logika;
    for (let i = 0; i < 37; i++) out.push(pictureFromBank(bank, 'logika', 'LOG', i, take()));
    for (let i = 0; i < 36; i++) out.push(genericYesNo(def, i, take(), LOGIC_TRUE, LOGIC_FALSE));
    for (let i = 0; i < 19; i++) out.push(lisanFromBank(LOGIC_LISAN, 'logika', 'LOG', i, take()));
    return out;
  }

  if (def.id === 'nilai') {
    for (let i = 0; i < 20; i++) out.push(pictureFromBank(PICTURE_SCENARIOS.nilai, 'nilai', 'NIL', i, take()));
    for (let i = 0; i < 44; i++) out.push(genericYesNo(def, i, take(), NILAI_TRUE, NILAI_FALSE));
    for (let i = 0; i < 28; i++) out.push(lisanFromBank(NILAI_LISAN, 'nilai', 'NIL', i, take()));
    return out;
  }

  if (def.id === 'kemandirian') {
    for (let i = 0; i < 20; i++) out.push(pictureFromBank(PICTURE_SCENARIOS.kemandirian, 'kemandirian', 'KEM', i, take()));
    for (let i = 0; i < 35; i++) out.push(genericYesNo(def, i, take(), KEMANDIRIAN_TRUE, KEMANDIRIAN_FALSE));
    for (let i = 0; i < 37; i++) out.push(lisanFromBank(KEMANDIRIAN_LISAN, 'kemandirian', 'KEM', i, take()));
    return out;
  }

  for (let i = 0; i < 20; i++) out.push(pictureFromBank(PICTURE_SCENARIOS.keamanan, 'keamanan', 'AAM', i, take()));
  for (let i = 0; i < 53; i++) out.push(genericYesNo(def, i, take(), KEAMANAN_TRUE, KEAMANAN_FALSE));
  for (let i = 0; i < 19; i++) out.push(lisanFromBank(KEAMANAN_LISAN, 'keamanan', 'AAM', i, take()));
  return out;
}

// ---------- Terjemahan Inggris (Fase 2: Matematika + Memory) ----------
const OBJECT_EN = {
  apel: ['apple', 'apples'], semangka: ['watermelon', 'watermelons'], jeruk: ['orange', 'oranges'],
  bola: ['ball', 'balls'], buku: ['book', 'books'], ikan: ['fish', 'fish'], permen: ['candy', 'candies'],
  bunga: ['flower', 'flowers'], kucing: ['cat', 'cats'], mobil: ['car', 'cars'], payung: ['umbrella', 'umbrellas'],
  lampu: ['lamp', 'lamps'], rumah: ['house', 'houses'], air: ['water', 'water'], baju: ['shirt', 'shirts'],
  kursi: ['chair', 'chairs'], meja: ['table', 'tables'],
};
const PLACE_EN = {
  'di atas meja': 'on the table', 'di bawah meja': 'under the table', 'di bawah kursi': 'under the chair',
  'di atas buku': 'on the book', 'di atas kursi': 'on the chair', 'di dalam kotak': 'in the box',
  'di dalam air': 'in the water',
};
const PLACE_PREP_EN = {
  meja: 'on the table', kotak: 'in the box', keranjang: 'in the basket', piring: 'on the plate', kursi: 'on the chair',
};
const COLOR_EN = { merah: 'red', biru: 'blue', kuning: 'yellow', hijau: 'green' };
const NUMBER_WORDS_EN = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
];
const LABEL_EN = { 'paling dulu': 'first', 'lebih dulu': 'first', 'di tengah': 'in the middle', 'paling akhir': 'last' };
const NAME_EN = { Ibu: 'Mother', Ayah: 'Dad' };
const CONTEXT_EN = [
  ['Pada pagi hari', 'In the morning'], ['Pada siang hari', 'In the afternoon'], ['Pada sore hari', 'In the evening'],
  ['Pada malam hari', 'At night'], ['Setelah bermain', 'After playing'], ['Sebelum makan', 'Before eating'],
  ['Setelah makan', 'After eating'],
];

const enName = (word) => NAME_EN[word] ?? word;
const enObj = (idWord) => OBJECT_EN[idWord]?.[0] ?? idWord;
const enObjPlural = (idWord, nToken) => {
  const pair = OBJECT_EN[idWord];
  if (!pair) return idWord;
  return nToken === 'one' || nToken === '1' ? pair[0] : pair[1];
};
const enList = (listText) => {
  const items = listText.split(',').map((item) => enObj(item.trim()));
  if (items.length < 2) return items.join(', ');
  return `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`;
};
const capFirst = (text) => (text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : text);

function convertNumberWords(text) {
  let out = text;
  for (let n = 20; n >= 11; n--) {
    out = out.replace(new RegExp(`\\b${NUMBER_WORDS[n]}\\b`, 'gi'), NUMBER_WORDS_EN[n]);
  }
  for (let n = 10; n >= 0; n--) {
    out = out.replace(new RegExp(`\\b${NUMBER_WORDS[n]}\\b`, 'gi'), NUMBER_WORDS_EN[n]);
  }
  return out;
}

const EXACT_EN = {
  'Tadi aku bilang: bangun tidur, sikat gigi, lalu sarapan.': 'Earlier, I said: wake up, brush my teeth, then eat breakfast.',
  'Benarkah aku sikat gigi sebelum sarapan?': 'Did I brush my teeth before breakfast?',
  'Iya, aku sikat gigi dulu sebelum sarapan.': 'Yes, I brushed my teeth before breakfast.',
  'Tadi kucing tidur di atas kursi, lalu pindah ke bawah meja.': 'Earlier, the cat slept on the chair, then moved under the table.',
  'Jawaban yang benar: Ya.': 'The correct answer is: Yes.',
  'Jawaban yang benar: Tidak.': 'The correct answer is: No.',
  'Pernyataan itu tidak benar.': 'That statement is not correct.',
  'Coba jawab dengan suaramu.': 'Try answering out loud.',
  'Jawab dengan suaramu.': 'Answer out loud.',
  'Jawab dengan suaramu, Ya atau Tidak.': 'Answer out loud, Yes or No.',
};

const SENTENCE_PATTERNS = [
  [/^Tadi (\w+) sebut: (.+)\.$/, (m) => `Earlier, ${enName(m[1])} said: ${enList(m[2])}.`],
  [/^Tadi (\w+) membaca urutan ini: (.+)\.$/, (m) => `Earlier, ${enName(m[1])} read this order: ${enList(m[2])}.`],
  [/^Apa yang dibaca (\w+ \w+)\?$/, (m) => `What was read ${LABEL_EN[m[1]] ?? m[1]}?`],
  [/^Yang dibaca (.+?) adalah (\w+)\.$/, (m) => `The one read ${LABEL_EN[m[1]] ?? m[1]} was the ${enObj(m[2])}.`],
  [/^Yang disebut (.+?) adalah (\w+)\.$/, (m) => `The one mentioned ${LABEL_EN[m[1]] ?? m[1]} is the ${enObj(m[2])}.`],
  [/^Apa yang disebut (.+?)\?$/, (m) => `What was mentioned ${LABEL_EN[m[1]] ?? m[1]}?`],
  [/^Tadi Ibu menyebutkan (.+)\.$/, (m) => `Earlier, Mother mentioned ${enList(m[1])}.`],
  [/^Tadi urutannya (.+)\.$/, (m) => `Earlier, the order was ${enList(m[1])}.`],
  [/^Urutan yang benar adalah (.+)\.$/, (m) => `The correct order is ${enList(m[1])}.`],
  [/^(\w+) disebut (.+?)\.$/, (m) => `The ${enObj(m[1])} was mentioned ${LABEL_EN[m[2]] ?? m[2]}.`],
  [/^Iya, (\w+) memang disebut (.+?)\.$/, (m) => `Yes, the ${enObj(m[1])} was mentioned ${LABEL_EN[m[2]] ?? m[2]}.`],
  [/^Tadi (\w+) datang dulu, baru (\w+)\.$/, (m) => `Earlier, ${enName(m[1])} came first, then ${enName(m[2])}.`],
  [/^(\w+) datang lebih dulu, baru (\w+)\.$/, (m) => `${enName(m[1])} came first, then ${enName(m[2])}.`],
  [/^Benarkah (\w+) datang lebih dulu\?$/, (m) => `Did ${enName(m[1])} come first?`],
  [/^Baju (\w+) warnanya (\w+), bukan (\w+)\.$/, (m) => `${enName(m[1])}'s shirt is ${COLOR_EN[m[2]] ?? m[2]}, not ${COLOR_EN[m[3]] ?? m[3]}.`],
  [/^Benarkah (\w+)nya (\w+)\?$/, (m) => (COLOR_EN[m[2]] ? `Is the ${enObj(m[1])} ${COLOR_EN[m[2]]}?` : null)],
  [/^Sudah ada (\S+) (\w+)\.$/, (m) => `There are already ${m[1]} ${enObjPlural(m[2], m[1])}.`],
  [/^Tadi (\w+) pakai (\w+) (\w+)\.$/, (m) => `Earlier, ${enName(m[1])} wore a ${COLOR_EN[m[3]] ?? m[3]} ${enObj(m[2])}.`],
  [/^Yang terakhir ditunjukkan (\w+) ada (\S+) (\w+)\.$/, (m) => `The last ones ${enName(m[1])} showed were ${m[2]} ${enObjPlural(m[3], m[2])}.`],
  [/^Yang ditunjukkan terakhir ada (\S+) (\w+)\.$/, (m) => `The last ones shown were ${m[1]} ${enObjPlural(m[2], m[1])}.`],
  [/^Berapa (\w+) yang ditunjukkan terakhir\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} were shown last?`],
  [/^Tadi (\w+) menunjukkan (\S+) (\w+), lalu (\S+) (\w+)\.$/, (m) => `Earlier, ${enName(m[1])} showed ${m[2]} ${enObjPlural(m[3], m[2])}, then ${m[4]} ${enObjPlural(m[5], m[4])}.`],
  [/^Tadi (\w+) menunjukkan (\S+) (\w+)\.$/, (m) => `Earlier, ${enName(m[1])} showed ${m[2]} ${enObjPlural(m[3], m[2])}.`],
  [/^Tadi (\w+) meletakkan (\w+) (.+)\.$/, (m) => (PLACE_EN[m[3].trim()] ? `Earlier, ${enName(m[1])} put the ${enObj(m[2])} ${PLACE_EN[m[3].trim()]}.` : null)],
  [/^Di mana (\w+) sekarang\?$/, (m) => `Where is the ${enObj(m[1])} now?`],
  [/^Di mana benda itu sekarang\?$/, () => 'Where is the object now?'],
  [/^(\w+) punya (\S+) (\w+)\.$/, (m) => `${enName(m[1])} has ${m[2]} ${enObjPlural(m[3], m[2])}.`],
  [/^(\w+) mempunyai (\S+) (\w+)\.$/, (m) => `${enName(m[1])} has ${m[2]} ${enObjPlural(m[3], m[2])}.`],
  [/^Ibu memberi (\S+) (\w+) lagi\.$/, (m) => `Mother gives ${m[1]} more ${enObjPlural(m[2], m[1])}.`],
  [/^(\w+) kasih (\S+) lagi\.$/, (m) => `${enName(m[1])} gives ${m[2]} more.`],
  [/^Lalu (\w+) membeli (\S+) (\w+) lagi\.$/, (m) => `Then ${enName(m[1])} buys ${m[2]} more ${enObjPlural(m[3], m[2])}.`],
  [/^Lalu membeli (\S+) (\w+) lagi\.$/, (m) => `Then ${m[1]} more ${enObjPlural(m[2], m[1])} are bought.`],
  [/^(\w+) membeli (\S+) (\w+) lagi\.$/, (m) => `${enName(m[1])} buys ${m[2]} more ${enObjPlural(m[3], m[2])}.`],
  [/^(\w+) membeli (\S+) (\w+)\.$/, (m) => `${enName(m[1])} buys ${m[2]} ${enObjPlural(m[3], m[2])}.`],
  [/^Dia beli (\S+) lagi\.$/, (m) => `${capFirst(m[1])} more are bought.`],
  [/^Di (\w+) ada (\S+) (\w+)\.$/, (m) => (PLACE_PREP_EN[m[1]] ? `There are ${m[2]} ${enObjPlural(m[3], m[2])} ${PLACE_PREP_EN[m[1]]}.` : null)],
  [/^Ada (\S+) (\w+) di (\w+)\.$/, (m) => (PLACE_PREP_EN[m[3]] ? `There are ${m[1]} ${enObjPlural(m[2], m[1])} ${PLACE_PREP_EN[m[3]]}.` : null)],
  [/^Ada (\S+) (\w+)\.$/, (m) => `There are ${m[1]} ${enObjPlural(m[2], m[1])}.`],
  [/^Ditambah (\S+) (\w+)\.$/, (m) => `Plus ${m[1]} ${enObjPlural(m[2], m[1])}.`],
  [/^Diambil (\S+) (\w+)\.$/, (m) => `${capFirst(m[1])} ${enObjPlural(m[2], m[1])} are taken.`],
  [/^Diberikan kepada teman sebanyak (\S+) (\w+)\.$/, (m) => `${capFirst(m[1])} ${enObjPlural(m[2], m[1])} are given to a friend.`],
  [/^Sebanyak (\S+) (\w+) diberikan kepada teman\.$/, (m) => `${capFirst(m[1])} ${enObjPlural(m[2], m[1])} are given to a friend.`],
  [/^Dipakai (\S+) (\w+)\.$/, (m) => `${capFirst(m[1])} ${enObjPlural(m[2], m[1])} are used.`],
  [/^Dipinjamkan (\S+) (\w+)\.$/, (m) => `${capFirst(m[1])} ${enObjPlural(m[2], m[1])} are lent.`],
  [/^(\w+) tambahkan (\S+)\.$/, (m) => `${enName(m[1])} adds ${m[2]} more.`],
  [/^Datang (\S+) (\w+) lagi\.$/, (m) => `${capFirst(m[1])} more ${enObjPlural(m[2], m[1])} come.`],
  [/^Kamu makan (\S+) (\w+)\.$/, (m) => `You eat ${m[1]} ${enObjPlural(m[2], m[1])}.`],
  [/^(\w+) makan (\S+) (\w+)\.$/, (m) => `${enName(m[1])} eats ${m[2]} ${enObjPlural(m[3], m[2])}.`],
  [/^Berapa (\w+) yang dimiliki (\w+) sekarang\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} does ${enName(m[2])} have now?`],
  [/^Berapa jumlah (\w+) (\w+)\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} does ${enName(m[2])} have?`],
  [/^Berapa (\w+) di (\w+) sekarang\?$/, (m) => (PLACE_PREP_EN[m[2]] ? `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} are ${PLACE_PREP_EN[m[2]]} now?` : null)],
  [/^Sisa berapa (\w+) (\w+)\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} does ${enName(m[2])} have left?`],
  [/^Sisa berapa (\w+)\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} are left?`],
  [/^Kurang berapa lagi (\w+)nya\?$/, (m) => `How many more ${OBJECT_EN[m[1]]?.[1] ?? m[1]} are needed?`],
  [/^Sekarang ada berapa\?$/, () => 'How many are there now?'],
  [/^Jadi berapa\?$/, () => 'How many are there in all?'],
  [/^Jumlahnya berapa\?$/, () => 'How many are there in all?'],
  [/^Berapa jumlah semua (\w+) mereka\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} do they have in all?`],
  [/^Berapa jumlah seluruh (\w+) mereka\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} do they have in all?`],
  [/^Berapa semua (\w+) (\w+)\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} does ${enName(m[2])} have in all?`],
  [/^Berapa (\w+)nya\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} are there?`],
  [/^Berapa (\w+)\?$/, (m) => `How many ${OBJECT_EN[m[1]]?.[1] ?? m[1]} are there?`],
  [/^Apakah (\S+) lebih besar dari (\S+)\?$/, (m) => `Is ${m[1]} greater than ${m[2]}?`],
  [/^Apakah (\S+) lebih kecil dari (\S+)\?$/, (m) => `Is ${m[1]} smaller than ${m[2]}?`],
  [/^Apakah (\S+) lebih sedikit dari (\S+)\?$/, (m) => `Is ${m[1]} smaller than ${m[2]}?`],
  [/^Apakah (\S+) (\w+) sama banyaknya dengan (\S+) (\w+)\?$/, (m) => `Are ${m[1]} ${enObjPlural(m[2], m[1])} equal to ${m[3]} ${enObjPlural(m[4], m[3])}?`],
  [/^Apakah (\S+) ditambah (\S+) sama dengan (\S+)\?$/, (m) => `Is ${m[1]} plus ${m[2]} equal to ${m[3]}?`],
  [/^Apakah (\S+) dikurangi (\S+) sama dengan (\S+)\?$/, (m) => `Is ${m[1]} minus ${m[2]} equal to ${m[3]}?`],
  [/^(\S+) lebih besar dari (\S+)\.$/, (m) => `${m[1]} is greater than ${m[2]}.`],
  [/^(\S+) lebih kecil dari (\S+)\.$/, (m) => `${m[1]} is smaller than ${m[2]}.`],
  [/^(\S+) lebih sedikit dari (\S+)\.$/, (m) => `${m[1]} is fewer than ${m[2]}.`],
  [/^(\S+) tidak lebih besar dari (\S+)\.$/, (m) => `${m[1]} is not greater than ${m[2]}.`],
  [/^(\S+) tidak lebih kecil dari (\S+)\.$/, (m) => `${m[1]} is not smaller than ${m[2]}.`],
  [/^(\S+) tidak sama dengan (\S+)\.$/, (m) => `${m[1]} does not equal ${m[2]}.`],
  [/^(\S+) ditambah (\S+) sama dengan (\S+), bukan (\S+)\.$/, (m) => `${m[1]} plus ${m[2]} equals ${m[3]}, not ${m[4]}.`],
  [/^(\S+) dikurangi (\S+) sama dengan (\S+), bukan (\S+)\.$/, (m) => `${m[1]} minus ${m[2]} equals ${m[3]}, not ${m[4]}.`],
  [/^(\S+) ditambah (\S+) sama dengan (\S+)\.$/, (m) => `${m[1]} plus ${m[2]} equals ${m[3]}.`],
  [/^(\S+) dikurangi (\S+) sama dengan (\S+)\.$/, (m) => `${m[1]} minus ${m[2]} equals ${m[3]}.`],
  [/^Yang benar adalah (\S+) (ditambah|dikurangi) (\S+) sama dengan (\S+)\.$/, (m) => `The correct answer is ${m[1]} ${m[2] === 'ditambah' ? 'plus' : 'minus'} ${m[3]} equals ${m[4]}.`],
  [/^Karena (\S+) (ditambah|dikurangi) (\S+) sama dengan (\S+)\.$/, (m) => `Because ${m[1]} ${m[2] === 'ditambah' ? 'plus' : 'minus'} ${m[3]} equals ${m[4]}.`],
  [/^Jawaban yang benar: (.+)\.$/, (m) => {
    const rest = m[1].trim();
    if (PLACE_EN[rest]) return `The correct answer is: ${PLACE_EN[rest]}.`;
    if (OBJECT_EN[rest]) return `The correct answer is: ${OBJECT_EN[rest][0]}.`;
    return `The correct answer is: ${rest}.`;
  }],
  [/^Iya, jumlahnya (\S+) (\w+)\.$/, (m) => `Yes, the number is ${m[1]} ${enObjPlural(m[2], m[1])}.`],
  [/^Jumlah yang ditunjukkan adalah (\S+) (\w+)\.$/, (m) => `The number shown was ${m[1]} ${enObjPlural(m[2], m[1])}.`],
  [/^Iya, benda itu ada (.+)\.$/, (m) => (PLACE_EN[m[1].trim()] ? `Yes, the object is ${PLACE_EN[m[1].trim()]}.` : null)],
  [/^Benda itu ada (.+)\.$/, (m) => (PLACE_EN[m[1].trim()] ? `The object is ${PLACE_EN[m[1].trim()]}.` : null)],
  [/^Benarkah jumlahnya (\S+)\?$/, (m) => `Is the number ${m[1]}?`],
  [/^Benarkah benda itu ada (.+)\?$/, (m) => (PLACE_EN[m[1].trim()] ? `Is the object ${PLACE_EN[m[1].trim()]}?` : null)],
];

const PHRASE_EN = [
  ['di atas meja', 'on the table'], ['di bawah meja', 'under the table'], ['di bawah kursi', 'under the chair'],
  ['di atas buku', 'on the book'], ['di atas kursi', 'on the chair'], ['di dalam kotak', 'in the box'],
  ['di dalam air', 'in the water'], ['Benarkah?', 'Is that right?'], ['Benda itu', 'The object'],
  ['benda itu', 'the object'], ['paling dulu', 'first'], ['lebih dulu', 'first'], ['paling akhir', 'last'],
  ['di tengah', 'in the middle'], ['sekarang', 'now'],
];

function translateSentenceFallback(sentence) {
  let out = sentence;
  for (const [idText, enText] of PHRASE_EN) {
    out = out.split(idText).join(enText);
  }
  for (const [idWord, [singular, plural]] of Object.entries(OBJECT_EN)) {
    out = out.replace(new RegExp(`\\b${idWord}\\b`, 'gi'), singular);
    if (singular !== plural) {
      const numberToken = `(?:\\d+|${NUMBER_WORDS_EN.slice(1).join('|')})`;
      out = out.replace(new RegExp(`\\b(${numberToken}) ${singular}\\b`, 'gi'), (whole, n) =>
        n === 'one' || n === '1' ? whole : `${n} ${plural}`,
      );
    }
  }
  for (const [idColor, enColor] of Object.entries(COLOR_EN)) {
    out = out.replace(new RegExp(`\\b${idColor}\\b`, 'gi'), enColor);
  }
  return out;
}

function translateSentenceToEn(rawSentence) {
  let sentence = rawSentence.trim();
  if (!sentence) return sentence;
  if (EXACT_EN[sentence]) return EXACT_EN[sentence];

  let prefix = '';
  for (const [idContext, enContext] of CONTEXT_EN) {
    if (sentence.startsWith(`${idContext},`)) {
      prefix = `${enContext}, `;
      sentence = sentence.slice(idContext.length + 1).trim();
      break;
    }
  }

  const converted = convertNumberWords(sentence);
  for (const [pattern, build] of SENTENCE_PATTERNS) {
    const match = converted.match(pattern);
    if (match) {
      const built = build(match);
      if (built) {
        if (!prefix) return built;
        const firstWord = built.split(' ')[0];
        const keepCapital = NAMES.includes(firstWord) || ['Mother', 'Dad', 'You', 'I'].includes(firstWord);
        return `${prefix}${keepCapital ? built : `${built.charAt(0).toLowerCase()}${built.slice(1)}`}`;
      }
    }
  }

  const fallback = translateSentenceFallback(converted);
  return prefix ? `${prefix}${fallback}` : fallback;
}

function translateToEn(text) {
  return text
    .split(/(?<=[.?])\s+/)
    .map((sentence) => translateSentenceToEn(sentence))
    .join(' ');
}

const INDONESIAN_RESIDUE = /\b(yang|dan|adalah|berapa|punya|mempunyai|ada|di|ke|dari|dengan|sekarang|terakhir|dulu|tengah|lagi|lebih|kurang|sisa|jumlah|tadi|ibu|ayah|kasih|beli|membeli|makan|datang|benarkah|jawab|suara|benda|ditambah|dikurangi|sama|besar|kecil|sedikit|banyaknya|semua|seluruh|mereka|teman|sebanyak|diberikan|dipakai|dipinjamkan|diambil|ditunjukkan|disebut|menyebutkan|menunjukkan|meletakkan|baru|barang|isian)\b/i;

// ---------- Mode Cerita: 10 cerita x 5 adegan ----------
// Format adegan: [narasi, pertanyaan, tipe, pilihan, jawaban benar, pembahasan, ilustrasi]
const STORIES = [
  {
    id: 'cerita-01', title: 'Pagi Hari di Rumah', description: 'Sinta bangun pagi dan bersiap pergi ke sekolah.', coverKind: 'rumah', category: 'kemandirian',
    scenes: [
      ['Mentari pagi bersinar terang. Sinta bangun tidur lalu memakai baju sekolahnya.', 'Benda apa yang dipakai Sinta untuk bersiap ke sekolah?', 'PILIH_GAMBAR', ['baju:1', 'bola:1', 'buku:1'], 'baju:1', 'Sinta memakai baju sekolah.', 'baju'],
      ['Sinta mencuci muka dan menggosok giginya. Setelah itu ia sarapan bersama Ibu.', 'Benarkah Sinta sarapan sebelum mencuci muka?', 'YA_TIDAK', ['ya', 'tidak'], 'tidak', 'Sinta mencuci muka dulu, baru sarapan.', 'air'],
      ['Di meja ada sepiring nasi dan segelas air. Sinta makan dan minum dengan lahap.', 'Benda apa yang diminum Sinta saat sarapan?', 'PILIH_GAMBAR', ['air:1', 'buku:1', 'bola:1'], 'air:1', 'Sinta minum air saat sarapan.', 'air'],
      ['Sinta sudah siap berangkat. Ia berpamitan kepada Ibu dan Ayah.', 'Benarkah Sinta berangkat tanpa pamit?', 'YA_TIDAK', ['ya', 'tidak'], 'tidak', 'Sinta berpamitan kepada Ibu dan Ayah.', 'hati'],
      ['Sinta berjalan menuju sekolah dengan gembira. Ia membawa tas kecilnya.', 'Apa yang dibawa Sinta saat berjalan ke sekolah? Coba jawab dengan suaramu.', 'LISAN', null, 'Tas sekolah', 'Jawaban yang benar: tas sekolah.', 'buku'],
    ],
  },
  {
    id: 'cerita-02', title: 'Menolong Ibu di Dapur', description: 'Sinta membantu Ibu menyiapkan makanan di dapur.', coverKind: 'kue', category: 'nilai',
    scenes: [
      ['Ibu sedang memasak di dapur. Sinta melihat Ibu membawa banyak sayur.', 'Apa yang dapat dilakukan Sinta untuk membantu Ibu? Coba jawab dengan suaramu.', 'LISAN', null, 'Menolong membawa sayur', 'Jawaban yang benar: menolong membawa sayur.', 'tangan'],
      ['Sinta mengambil apel di meja untuk diantar kepada Ibu.', 'Benda apa yang diambil Sinta untuk membantu Ibu?', 'PILIH_GAMBAR', ['apel:1', 'buku:1', 'bola:1'], 'apel:1', 'Sinta mengambil apel untuk Ibu.', 'apel'],
      ['Ibu tersenyum dan mengucapkan terima kasih kepada Sinta.', 'Benarkah Ibu berterima kasih kepada Sinta?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Ibu berterima kasih karena Sinta membantu.', 'hati'],
      ['Sinta juga membantu mencuci gelas dengan air.', 'Benda apa yang digunakan Sinta untuk mencuci gelas?', 'PILIH_GAMBAR', ['air:1', 'lampu:1', 'buku:1'], 'air:1', 'Sinta mencuci gelas dengan air.', 'air'],
      ['Setelah selesai, Ibu membuatkan kue untuk Sinta.', 'Benarkah Ibu membuatkan kue untuk Sinta?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Ibu membuatkan kue untuk Sinta.', 'kue'],
    ],
  },
  {
    id: 'cerita-03', title: 'Taman yang Indah', description: 'Budi bermain dan belajar sambil melihat taman.', coverKind: 'bunga', category: 'logika',
    scenes: [
      ['Di taman tumbuh banyak bunga berwarna-warni. Budi berjalan sambil melihat bunga.', 'Benda hidup apa yang dilihat Budi di taman?', 'PILIH_GAMBAR', ['bunga:1', 'ikan:1', 'mobil:1'], 'bunga:1', 'Budi melihat bunga di taman.', 'bunga'],
      ['Seekor kucing berlari di antara bunga. Budi mengikuti kucing itu pelan-pelan.', 'Benarkah kucing berlari di taman?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Kucing itu berlari di taman.', 'kucing'],
      ['Budi melihat kupu-kupu hinggap di bunga. Ia tersenyum senang.', 'Di mana kupu-kupu hinggap? Coba jawab dengan suaramu.', 'LISAN', null, 'Di bunga', 'Jawaban yang benar: di bunga.', 'bunga'],
      ['Budi membawa bola dan bermain lempar tangkap bersama teman.', 'Benda apa yang dibawa Budi untuk bermain di taman?', 'PILIH_GAMBAR', ['bola:1', 'buku:1', 'air:1'], 'bola:1', 'Budi membawa bola ke taman.', 'bola'],
      ['Matahari mulai terik. Budi dan teman-temannya berteduh di bawah pohon.', 'Benarkah mereka berteduh karena matahari terik?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Mereka berteduh karena matahari terik.', 'bunga'],
    ],
  },
  {
    id: 'cerita-04', title: 'Hujan Turun', description: 'Rina pulang ke rumah saat hujan turun.', coverKind: 'payung', category: 'keamanan',
    scenes: [
      ['Awan hitam datang. Hujan mulai turun dengan deras.', 'Benda apa yang perlu dibawa Rina saat hujan turun?', 'PILIH_GAMBAR', ['payung:1', 'buku:1', 'bola:1'], 'payung:1', 'Payung dipakai supaya tidak basah saat hujan.', 'payung'],
      ['Rina membuka payungnya agar tidak basah kuyup.', 'Benarkah payung membuat Rina tidak basah?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Payung melindungi Rina dari hujan.', 'payung'],
      ['Jalan menjadi licin karena air hujan.', 'Apa yang harus dilakukan Rina saat jalan licin? Coba jawab dengan suaramu.', 'LISAN', null, 'Berjalan pelan-pelan', 'Jawaban yang benar: berjalan pelan-pelan.', 'air'],
      ['Rina sampai di rumah dengan selamat. Ia mengganti baju yang sedikit basah.', 'Di mana Rina sampai dengan selamat?', 'PILIH_GAMBAR', ['rumah:1', 'bola:1', 'buku:1'], 'rumah:1', 'Rina sampai di rumah dengan selamat.', 'rumah'],
      ['Ibu membuatkan teh hangat untuk Rina.', 'Benarkah Ibu membuatkan minuman hangat untuk Rina?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Ibu membuatkan teh hangat untuk Rina.', 'air'],
    ],
  },
  {
    id: 'cerita-05', title: 'Hari Pertama di Sekolah', description: 'Dodi menjalani hari pertamanya di sekolah.', coverKind: 'buku', category: 'kemandirian',
    scenes: [
      ['Dodi pertama kali masuk sekolah. Ia memakai baju baru dan membawa buku.', 'Benda apa yang dibawa Dodi ke sekolah?', 'PILIH_GAMBAR', ['buku:1', 'bola:1', 'ikan:1'], 'buku:1', 'Dodi membawa buku ke sekolah.', 'buku'],
      ['Di kelas, Dodi bertemu teman-teman baru dan gurunya.', 'Benarkah Dodi bertemu teman baru di kelas?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Dodi bertemu teman-teman baru di kelas.', 'hati'],
      ['Guru membacakan cerita. Dodi mendengarkan dengan tenang.', 'Apa yang dilakukan Dodi saat guru bercerita? Coba jawab dengan suaramu.', 'LISAN', null, 'Mendengarkan dengan tenang', 'Jawaban yang benar: mendengarkan dengan tenang.', 'buku'],
      ['Saat istirahat, Dodi bermain bola bersama teman.', 'Benda apa yang dipakai Dodi saat istirahat?', 'PILIH_GAMBAR', ['bola:1', 'air:1', 'lampu:1'], 'bola:1', 'Dodi bermain bola saat istirahat.', 'bola'],
      ['Pulang sekolah, Dodi bercerita kepada Ibu tentang harinya.', 'Benarkah Dodi pulang sekolah dengan gembira?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Dodi bercerita dengan gembira kepada Ibu.', 'hati'],
    ],
  },
  {
    id: 'cerita-06', title: 'Kucing Peliharaan', description: 'Mira merawat kucing kecil kesayangannya.', coverKind: 'kucing', category: 'nilai',
    scenes: [
      ['Mira mempunyai kucing kecil bernama Momo. Momo berbulu lembut dan lucu.', 'Hewan apa peliharaan Mira?', 'PILIH_GAMBAR', ['kucing:1', 'ikan:1', 'bunga:1'], 'kucing:1', 'Peliharaan Mira adalah kucing.', 'kucing'],
      ['Setiap pagi Mira memberi makan Momo.', 'Benarkah Mira memberi makan Momo setiap pagi?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Mira memberi makan Momo setiap pagi.', 'kucing'],
      ['Momo suka bermain dengan bola benang.', 'Benda apa yang dipakai Momo untuk bermain?', 'PILIH_GAMBAR', ['bola:1', 'buku:1', 'air:1'], 'bola:1', 'Momo bermain dengan bola.', 'bola'],
      ['Suatu hari Momo terlihat sedih dan tidak mau makan.', 'Apa yang dilakukan Mira saat Momo tidak mau makan? Coba jawab dengan suaramu.', 'LISAN', null, 'Mira merawat dan memeriksa Momo', 'Jawaban yang benar: Mira merawat dan memeriksa Momo.', 'kucing'],
      ['Momo sehat kembali dan berlari-lari di halaman.', 'Benarkah Momo sehat kembali?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Momo sehat kembali.', 'kucing'],
    ],
  },
  {
    id: 'cerita-07', title: 'Berbagi dengan Teman', description: 'Lala berbagi permen dan jeruk dengan teman-temannya.', coverKind: 'permen', category: 'nilai',
    scenes: [
      ['Lala membawa permen untuk dibagikan kepada teman-temannya.', 'Benda apa yang dibawa Lala untuk teman-temannya?', 'PILIH_GAMBAR', ['permen:1', 'buku:1', 'bola:1'], 'permen:1', 'Lala membawa permen untuk teman-temannya.', 'permen'],
      ['Lala membagikan permen satu per satu kepada teman.', 'Benarkah Lala membagikan permen dengan adil?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Lala membagikan permen dengan adil.', 'hati'],
      ['Teman-teman Lala tersenyum senang menerima permen.', 'Bagaimana perasaan teman-teman Lala? Coba jawab dengan suaramu.', 'LISAN', null, 'Senang', 'Jawaban yang benar: senang.', 'hati'],
      ['Ada juga jeruk yang dibawa Lala untuk dimakan bersama.', 'Buah apa lagi yang dibawa Lala selain permen?', 'PILIH_GAMBAR', ['jeruk:1', 'apel:1', 'buku:1'], 'jeruk:1', 'Lala juga membawa jeruk.', 'jeruk'],
      ['Lala merasa bahagia karena bisa berbagi dengan teman.', 'Benarkah berbagi membuat Lala bahagia?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Berbagi membuat Lala bahagia.', 'hati'],
    ],
  },
  {
    id: 'cerita-08', title: 'Merapikan Kamar', description: 'Raka merapikan kamarnya yang berantakan.', coverKind: 'buku', category: 'kemandirian',
    scenes: [
      ['Kamar Raka berantakan dengan buku dan mainan di mana-mana.', 'Benda apa saja yang berserakan di kamar Raka? Coba jawab dengan suaramu.', 'LISAN', null, 'Buku dan mainan', 'Jawaban yang benar: buku dan mainan.', 'buku'],
      ['Raka mulai mengumpulkan buku-bukunya ke rak.', 'Benda apa yang dikumpulkan Raka ke rak?', 'PILIH_GAMBAR', ['buku:1', 'bola:1', 'air:1'], 'buku:1', 'Raka mengumpulkan buku ke rak.', 'buku'],
      ['Bola-bola Raka dimasukkan ke dalam kotak mainan.', 'Benarkah bola dimasukkan ke kotak mainan?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Bola dimasukkan ke kotak mainan.', 'bola'],
      ['Raka juga melipat baju kotornya.', 'Benda apa yang dilipat Raka?', 'PILIH_GAMBAR', ['baju:1', 'buku:1', 'bunga:1'], 'baju:1', 'Raka melipat bajunya.', 'baju'],
      ['Kamar Raka kini bersih dan rapi. Raka tersenyum puas.', 'Benarkah kamar Raka kini bersih dan rapi?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Kamar Raka kini bersih dan rapi.', 'rumah'],
    ],
  },
  {
    id: 'cerita-09', title: 'Pasar Pagi', description: 'Ibu berbelanja di pasar pagi bersama anaknya.', coverKind: 'apel', category: 'matematika',
    scenes: [
      ['Ibu pergi ke pasar pagi-pagi. Di sana banyak penjual apel dan buah lainnya.', 'Benda apa yang dijual di pasar pada cerita ini?', 'PILIH_GAMBAR', ['apel:1', 'ikan:1', 'lampu:1'], 'apel:1', 'Di pasar ada penjual apel.', 'apel'],
      ['Ibu membeli dua apel di kios pertama.', 'Benarkah Ibu membeli dua apel di kios pertama?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Ibu membeli dua apel di kios pertama.', 'apel'],
      ['Di kios kedua, Ibu membeli tiga buku untuk adik di rumah.', 'Berapa buku yang dibeli Ibu di kios kedua?', 'PILIH_GAMBAR', ['buku:2', 'buku:3', 'buku:4'], 'buku:3', 'Ibu membeli 3 buku.', 'buku'],
      ['Ibu juga membeli semangka besar untuk keluarga.', 'Buah besar apa yang dibeli Ibu?', 'PILIH_GAMBAR', ['semangka:1', 'permen:1', 'buku:1'], 'semangka:1', 'Ibu membeli semangka besar.', 'semangka'],
      ['Setelah berbelanja, Ibu pulang dengan tas penuh belanjaan.', 'Apa yang dibawa Ibu pulang dari pasar? Coba jawab dengan suaramu.', 'LISAN', null, 'Tas penuh belanjaan', 'Jawaban yang benar: tas penuh belanjaan.', 'tangan'],
    ],
  },
  {
    id: 'cerita-10', title: 'Perpustakaan Kecil', description: 'Nita membaca buku di perpustakaan kecil kelasnya.', coverKind: 'buku', category: 'memory',
    scenes: [
      ['Di sudut kelas ada perpustakaan kecil dengan banyak buku cerita.', 'Benda apa yang banyak terdapat di perpustakaan kecil?', 'PILIH_GAMBAR', ['buku:1', 'bola:1', 'air:1'], 'buku:1', 'Di perpustakaan kecil banyak buku cerita.', 'buku'],
      ['Nita meminjam satu buku cerita tentang kucing.', 'Benarkah Nita meminjam buku tentang kucing?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Nita meminjam buku tentang kucing.', 'kucing'],
      ['Nita membaca buku itu di bawah pohon sambil duduk.', 'Di mana Nita membaca buku? Coba jawab dengan suaramu.', 'LISAN', null, 'Di bawah pohon', 'Jawaban yang benar: di bawah pohon.', 'buku'],
      ['Setelah selesai, Nita mengembalikan buku ke rak perpustakaan.', 'Benda apa yang dikembalikan Nita ke rak?', 'PILIH_GAMBAR', ['buku:1', 'bunga:1', 'ikan:1'], 'buku:1', 'Nita mengembalikan buku ke rak.', 'buku'],
      ['Nita berjanji akan membaca buku lagi besok.', 'Benarkah Nita ingin membaca lagi besok?', 'YA_TIDAK', ['ya', 'tidak'], 'ya', 'Nita ingin membaca lagi besok.', 'buku'],
    ],
  },
];

function storyCards() {
  const out = [];
  let num = 1;
  for (const story of STORIES) {
    story.scenes.forEach(([narration, question, type, options, correctAnswer, explanation, illKind], index) => {
      out.push({
        ...card({
          id: `CER-${pad(num++)}`,
          category: story.category,
          title: story.title,
          question,
          audioText: `${narration} ${question}`,
          type,
          options: options ?? undefined,
          correctAnswer,
          explanation,
          level: 1,
          illustration: neutral(illKind),
        }),
        storyId: story.id,
        storyTitle: story.title,
        storyDescription: story.description,
        storyCoverKind: story.coverKind,
        sceneOrder: index + 1,
        narration,
      });
    });
  }
  return out;
}

function validate(cards) {
  const problems = [];
  const ids = new Set();
  const questions = new Map();
  const byCategory = new Map();
  const allowedKinds = new Set([
    ...COUNT_OBJECTS.map((o) => o.kind), ...THINGS.map((o) => o.kind), 'hati', 'tangan', 'baju', 'kue', 'puzzle', 'api',
  ]);

  for (const item of cards) {
    if (ids.has(item.id)) problems.push(`${item.id}: duplicate id`);
    ids.add(item.id);
    const questionKey = item.question.trim().toLowerCase();
    if (questions.has(questionKey)) problems.push(`${item.id}: duplicate question of ${questions.get(questionKey)}`);
    questions.set(questionKey, item.id);
    if (!item.storyId) byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1);
    if (item.storyId) {
      if (!item.narration?.trim()) problems.push(`${item.id}: missing narration`);
      if (!Number.isInteger(item.sceneOrder) || item.sceneOrder < 1 || item.sceneOrder > 5) {
        problems.push(`${item.id}: scene order out of range`);
      }
    }
    if (!item.question?.trim() || !item.audioText?.trim() || !item.explanation?.trim()) problems.push(`${item.id}: missing text`);
    if (item.type !== 'LISAN') {
      if (!item.options?.includes(item.correctAnswer)) problems.push(`${item.id}: correct answer not in options`);
      if (new Set(item.options ?? []).size !== (item.options?.length ?? 0)) problems.push(`${item.id}: duplicate options`);
    }
    if (!allowedKinds.has(item.illustration.kind)) problems.push(`${item.id}: unknown illustration kind ${item.illustration.kind}`);
    if (item.illustration.present > item.illustration.total) problems.push(`${item.id}: illustration present exceeds total`);
    if (item.illustration.total > 12 || item.illustration.total < 1) problems.push(`${item.id}: illustration total out of range`);
    if ((item.category === 'matematika' || item.category === 'memory') && !item.storyId) {
      for (const field of ['questionEn', 'audioTextEn', 'explanationEn']) {
        if (!item[field]?.trim()) problems.push(`${item.id}: missing ${field}`);
        else if (INDONESIAN_RESIDUE.test(item[field])) problems.push(`${item.id}: Indonesian residue in ${field}: ${item[field]}`);
      }
    }
  }

  for (const def of CATEGORIES) {
    if (byCategory.get(def.id) !== 100) problems.push(`${def.id}: expected 100 cards, got ${byCategory.get(def.id) ?? 0}`);
  }
  const storyScenes = new Map();
  for (const item of cards) {
    if (!item.storyId) continue;
    const scenes = storyScenes.get(item.storyId) ?? [];
    scenes.push(item.sceneOrder);
    storyScenes.set(item.storyId, scenes);
  }
  if (storyScenes.size !== 10) problems.push(`stories: expected 10 stories, got ${storyScenes.size}`);
  for (const [storyId, orders] of storyScenes) {
    const sorted = [...orders].sort((a, b) => a - b);
    if (sorted.length !== 5 || sorted.join(',') !== '1,2,3,4,5') {
      problems.push(`${storyId}: expected scene orders 1-5, got ${sorted.join(',')}`);
    }
  }
  if (problems.length) throw new Error(`Seed validation failed:\n${problems.join('\n')}`);
}

function main() {
  const existing = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const baseIds = new Set();
  for (const def of CATEGORIES) {
    for (let n = 1; n <= def.baseCount; n++) baseIds.add(`${def.prefix}-${pad(n)}`);
  }

  const base = existing
    .filter((item) => baseIds.has(item.id))
    .map((item) => {
      const renamed = {
        ...item,
        title: item.title?.replaceAll('pisang', 'semangka').replaceAll('Pisang', 'Semangka'),
        question: item.question?.replaceAll('pisang', 'semangka').replaceAll('Pisang', 'Semangka'),
        audioText: item.audioText?.replaceAll('pisang', 'semangka').replaceAll('Pisang', 'Semangka'),
        explanation: item.explanation?.replaceAll('pisang', 'semangka').replaceAll('Pisang', 'Semangka'),
        options: item.options?.map((option) => option.replace(/^pisang:/, 'semangka:')),
        correctAnswer: item.correctAnswer?.replace(/^pisang:/, 'semangka:'),
        illustration: {
          ...item.illustration,
          kind: item.illustration.kind === 'pisang' ? 'semangka' : item.illustration.kind,
        },
      };
      const revision = REVISIONS[item.id] ?? {};
      return {
        ...renamed,
        ...revision,
        illustration: revision.illustration ?? renamed.illustration,
        options: revision.options ?? renamed.options,
      };
    });

  if (base.length !== 60) throw new Error(`Expected 60 base cards, found ${base.length}`);

  const generated = [];
  for (const def of CATEGORIES) {
    generated.push(...generateCategory(def, def.baseCount + 1));
  }

  const cards = [...base, ...generated, ...storyCards()];
  for (const item of cards) {
    if ((item.category === 'matematika' || item.category === 'memory') && !item.storyId) {
      item.questionEn = translateToEn(item.question);
      item.audioTextEn = translateToEn(item.audioText);
      item.explanationEn = translateToEn(item.explanation);
    }
  }
  validate(cards);
  fs.writeFileSync(seedPath, `${JSON.stringify(cards, null, 2)}\n`);
  console.log(`Wrote ${cards.length} cards to ${seedPath}`);
}

main();
