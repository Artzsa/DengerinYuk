import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { api } from '../api';
import { LockIcon, StarIcon } from '../components/Illustrations';
import type { ChildProfile, ParentDashboard, UserAccount } from '../types';

interface ParentScreenProps {
  user: UserAccount | null;
  children: ChildProfile[];
  selectedChildId: string | null;
  onSelectChild: (childId: string) => void;
  onChildAdded: (child: ChildProfile) => void;
  onChildUpdated: (child: ChildProfile) => void;
  onExit: () => void;
}

export function ParentScreen({ user, children, selectedChildId, onSelectChild, onChildAdded, onChildUpdated, onExit }: ParentScreenProps) {
  const [hasPin, setHasPin] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [statusReady, setStatusReady] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState<ParentDashboard | null>(null);

  const [newChildName, setNewChildName] = useState('');
  const [newChildAge, setNewChildAge] = useState('6');

  useEffect(() => {
    if (!user || user.role !== 'parent') {
      setStatusReady(true);
      return;
    }
    let active = true;
    api
      .pinStatus()
      .then((status) => {
        if (!active) return;
        setHasPin(status.hasPin);
        setUnlocked(status.unlocked);
        setStatusReady(true);
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Gagal memuat status PIN.');
        setStatusReady(true);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!unlocked || !selectedChildId) {
      setDashboard(null);
      return;
    }
    let active = true;
    api
      .dashboard(selectedChildId)
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : 'Gagal memuat dashboard.');
      });
    return () => {
      active = false;
    };
  }, [unlocked, selectedChildId]);

  if (!user) {
    return (
      <main className="screen parent-screen">
        <div className="parent-icon"><LockIcon size={34} /></div>
        <h1>Mode Ortu</h1>
        <p className="parent-intro">Masuk dengan akun orang tua terlebih dulu.</p>
        <button type="button" className="button button-primary" onClick={onExit}>Kembali ke Home</button>
      </main>
    );
  }

  if (user.role !== 'parent') {
    return (
      <main className="screen parent-screen">
        <div className="parent-icon"><LockIcon size={34} /></div>
        <h1>Mode Ortu</h1>
        <p className="parent-intro">Akun admin tidak memakai Mode Ortu. Silakan masuk dengan akun orang tua.</p>
        <button type="button" className="button button-primary" onClick={onExit}>Kembali ke Home</button>
      </main>
    );
  }

  const submitPin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (hasPin) {
        await api.verifyPin(pin);
      } else {
        await api.setPin(pin);
        setHasPin(true);
      }
      setUnlocked(true);
      setPin('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'PIN gagal diproses.');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const lock = async () => {
    setBusy(true);
    try {
      await api.lockPin();
    } catch {
      // Cookie kedaluwarsa tetap aman; UI tetap dikunci.
    } finally {
      setUnlocked(false);
      setDashboard(null);
      setBusy(false);
    }
  };

  const addChild = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const years = Number(newChildAge);
      if (!Number.isFinite(years)) throw new Error('Umur anak tidak valid.');
      const { child } = await api.createChild({
        name: newChildName.trim(),
        ageMonths: Math.round(years * 12),
      });
      onChildAdded(child);
      setNewChildName('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Gagal menambah anak.');
    } finally {
      setBusy(false);
    }
  };

  const selectedChild = children.find((child) => child.id === selectedChildId) ?? dashboard?.child ?? null;

  const toggleSilentMode = async (event: ChangeEvent<HTMLInputElement>) => {
    if (!selectedChild) return;
    const silentMode = event.target.checked;
    setBusy(true);
    setError('');
    try {
      const { child } = await api.updateChild(selectedChild.id, { silentMode });
      onChildUpdated(child);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Mode senyap gagal disimpan.');
    } finally {
      setBusy(false);
    }
  };

  if (!statusReady) {
    return (
      <main className="screen parent-screen">
        <h1>Mode Ortu</h1>
        <p className="parent-intro">Memuat...</p>
      </main>
    );
  }

  if (!unlocked) {
    return (
      <main className="screen parent-screen">
        <div className="parent-icon"><LockIcon size={34} /></div>
        <h1>Mode Ortu</h1>
        <p className="parent-intro">
          {hasPin ? 'Masukkan PIN 4 digit untuk melihat progres anak.' : 'Buat PIN 4 digit untuk melindungi Mode Ortu.'}
        </p>
        <form onSubmit={submitPin} className="pin-form">
          <label htmlFor="pin">{hasPin ? 'PIN orang tua' : 'PIN baru'}</label>
          <input
            id="pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
            aria-invalid={error !== ''}
            aria-describedby={error ? 'pin-error' : undefined}
          />
          {error && <p id="pin-error" className="field-error" role="alert">{error}</p>}
          <button type="submit" className="button button-primary" disabled={pin.length !== 4 || busy}>
            {busy ? 'Memproses...' : hasPin ? 'Buka Dashboard' : 'Simpan PIN'}
          </button>
        </form>
        <button type="button" className="text-button" onClick={onExit}>Kembali</button>
        <p className="prototype-note" role="note">
          PIN diverifikasi di server dan disimpan sebagai hash.
        </p>
      </main>
    );
  }

  const progress = dashboard?.progress;
  const weak = dashboard?.weakCategory;

  return (
    <main className="screen parent-screen">
      <h1>Dashboard Ortu</h1>
      <p className="parent-intro">Ringkasan aktivitas anak.</p>
      {error && <p className="field-error" role="alert">{error}</p>}

      {children.length > 0 && (
        <div className="admin-form parent-child-select">
          <label htmlFor="parent-child">Anak</label>
          <select
            id="parent-child"
            value={selectedChildId ?? ''}
            onChange={(event) => onSelectChild(event.target.value)}
          >
            {children.map((child) => (
              <option key={child.id} value={child.id}>{child.name}</option>
            ))}
          </select>
        </div>
      )}

      {progress && dashboard ? (
        <>
          <div className="parent-stats">
            <div><strong>{progress.completedIds.length}/{dashboard.totalCards}</strong><span>kartu dimainkan</span></div>
            <div><strong>{progress.correctTotal}</strong><span>jawaban benar</span></div>
            <div><strong><StarIcon size={22} /> {progress.stars}</strong><span>Total bintang</span></div>
            <div><strong>{progress.sessions}</strong><span>sesi main</span></div>
          </div>

          <section className="parent-section">
            <h2>Tema yang perlu dilatih</h2>
            <p>
              {weak
                ? `${weak.name} — ketepatan ${Math.round((weak.accuracy ?? 0) * 100)}% dari ${weak.attempts} percobaan`
                : 'Belum ada tema yang perlu dilatih.'}
            </p>
          </section>

          {dashboard.dailyQuiz && (
            <section className="parent-section">
              <h2>Kuis Harian</h2>
              <p>
                {dashboard.dailyQuiz.completedToday
                  ? `Selesai hari ini (${dashboard.dailyQuiz.date}).`
                  : dashboard.dailyQuiz.startedToday
                    ? 'Kuis hari ini sudah dimulai, belum selesai.'
                    : 'Kuis hari ini belum dikerjakan.'}{' '}
                Streak: {dashboard.dailyQuiz.streak} hari berturut-turut.
              </p>
              <p>
                {dashboard.dailyQuiz.scoreToday
                  ? `Skor hari ini: ${dashboard.dailyQuiz.scoreToday.percent}% (${dashboard.dailyQuiz.scoreToday.correct} dari ${dashboard.dailyQuiz.scoreToday.total} benar).`
                  : dashboard.dailyQuiz.lastScore
                    ? `Skor terakhir (${dashboard.dailyQuiz.lastScore.date}): ${dashboard.dailyQuiz.lastScore.percent}% (${dashboard.dailyQuiz.lastScore.correct} dari ${dashboard.dailyQuiz.lastScore.total} benar).`
                    : 'Belum ada skor kuis harian.'}
              </p>
            </section>
          )}
        </>
      ) : (
        <p className="parent-intro">{children.length === 0 ? 'Belum ada profil anak.' : 'Memuat dashboard...'}</p>
      )}

      {selectedChild && (
        <section className="admin-form parent-setting" aria-labelledby="silent-mode-title">
          <h2 id="silent-mode-title">Mode bermain</h2>
          <label className="parent-setting-row" htmlFor="silent-mode">
            <input
              id="silent-mode"
              type="checkbox"
              checked={selectedChild.silentMode}
              disabled={busy}
              onChange={(event) => void toggleSilentMode(event)}
            />
            <span>
              <strong>Ibu membacakan soal (mode senyap)</strong>
              <small>Aplikasi tidak membacakan soal atau suara jawaban. Teks soal tetap tampil untuk dibacakan orang tua.</small>
            </span>
          </label>
        </section>
      )}

      <form onSubmit={addChild} className="admin-form" aria-label="Tambah anak">
        <h2>Tambah anak</h2>
        <label htmlFor="new-child-name">Nama anak</label>
        <input id="new-child-name" value={newChildName} onChange={(event) => setNewChildName(event.target.value)} required />
        <label htmlFor="new-child-age">Umur (tahun)</label>
        <input
          id="new-child-age"
          type="number"
          min="0"
          max="18"
          step="0.5"
          value={newChildAge}
          onChange={(event) => setNewChildAge(event.target.value)}
          required
        />
        <button type="submit" className="button button-primary" disabled={busy}>Tambah Anak</button>
      </form>

      <button type="button" className="button button-secondary" onClick={() => void lock()} disabled={busy}>
        Kunci Mode Ortu
      </button>
      <button type="button" className="button button-primary" onClick={onExit}>Keluar Mode Ortu</button>
    </main>
  );
}
