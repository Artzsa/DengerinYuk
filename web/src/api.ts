import type {
  AnswerResponse,
  AuthPayload,
  Card,
  CategoryId,
  CategorySummary,
  ChildProfile,
  DailyQuizStatus,
  StorySummary,
  ParentDashboard,
  Progress,
  PublicCard,
} from './types';

interface SessionPayload {
  session: {
    id: string;
    childId: string;
    categoryId: CategoryId | null;
    storyId?: string | null;
    kind?: 'regular' | 'daily';
    quizDate?: string | null;
    startedAt: string;
    endedAt: string | null;
    cardsPlayed: number;
    correctCount: number;
    starsEarned: number;
  } | null;
  cards: PublicCard[];
  locked: boolean;
  reason: 'entitlement_required' | 'completed' | 'daily_completed' | null;
  entitlementUnlocked: boolean;
}

export interface DailyQuizPayload extends SessionPayload {
  completed: boolean;
  date: string;
  streak: number;
}

export interface StorySessionPayload extends SessionPayload {
  story: {
    id: string;
    title: string;
    description: string;
    coverKind: string;
  } | null;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface CompletePayload {
  session: SessionPayload['session'];
  progress: Progress;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-DengarYuk': '1',
      ...(init.headers ?? {}),
    },
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Permintaan gagal (${response.status}).`;
    const code =
      data && typeof data === 'object' && 'code' in data && typeof data.code === 'string' ? data.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return data as T;
}

export type MePayload = AuthPayload | { user: null; children: ChildProfile[] };

export interface ImportPreview {
  totalRows: number;
  validRows: number;
  newCount: number;
  existingCount: number;
  errors: Array<{ row: number; id: string | null; field: string; message: string }>;
}

export interface ImportResult {
  inserted: number;
  updated: number;
  skipped: number;
  totalRows: number;
  audioWarnings: Array<{ id: string; row: number; message: string }>;
}

async function fileToBase64(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('File tidak dapat dibaca.'));
    reader.readAsDataURL(file);
  });
  return dataUrl.split(',')[1] ?? '';
}

export const api = {
  me: () => request<MePayload>('/api/auth/me'),

  register: (payload: {
    email: string;
    password: string;
    displayName: string;
    childName?: string;
    childAgeMonths?: number;
  }) =>
    request<AuthPayload>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    request<AuthPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST', body: '{}' }),

  categories: (childId?: string | null) =>
    request<{ categories: CategorySummary[] }>(childId ? `/api/categories?childId=${encodeURIComponent(childId)}` : '/api/categories'),

  entitlement: () => request<{ unlocked: boolean }>('/api/entitlements/me'),

  checkout: () =>
    request<{ orderId?: string; redirectUrl?: string | null; token?: string | null; unlocked: boolean }>('/api/payments/checkout', {
      method: 'POST',
      body: '{}',
    }),

  paymentStatus: (orderId: string) =>
    request<{ orderId: string; status: string; unlocked: boolean }>(`/api/payments/status/${encodeURIComponent(orderId)}`),

  children: () => request<{ children: ChildProfile[] }>('/api/children'),

  createChild: (payload: { name: string; ageMonths: number; avatarKey?: string; level?: number; silentMode?: boolean }) =>
    request<{ child: ChildProfile }>('/api/children', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateChild: (childId: string, payload: Partial<ChildProfile>) =>
    request<{ child: ChildProfile }>(`/api/children/${encodeURIComponent(childId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  progress: (childId: string) =>
    request<{ progress: Progress }>(`/api/children/${encodeURIComponent(childId)}/progress`),

  startSession: (childId: string, categoryId?: CategoryId | null) =>
    request<SessionPayload>(`/api/children/${encodeURIComponent(childId)}/sessions`, {
      method: 'POST',
      body: JSON.stringify({ categoryId: categoryId ?? null }),
    }),

  startDailyQuiz: (childId: string) =>
    request<DailyQuizPayload>(`/api/children/${encodeURIComponent(childId)}/daily-quiz`, {
      method: 'POST',
      body: '{}',
    }),

  dailyStatus: (childId: string) =>
    request<{ dailyQuiz: DailyQuizStatus }>(`/api/children/${encodeURIComponent(childId)}/daily`),

  stories: (childId: string) =>
    request<{ stories: StorySummary[] }>(`/api/children/${encodeURIComponent(childId)}/stories`),

  startStorySession: (childId: string, storyId: string) =>
    request<StorySessionPayload>(`/api/children/${encodeURIComponent(childId)}/story-sessions`, {
      method: 'POST',
      body: JSON.stringify({ storyId }),
    }),

  answer: (sessionId: string, cardId: string, answerKey: string) =>
    request<AnswerResponse>(`/api/sessions/${encodeURIComponent(sessionId)}/answers`, {
      method: 'POST',
      body: JSON.stringify({ cardId, answerKey }),
    }),

  completeSession: (sessionId: string) =>
    request<CompletePayload>(`/api/sessions/${encodeURIComponent(sessionId)}/complete`, {
      method: 'POST',
      body: '{}',
    }),

  pinStatus: () => request<{ hasPin: boolean; unlocked: boolean }>('/api/parent/pin/status'),

  setPin: (pin: string) =>
    request<{ hasPin: boolean; unlocked: boolean }>('/api/parent/pin/set', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  verifyPin: (pin: string) =>
    request<{ hasPin: boolean; unlocked: boolean }>('/api/parent/pin/verify', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  lockPin: () => request<{ unlocked: boolean }>('/api/parent/pin/lock', { method: 'POST', body: '{}' }),

  dashboard: (childId: string) =>
    request<ParentDashboard>(`/api/parent/dashboard?childId=${encodeURIComponent(childId)}`),

  adminCards: () => request<{ cards: Card[] }>('/api/admin/cards'),

  createCard: (card: Card) =>
    request<{ card: Card; audioWarning?: string | null }>('/api/admin/cards', {
      method: 'POST',
      body: JSON.stringify(card),
    }),

  updateCard: (cardId: string, card: Card) =>
    request<{ card: Card; audioWarning?: string | null }>(`/api/admin/cards/${encodeURIComponent(cardId)}`, {
      method: 'PATCH',
      body: JSON.stringify(card),
    }),

  deleteCard: (cardId: string) =>
    request<{ ok: boolean }>(`/api/admin/cards/${encodeURIComponent(cardId)}`, {
      method: 'DELETE',
      body: '{}',
    }),

  resetCards: () => request<{ cards: Card[] }>('/api/admin/reset-seed', { method: 'POST', body: '{}' }),

  exportCards: async (params: { q?: string; category?: string; type?: string; status?: string }) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value && value !== 'all') search.set(key, value);
    }
    const query = search.toString();
    const response = await fetch(`/api/admin/cards/export${query ? `?${query}` : ''}`, { credentials: 'same-origin' });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const message =
        data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error
          : `Export gagal (${response.status}).`;
      throw new ApiError(message, response.status);
    }
    return response.blob();
  },

  importPreview: async (file: File) =>
    request<ImportPreview>('/api/admin/cards/import/preview', {
      method: 'POST',
      body: JSON.stringify({ contentBase64: await fileToBase64(file) }),
    }),

  importCards: async (file: File, mode: 'upsert' | 'only_new') =>
    request<ImportResult>('/api/admin/cards/import', {
      method: 'POST',
      body: JSON.stringify({ contentBase64: await fileToBase64(file), mode }),
    }),
};
