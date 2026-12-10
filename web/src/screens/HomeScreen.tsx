import { useState, type FormEvent } from 'react';
import { CatAvatar, LockIcon, StarIcon } from '../components/Illustrations';
import { fill, uiStrings, type UiLanguage } from '../i18n';
import type { CategoryId, CategorySummary, ChildProfile, DailyQuizStatus, Progress, UserAccount } from '../types';

interface HomeScreenProps {
  ready: boolean;
  user: UserAccount | null;
  child: ChildProfile | null;
  categories: CategorySummary[];
  entitlementUnlocked: boolean;
  progress: Progress;
  language: UiLanguage;
  dailyStatus: DailyQuizStatus | null;
  starting: boolean;
  onStart: (category?: CategoryId) => void | Promise<void>;
  onStartDaily: () => void | Promise<void>;
  onOpenStories: () => void;
  onOpenParent: () => void;
  onOpenPaywall: () => void;
  onOpenAdmin: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (payload: {
    email: string;
    password: string;
    displayName: string;
    childName: string;
    childAgeMonths: number;
  }) => Promise<void>;
  onLogout: () => void | Promise<void>;
}

export function HomeScreen({
  ready,
  user,
  child,
  categories,
  entitlementUnlocked,
  progress,
  language,
  dailyStatus,
  starting,
  onStart,
  onStartDaily,
  onOpenStories,
  onOpenParent,
  onOpenPaywall,
  onOpenAdmin,
  onLogin,
  onRegister,
  onLogout,
}: HomeScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [childName, setChildName] = useState('Kirana');
  const [childAgeYears, setChildAgeYears] = useState('6');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const t = uiStrings(language);
  const categoryNameEn: Record<CategoryId, string> = {
    matematika: 'Math',
    memory: 'Memory',
    logika: 'Logic',
    nilai: 'Life Values',
    kemandirian: 'Independence',
    keamanan: 'Safety',
  };

  const totalCards = categories.reduce((sum, category) => sum + category.total, 0);
  const played = categories.reduce((sum, category) => sum + category.played, 0);
  const accessibleCards = entitlementUnlocked
    ? totalCards
    : categories.reduce((sum, category) => sum + category.accessibleTotal, 0);
  const accessiblePlayed = entitlementUnlocked
    ? played
    : categories.filter((category) => !category.locked).reduce((sum, category) => sum + category.played, 0);
  const remaining = accessibleCards - accessiblePlayed;

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      if (mode === 'login') {
        await onLogin(email.trim(), password);
      } else {
        const years = Number(childAgeYears);
        if (!Number.isFinite(years)) throw new Error('Umur anak tidak valid.');
        await onRegister({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          childName: childName.trim() || 'Kirana',
          childAgeMonths: Math.round(years * 12),
        });
      }
      setPassword('');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Autentikasi gagal.');
      setPassword('');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <main className="screen home-screen">
      <header className="home-header">
        <CatAvatar size={56} />
        <div className="home-greeting">
          <h1>{child ? `${t.hello}, ${child.name}!` : `${t.hello}!`}</h1>
          <p>{t.greetingSub}</p>
        </div>
        <div className="star-count" aria-label={`${progress.stars} bintang`}>
          <StarIcon size={28} />
          <strong>{progress.stars}</strong>
        </div>
      </header>

      <section className="continue-banner" aria-label="Akun dan lanjut main">
        {!ready ? (
          <p className="banner-note">{t.loadingData}</p>
        ) : !user ? (
          <>
            <p className="banner-kicker">Akun Orang Tua</p>
            <h2>Masuk untuk menyimpan progres</h2>
            <p className="banner-note">Progres anak tersimpan di database server lokal.</p>
            <div className="auth-tabs" role="tablist" aria-label="Pilih masuk atau daftar">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={mode === 'login' ? 'auth-tab is-active' : 'auth-tab'}
                onClick={() => { setMode('login'); setAuthError(''); }}
              >
                Masuk
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={mode === 'register' ? 'auth-tab is-active' : 'auth-tab'}
                onClick={() => { setMode('register'); setAuthError(''); }}
              >
                Daftar
              </button>
            </div>
            <form onSubmit={submitAuth} className="auth-form">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
              />
              {mode === 'register' && (
                <>
                  <label htmlFor="auth-display-name">Nama orang tua</label>
                  <input
                    id="auth-display-name"
                    autoComplete="name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    required
                  />
                  <label htmlFor="auth-child-name">Nama anak</label>
                  <input
                    id="auth-child-name"
                    value={childName}
                    onChange={(event) => setChildName(event.target.value)}
                    required
                  />
                  <label htmlFor="auth-child-age">Umur anak (tahun)</label>
                  <input
                    id="auth-child-age"
                    type="number"
                    min="0"
                    max="18"
                    step="0.5"
                    value={childAgeYears}
                    onChange={(event) => setChildAgeYears(event.target.value)}
                    required
                  />
                </>
              )}
              {authError && <p className="field-error" role="alert">{authError}</p>}
              <button type="submit" className="button button-primary" disabled={authBusy}>
                {authBusy ? 'Memproses...' : mode === 'login' ? 'Masuk' : 'Daftar dan mulai'}
              </button>
            </form>
          </>
        ) : user.role === 'admin' ? (
          <>
            <p className="banner-kicker">Akun Admin</p>
            <h2>Kelola kartu dari panel admin</h2>
            <p className="banner-note">Akun ini tidak digunakan untuk bermain sebagai anak.</p>
            <button type="button" className="button button-primary" onClick={onOpenAdmin}>
              Buka Admin
            </button>
          </>
        ) : !child ? (
          <>
            <p className="banner-kicker">Profil Anak</p>
            <h2>Tambah profil anak dulu</h2>
            <p className="banner-note">Buka Mode Ortu untuk membuat profil anak.</p>
            <button type="button" className="button button-primary" onClick={onOpenParent}>
              Buka Mode Ortu
            </button>
          </>
        ) : remaining > 0 ? (
          <>
            <p className="banner-kicker">{t.continueKicker}</p>
            <h2>{fill(t.continueTitle, { played: accessiblePlayed, total: accessibleCards })}</h2>
            <p className="banner-note">
              {entitlementUnlocked ? t.continueNoteUnlocked : t.continueNoteFree}
            </p>
            <button type="button" className="button button-primary" onClick={() => void onStart()} disabled={starting}>
              {starting ? t.preparing : t.playNow}
            </button>
          </>
        ) : (
          <>
            <p className="banner-kicker">{entitlementUnlocked ? t.allDoneKickerUnlocked : t.allDoneKickerFree}</p>
            <h2>{entitlementUnlocked ? fill(t.allDoneTitle, { total: totalCards }) : fill(t.freeDoneTitle, { total: accessibleCards })}</h2>
            <p className="banner-note">{t.seePackageNote}</p>
            <button type="button" className="button button-primary" onClick={onOpenPaywall}>
              {t.seePackage}
            </button>
          </>
        )}
      </section>

      {child && user?.role === 'parent' && (
        <section className="continue-banner daily-quiz-banner" aria-labelledby="daily-quiz-title">
          <p className="banner-kicker">{t.dailyKicker}</p>
          <h2 id="daily-quiz-title">
            {dailyStatus?.completedToday ? t.dailyTitleDone : t.dailyTitleStart}
          </h2>
          <p className="banner-note">
            {dailyStatus?.completedToday
              ? dailyStatus.scoreToday
                ? fill(t.dailyNoteDoneScore, {
                    percent: dailyStatus.scoreToday.percent,
                    correct: dailyStatus.scoreToday.correct,
                    total: dailyStatus.scoreToday.total,
                  })
                : t.dailyNoteDone
              : dailyStatus?.startedToday
                ? t.dailyNoteStarted
                : t.dailyNoteNew}
            {dailyStatus && dailyStatus.streak > 0 ? ` ${fill(t.streakText, { streak: dailyStatus.streak })}` : ''}
          </p>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void onStartDaily()}
            disabled={starting || !dailyStatus || dailyStatus.completedToday}
          >
            {dailyStatus?.completedToday ? t.dailyButtonDone : dailyStatus?.startedToday ? t.dailyButtonContinue : t.dailyButtonStart}
          </button>
        </section>
      )}

      {child && user?.role === 'parent' && (
        <section className="continue-banner story-banner" aria-labelledby="story-mode-title">
          <p className="banner-kicker">{t.storyBannerKicker}</p>
          <h2 id="story-mode-title">{t.storyBannerTitle}</h2>
          <p className="banner-note">{t.storyBannerNote}</p>
          <button type="button" className="button button-secondary" onClick={onOpenStories}>
            {t.storyBannerButton}
          </button>
        </section>
      )}

      <section aria-labelledby="themes-title">
        <h2 id="themes-title" className="section-title">{t.themesTitle}</h2>
        <ul className="category-grid">
          {categories.map((category) => {
            const isMath = category.id === 'matematika';
            return (
              <li key={category.id}>
                <button
                  type="button"
                  className={`category-card${category.locked ? ' is-locked' : ''}`}
                  disabled={!child || starting || category.total === 0 || (!category.locked && !category.available)}
                  onClick={() => void onStart(category.id)}
                >
                  <span className={`category-mark ${isMath && !category.locked ? 'category-mark-math' : ''}`} aria-hidden="true">
                    {category.locked ? <LockIcon size={20} /> : isMath ? '+' : '—'}
                  </span>
                  <span className="category-name">{language === 'en' ? categoryNameEn[category.id] : category.name}</span>
                  <span className="category-meta">
                    {!user ? t.metaLoginFirst : !child ? t.metaAddChild : category.locked ? t.metaLocked : fill(t.metaCards, { played: category.played, total: category.accessibleTotal })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="home-links">
        <button type="button" className="parent-link" onClick={onOpenParent}>
          <LockIcon /> Mode Ortu
        </button>
        <button type="button" className="parent-link admin-link" onClick={onOpenAdmin}>
          Admin
        </button>
        {user && (
          <button type="button" className="parent-link" onClick={() => void onLogout()}>
            Keluar
          </button>
        )}
      </div>
    </main>
  );
}
