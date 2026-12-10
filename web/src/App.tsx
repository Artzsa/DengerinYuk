import { useEffect, useState } from 'react';
import { api, ApiError } from './api';
import { cancelSpeech } from './speech';
import { AdminScreen } from './screens/AdminScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ParentScreen } from './screens/ParentScreen';
import { PaywallScreen } from './screens/PaywallScreen';
import { PlayScreen } from './screens/PlayScreen';
import { ResultScreen } from './screens/ResultScreen';
import { StoriesScreen } from './screens/StoriesScreen';
import type {
  AnswerResponse,
  AuthPayload,
  CategoryId,
  CategorySummary,
  ChildProfile,
  DailyQuizStatus,
  Progress,
  PublicCard,
  Screen,
  SessionResult,
  StorySummary,
  UserAccount,
} from './types';

const EMPTY_PROGRESS: Progress = {
  stars: 0,
  completedIds: [],
  correctTotal: 0,
  sessions: 0,
};

const SELECTED_CHILD_KEY = 'dengaryuk.selectedChildId';

function readStoredChildId(): string | null {
  try {
    return localStorage.getItem(SELECTED_CHILD_KEY);
  } catch {
    return null;
  }
}

function storeChildId(childId: string | null) {
  try {
    if (childId) localStorage.setItem(SELECTED_CHILD_KEY, childId);
    else localStorage.removeItem(SELECTED_CHILD_KEY);
  } catch {
    // Pilihan anak hanya preferensi UI; abaikan jika storage tidak tersedia.
  }
}

