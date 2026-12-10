export type AnswerType = 'PILIH_GAMBAR' | 'YA_TIDAK' | 'LISAN';

export type CategoryId =
  | 'matematika'
  | 'memory'
  | 'logika'
  | 'nilai'
  | 'kemandirian'
  | 'keamanan';

export type ObjectKind =
  | 'apel'
  | 'semangka'
  | 'jeruk'
  | 'bola'
  | 'buku'
  | 'ikan'
  | 'permen'
  | 'hati'
  | 'tangan'
  | 'rumah'
  | 'air'
  | 'mobil'
  | 'bunga'
  | 'kucing'
  | 'payung'
  | 'lampu'
  | 'baju'
  | 'kue'
  | 'puzzle'
  | 'api';

export interface Card {
  id: string;
  category: CategoryId;
  title: string;
  question: string;
  audioText: string;
  explanation: string;
  level: 1 | 2;
  type: AnswerType;
  /** PILIH_GAMBAR: "apel:3". YA_TIDAK: "ya" | "tidak". LISAN: tidak dipakai. */
  options?: string[];
  /** PILIH_GAMBAR / YA_TIDAK: nilai pilihan benar. LISAN: jawaban contoh untuk orang tua. */
  correctAnswer: string;
  /** Path audio pre-generate. Kosong pada prototipe → fallback speechSynthesis browser. */
  audioUrl?: string;
  imageUrl?: string;
  isPublished?: boolean;
  isFree?: boolean;
  sortOrder?: number;
  /** Adegan cerita: teks narasi yang dibacakan sebelum soal. */
  narration?: string;
  storyId?: string;
  sceneOrder?: number;
  /** Ilustrasi mengikuti isi soal: total benda, sebagian solid dan sebagian outline. */
  illustration: {
    kind: ObjectKind;
    total: number;
    present: number;
  };
}

export interface Progress {
  stars: number;
  completedIds: string[];
  correctTotal: number;
  sessions: number;
}

export interface SessionResult {
  correct: number;
  total: number;
  starsEarned: number;
  isDaily?: boolean;
  isStory?: boolean;
  streak?: number;
  recap?: Array<{ question: string; correct: boolean }>;
}

export interface StorySummary {
  id: string;
  title: string;
  description: string;
  coverKind: ObjectKind;
  sceneCount: number;
  completed: boolean;
}

export interface DailyScore {
  date: string;
  correct: number;
  total: number;
  percent: number;
}

export interface DailyQuizStatus {
  date: string;
  completedToday: boolean;
  startedToday: boolean;
  streak: number;
  lastCompletedDate: string | null;
  scoreToday?: DailyScore | null;
  lastScore?: DailyScore | null;
}

export type PublicCard = Omit<Card, 'correctAnswer' | 'explanation' | 'isPublished' | 'isFree' | 'sortOrder'>;

export interface UserAccount {
  id: string;
  email: string;
  displayName: string;
  role: 'parent' | 'admin';
  hasPin: boolean;
}

export interface ChildProfile {
  id: string;
  parentId: string;
  name: string;
  ageMonths: number;
  avatarKey: string;
  level: number;
  silentMode: boolean;
  languageMode: 'id' | 'en';
  createdAt: string;
}

export interface CategorySummary {
  id: CategoryId;
  name: string;
  sortOrder: number;
  targetCardCount: number;
  total: number;
  freeTotal: number;
  accessibleTotal: number;
  locked: boolean;
  played: number;
  available: boolean;
}

export interface AuthPayload {
  user: UserAccount;
  children: ChildProfile[];
}

export interface AnswerResponse {
  correct: boolean;
  countedCorrect: boolean;
  starsAwarded: number;
  explanation: string;
  progress: Progress;
}

export interface ParentDashboardCategory {
  id: CategoryId;
  name: string;
  total: number;
  mastered: number;
  attempts: number;
  correct: number;
  accuracy: number | null;
}

export interface ParentDashboard {
  child: ChildProfile;
  progress: Progress;
  totalCards: number;
  categories: ParentDashboardCategory[];
  weakCategory: ParentDashboardCategory | null;
  dailyQuiz?: DailyQuizStatus | null;
}

export type Screen = 'home' | 'play' | 'result' | 'paywall' | 'parent' | 'admin' | 'stories';