export function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(readStoredChildId);
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [entitlementUnlocked, setEntitlementUnlocked] = useState(false);
  const [progress, setProgress] = useState<Progress>(EMPTY_PROGRESS);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionCategory, setSessionCategory] = useState<CategoryId | null>(null);
  const [sessionIsDaily, setSessionIsDaily] = useState(false);
  const [sessionStoryId, setSessionStoryId] = useState<string | null>(null);
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [dailyRecap, setDailyRecap] = useState<Array<{ question: string; correct: boolean }>>([]);
  const [dailyStreak, setDailyStreak] = useState(0);
  const [dailyStatus, setDailyStatus] = useState<DailyQuizStatus | null>(null);
  const [sessionCards, setSessionCards] = useState<PublicCard[]>([]);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [starsEarned, setStarsEarned] = useState(0);
  const [starting, setStarting] = useState(false);

  const selectedChild = children.find((child) => child.id === selectedChildId) ?? null;

  const loadChildData = async (childId: string | null) => {
    if (!childId) {
      const data = await api.categories(null);
      setCategories(data.categories);
      setProgress(EMPTY_PROGRESS);
      setDailyStatus(null);
      return;
    }
    const [categoryData, progressData, dailyData] = await Promise.all([
      api.categories(childId),
      api.progress(childId),
      api.dailyStatus(childId).catch(() => null),
    ]);
    setCategories(categoryData.categories);
    setProgress(progressData.progress);
    setDailyStatus(dailyData?.dailyQuiz ?? null);
  };

  const applyAuth = async (payload: AuthPayload) => {
    setUser(payload.user);
    setChildren(payload.children);
    setEntitlementUnlocked(false);
    if (payload.user.role === 'parent') {
      try {
        const entitlement = await api.entitlement();
        setEntitlementUnlocked(entitlement.unlocked);
      } catch {
        setEntitlementUnlocked(false);
      }
    }
    const storedId = readStoredChildId();
    const chosen = payload.children.find((child) => child.id === storedId) ?? payload.children[0] ?? null;
    const nextId = chosen?.id ?? null;
    setSelectedChildId(nextId);
    storeChildId(nextId);
    await loadChildData(nextId);
    return chosen;
  };

  useEffect(() => {
    let active = true;
    api
      .me()
      .then(async (payload) => {
        if (!active || !payload.user) return;
        await applyAuth(payload);
        const params = new URLSearchParams(window.location.search);
        if (params.get('payment') === 'return') {
          try {
            const entitlement = await api.entitlement();
            if (!active) return;
            setEntitlementUnlocked(entitlement.unlocked);
            setScreen(entitlement.unlocked ? 'home' : 'paywall');
          } catch {
            if (active) setScreen('paywall');
          }
          window.history.replaceState({}, '', window.location.pathname);
        }
      })
      .catch(async () => {
        if (!active) return;
        try {
          const data = await api.categories(null);
          if (active) setCategories(data.categories);
        } catch {
          if (active) setCategories([]);
        }
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePaymentUnlocked = () => {
    setEntitlementUnlocked(true);
    void loadChildData(selectedChildId).catch(() => undefined);
    setScreen('home');
  };

  const goHome = () => {
    cancelSpeech();
    setScreen('home');
    void loadChildData(selectedChildId).catch(() => undefined);
  };

  const handleLogin = async (email: string, password: string) => {
    const payload = await api.login(email, password);
    await applyAuth(payload);
  };

  const handleRegister = async (payload: {
    email: string;
    password: string;
    displayName: string;
    childName: string;
    childAgeMonths: number;
  }) => {
    const auth = await api.register(payload);
    await applyAuth(auth);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Cookie mungkin sudah kedaluwarsa; tetap bersihkan state UI.
    }
    cancelSpeech();
    setUser(null);
    setChildren([]);
    setSelectedChildId(null);
    storeChildId(null);
    setEntitlementUnlocked(false);
    setProgress(EMPTY_PROGRESS);
    setDailyStatus(null);
    setDailyStreak(0);
    setDailyRecap([]);
    setSessionIsDaily(false);
    setSessionStoryId(null);
    setSessionId(null);
    setSessionCards([]);
    setScreen('home');
    try {
      const data = await api.categories(null);
      setCategories(data.categories);
    } catch {
      setCategories([]);
    }
  };

  const selectChild = (childId: string) => {
    setSelectedChildId(childId);
    storeChildId(childId);
    void loadChildData(childId).catch(() => undefined);
  };

  const handleChildAdded = (child: ChildProfile) => {
    setChildren((previous) => (previous.some((item) => item.id === child.id) ? previous : [...previous, child]));
    selectChild(child.id);
  };

  const handleChildUpdated = (updatedChild: ChildProfile) => {
    setChildren((previous) => previous.map((child) => (child.id === updatedChild.id ? updatedChild : child)));
  };

  const refreshCategories = async () => {
    await loadChildData(selectedChildId).catch(() => undefined);
  };

  const startSession = async (category?: CategoryId) => {
    if (!selectedChild) return;
    setStarting(true);
    try {
      const data = await api.startSession(selectedChild.id, category ?? null);
      setEntitlementUnlocked(data.entitlementUnlocked);
      const session = data.session;
      if (data.locked || !session || data.cards.length === 0) {
        setScreen('paywall');
        return;
      }
      setSessionId(session.id);
      setSessionCategory(category ?? null);
      setSessionIsDaily(false);
      setSessionStoryId(null);
      setDailyRecap([]);
      setSessionCards(data.cards);
      setSessionIndex(0);
      setCorrect(0);
      setStarsEarned(0);
      setScreen('play');
    } catch {
      setScreen('home');
    } finally {
      setStarting(false);
    }
  };

  const startDailyQuiz = async () => {
    if (!selectedChild) return;
    setStarting(true);
    try {
      const data = await api.startDailyQuiz(selectedChild.id);
      setEntitlementUnlocked(data.entitlementUnlocked);
      setDailyStreak(data.streak);
      if (data.completed || data.locked || !data.session || data.cards.length === 0) {
        await loadChildData(selectedChild.id).catch(() => undefined);
        return;
      }
      setSessionId(data.session.id);
      setSessionCategory(null);
      setSessionIsDaily(true);
      setSessionStoryId(null);
      setDailyRecap([]);
      setSessionCards(data.cards);
      setSessionIndex(0);
      setCorrect(0);
      setStarsEarned(0);
      setScreen('play');
    } catch {
      setScreen('home');
    } finally {
      setStarting(false);
    }
  };

  const openStories = async () => {
    if (!selectedChild) return;
    try {
      const data = await api.stories(selectedChild.id);
      setStories(data.stories);
      setScreen('stories');
    } catch {
      setScreen('home');
    }
  };

  const startStory = async (storyId: string) => {
    if (!selectedChild) return;
    setStarting(true);
    try {
      const data = await api.startStorySession(selectedChild.id, storyId);
      setEntitlementUnlocked(data.entitlementUnlocked);
      if (data.locked || !data.session || data.cards.length === 0) {
        setScreen('paywall');
        return;
      }
      setSessionId(data.session.id);
      setSessionCategory(null);
      setSessionIsDaily(false);
      setSessionStoryId(storyId);
      setDailyRecap([]);
      setSessionCards(data.cards);
      setSessionIndex(0);
      setCorrect(0);
      setStarsEarned(0);
      setScreen('play');
    } catch {
      setScreen('home');
    } finally {
      setStarting(false);
    }
  };

  const handleAnswer = async (cardId: string, answerKey: string): Promise<AnswerResponse> => {
    if (!sessionId) throw new Error('Sesi belum dibuat.');
    let response: AnswerResponse;
    try {
      response = await api.answer(sessionId, cardId, answerKey);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'ENTITLEMENT_REQUIRED') {
        cancelSpeech();
        setScreen('paywall');
      }
      throw error;
    }
    if (response.countedCorrect) setCorrect((value) => value + 1);
    if (response.starsAwarded > 0) setStarsEarned((value) => value + response.starsAwarded);
    if (sessionIsDaily) {
      const answeredCard = sessionCards[sessionIndex];
      if (answeredCard) {
        setDailyRecap((previous) => [...previous, { question: answeredCard.question, correct: response.correct }]);
      }
    }
    const currentCard = sessionCards[sessionIndex];
    if (response.correct && currentCard && !progress.completedIds.includes(cardId)) {
      setCategories((previous) =>
        previous.map((category) =>
          category.id === currentCard.category
            ? { ...category, played: Math.min(category.accessibleTotal, category.played + 1) }
            : category,
        ),
      );
    }
    setProgress((previous) => ({
      stars: response.progress.stars,
      correctTotal: response.progress.correctTotal,
      sessions: response.progress.sessions,
      completedIds: response.correct
        ? Array.from(new Set([...previous.completedIds, cardId]))
        : previous.completedIds,
    }));
    return response;
  };

  const goNext = async () => {
    if (sessionIndex + 1 < sessionCards.length) {
      setSessionIndex((value) => value + 1);
      return;
    }
    if (sessionId) {
      try {
        const completed = await api.completeSession(sessionId);
        setProgress(completed.progress);
        if (sessionIsDaily && selectedChildId) {
          const daily = await api.dailyStatus(selectedChildId).catch(() => null);
          if (daily) {
            setDailyStatus(daily.dailyQuiz);
            setDailyStreak(daily.dailyQuiz.streak);
          }
        }
        await loadChildData(selectedChildId).catch(() => undefined);
      } catch {
        // Hasil sesi tetap ditampilkan dari respons jawaban yang sudah tersimpan.
      }
    }
    cancelSpeech();
    setScreen('result');
  };

  const result: SessionResult = {
    correct,
    total: sessionCards.length,
    starsEarned,
    isDaily: sessionIsDaily,
    isStory: !!sessionStoryId,
    streak: dailyStreak,
    recap: sessionIsDaily ? dailyRecap : undefined,
  };

  const currentCard = sessionCards[sessionIndex];

  return (
    <div className={`app-shell${screen === 'admin' ? ' app-shell-admin' : ''}`}>
      <div className={`app-frame${screen === 'admin' ? ' app-frame-wide' : ''}`}>
        {screen === 'home' && (
          <HomeScreen
            ready={!booting}
            user={user}
            child={selectedChild}
            categories={categories}
            entitlementUnlocked={entitlementUnlocked}
            progress={progress}
            language={selectedChild?.languageMode ?? 'id'}
            dailyStatus={dailyStatus}
            starting={starting}
            onStart={startSession}
            onStartDaily={startDailyQuiz}
            onOpenStories={() => void openStories()}
            onOpenParent={() => setScreen('parent')}
            onOpenPaywall={() => setScreen('paywall')}
            onOpenAdmin={() => setScreen('admin')}
            onLogin={handleLogin}
            onRegister={handleRegister}
            onLogout={handleLogout}
          />
        )}

        {screen === 'play' && currentCard && (
          <PlayScreen
            card={currentCard}
            childName={selectedChild?.name}
            silentMode={selectedChild?.silentMode ?? false}
            examMode={sessionIsDaily}
            language={selectedChild?.languageMode ?? 'id'}
            index={sessionIndex}
            total={sessionCards.length}
            stars={progress.stars}
            onAnswer={handleAnswer}
            onNext={goNext}
            onExit={goHome}
          />
        )}

        {screen === 'result' && (
          <ResultScreen
            result={result}
            language={selectedChild?.languageMode ?? 'id'}
            onReplay={() => {
              if (sessionStoryId) void startStory(sessionStoryId);
              else if (!sessionIsDaily) void startSession(sessionCategory ?? undefined);
            }}
            onHome={goHome}
            onOpenPaywall={() => setScreen('paywall')}
          />
        )}

        {screen === 'stories' && (
          <StoriesScreen
            stories={stories}
            language={selectedChild?.languageMode ?? 'id'}
            onSelect={(storyId) => void startStory(storyId)}
            onBack={goHome}
          />
        )}

        {screen === 'paywall' && (
          <PaywallScreen
            totalCards={categories.reduce((sum, category) => sum + category.total, 0)}
            unlocked={entitlementUnlocked}
            language={selectedChild?.languageMode ?? 'id'}
            onBack={goHome}
            onUnlocked={handlePaymentUnlocked}
          />
        )}

        {screen === 'parent' && (
          <ParentScreen
            user={user}
            children={children}
            selectedChildId={selectedChildId}
            onSelectChild={selectChild}
            onChildAdded={handleChildAdded}
            onChildUpdated={handleChildUpdated}
            onExit={goHome}
          />
        )}

        {screen === 'admin' && (
          <AdminScreen
            currentUser={user}
            categories={categories}
            onExit={goHome}
            onLogout={() => void handleLogout()}
            onAuthSuccess={(payload) => {
              void applyAuth(payload).catch(() => undefined);
            }}
            onCardsChanged={refreshCategories}
          />
        )}
      </div>
    </div>
  );
}
