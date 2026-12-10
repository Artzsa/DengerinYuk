import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api, type ImportPreview } from '../api';
import { AdminPagination } from './AdminPagination';
import type { AnswerType, AuthPayload, Card, CategoryId, CategorySummary, ObjectKind, UserAccount } from '../types';

const answerTypes: AnswerType[] = ['PILIH_GAMBAR', 'YA_TIDAK', 'LISAN'];
const objectKinds: ObjectKind[] = [
  'apel', 'semangka', 'jeruk', 'bola', 'buku', 'ikan', 'permen',
  'hati', 'tangan', 'rumah', 'air', 'mobil', 'bunga', 'kucing', 'payung', 'lampu',
  'baju', 'kue', 'puzzle', 'api',
];

const FALLBACK_CATEGORIES: Array<{ id: CategoryId; name: string }> = [
  { id: 'matematika', name: 'Matematika' },
  { id: 'memory', name: 'Memory' },
  { id: 'logika', name: 'Logika' },
  { id: 'nilai', name: 'Nilai Kehidupan' },
  { id: 'kemandirian', name: 'Kemandirian' },
  { id: 'keamanan', name: 'Keamanan' },
];

const CATEGORY_TARGETS: Record<CategoryId, number> = {
  matematika: 250,
  memory: 200,
  logika: 200,
  nilai: 150,
  kemandirian: 130,
  keamanan: 130,
};

const TYPE_LABELS: Record<AnswerType, string> = {
  PILIH_GAMBAR: 'Pilih gambar',
  YA_TIDAK: 'Ya / Tidak',
  LISAN: 'Lisan',
};

const PAGE_SIZE = 10;

type CardFieldErrors = Partial<
  Record<'id' | 'title' | 'question' | 'audioText' | 'audioUrl' | 'explanation' | 'correctAnswer' | 'options' | 'imageUrl', string>
>;

interface AdminScreenProps {
  currentUser: UserAccount | null;
  categories: CategorySummary[];
  onExit: () => void;
  onLogout: () => void;
  onAuthSuccess: (payload: AuthPayload) => void;
  onCardsChanged: () => void | Promise<void>;
}

export function AdminScreen({ currentUser, categories, onExit, onLogout, onAuthSuccess, onCardsChanged }: AdminScreenProps) {
  const [adminView, setAdminView] = useState<'dashboard' | 'cards'>('dashboard');
  const [cards, setCards] = useState<Card[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryId>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | AnswerType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [page, setPage] = useState(1);

  const [draft, setDraft] = useState<Card | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [optionsText, setOptionsText] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<CardFieldErrors>({});
  const [statusMessage, setStatusMessage] = useState('');
  const [editorFocusSignal, setEditorFocusSignal] = useState(0);
  const [pendingFocusCardId, setPendingFocusCardId] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const drawerRef = useRef<HTMLElement | null>(null);
  const editorTitleRef = useRef<HTMLHeadingElement | null>(null);
  const addCardButtonRef = useRef<HTMLButtonElement | null>(null);
  const tableTitleRef = useRef<HTMLHeadingElement | null>(null);
  const rowEditRefs = useRef(new Map<string, HTMLButtonElement>());
  const rowDeleteRefs = useRef(new Map<string, HTMLButtonElement>());
  const deleteCancelRefs = useRef(new Map<string, HTMLButtonElement>());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<'upsert' | 'only_new'>('upsert');
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [importError, setImportError] = useState('');

  const loadCards = useCallback(async (): Promise<Card[]> => {
    setLoadError('');
    try {
      const data = await api.adminCards();
      setCards(data.cards);
      setLoaded(true);
      return data.cards;
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Gagal memuat kartu.');
      return [];
    }
  }, []);

  useEffect(() => {
    if (currentUser?.role === 'admin' && !loaded) void loadCards();
  }, [currentUser, loadCards, loaded]);

  useEffect(() => {
    setPage(1);
  }, [query, categoryFilter, typeFilter, statusFilter]);

  useEffect(() => {
    if (editorFocusSignal === 0 || !draft) return;
    const heading = editorTitleRef.current;
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [draft, editorFocusSignal]);

  useEffect(() => {
    if (confirmDeleteId) deleteCancelRefs.current.get(confirmDeleteId)?.focus();
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!draft) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [draft]);

  // Fokus baris dipulihkan oleh effect setelah draft tertutup dan halaman tujuan ter-render.

  const focusTableTitle = () => {
    window.setTimeout(() => tableTitleRef.current?.focus(), 0);
  };

  const categoryOptions = categories.length > 0
    ? categories.map((category) => ({ id: category.id, name: category.name }))
    : FALLBACK_CATEGORIES;

  const stats = useMemo(() => {
    const published = cards.filter((card) => card.isPublished !== false).length;
    const byCategory = new Map<CategoryId, number>();
    for (const card of cards) byCategory.set(card.category, (byCategory.get(card.category) ?? 0) + 1);
    return {
      total: cards.length,
      published,
      draft: cards.length - published,
      activeCategories: byCategory.size,
      byCategory,
      maxPerCategory: Math.max(1, ...byCategory.values()),
    };
  }, [cards]);

  const typeCounts = useMemo(() => {
    const counts = new Map<AnswerType, number>(answerTypes.map((type) => [type, 0]));
    for (const card of cards) counts.set(card.type, (counts.get(card.type) ?? 0) + 1);
    return counts;
  }, [cards]);

  const draftCards = useMemo(() => cards.filter((card) => card.isPublished === false), [cards]);

  const categoryTarget = (id: CategoryId) =>
    categories.find((category) => category.id === id)?.targetCardCount ?? CATEGORY_TARGETS[id];

  const filteredCards = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return cards.filter((card) => {
      if (categoryFilter !== 'all' && card.category !== categoryFilter) return false;
      if (typeFilter !== 'all' && card.type !== typeFilter) return false;
      if (statusFilter === 'published' && card.isPublished === false) return false;
      if (statusFilter === 'draft' && card.isPublished !== false) return false;
      if (!needle) return true;
      const haystack = `${card.id} ${card.title} ${card.question} ${card.category} ${card.type}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [cards, categoryFilter, query, statusFilter, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedCards = filteredCards.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
    const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
    return Array.from({ length: 5 }, (_, index) => start + index);
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (draft || pendingFocusCardId === undefined) return;
    const target = pendingFocusCardId ? rowEditRefs.current.get(pendingFocusCardId) : addCardButtonRef.current;
    if (!target) return;
    target.focus();
    setPendingFocusCardId(undefined);
  }, [currentPage, draft, paginatedCards, pendingFocusCardId]);

  const categoryName = (id: CategoryId) => categoryOptions.find((item) => item.id === id)?.name ?? id;
  const hasActiveFilter = query.trim() !== '' || categoryFilter !== 'all' || typeFilter !== 'all' || statusFilter !== 'all';

  const clearFilters = () => {
    setQuery('');
    setCategoryFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
  };

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    try {
      const payload = await api.login(email.trim(), password);
      if (payload.user.role !== 'admin') {
        await api.logout().catch(() => undefined);
        throw new Error('Akun ini bukan admin.');
      }
      onAuthSuccess(payload);
      setPassword('');
      await loadCards();
    } catch (caught) {
      setLoginError(caught instanceof Error ? caught.message : 'Login admin gagal.');
      setPassword('');
    } finally {
      setLoginBusy(false);
    }
  };

  const patch = (changes: Partial<Card>) => {
    setDraft((previous) => (previous ? { ...previous, ...changes } : previous));
    setFieldErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(changes)) delete next[key as keyof CardFieldErrors];
      return next;
    });
    setFormError('');
  };

  const patchIllustration = (changes: Partial<Card['illustration']>) => {
    setDraft((previous) =>
      previous ? { ...previous, illustration: { ...previous.illustration, ...changes } } : previous,
    );
  };

  const startCreate = () => {
    setEditingId(null);
    setOptionsText('apel:1, apel:2, apel:3');
    setFormError('');
    setFieldErrors({});
    setStatusMessage('');
    setEditorFocusSignal((value) => value + 1);
    setDraft({
      id: `CUSTOM-${String(cards.length + 1).padStart(3, '0')}`,
      category: 'matematika',
      title: '',
      question: '',
      audioText: '',
      explanation: '',
      level: 1,
      type: 'PILIH_GAMBAR',
      options: ['apel:1', 'apel:2', 'apel:3'],
      correctAnswer: 'apel:1',
      isPublished: true,
      illustration: { kind: 'apel', total: 1, present: 1 },
    });
  };

  const startEdit = (card: Card) => {
    setEditingId(card.id);
    setOptionsText(card.options?.join(', ') ?? '');
    setFormError('');
    setFieldErrors({});
    setStatusMessage('');
    setEditorFocusSignal((value) => value + 1);
    setDraft({ ...card, options: card.options ? [...card.options] : undefined });
  };

  const cancelEditor = () => {
    const cardId = editingId;
    setDraft(null);
    setEditingId(null);
    setFieldErrors({});
    setFormError('');
    setPendingFocusCardId(cardId);
  };

  const cancelDelete = (cardId: string) => {
    setConfirmDeleteId(null);
    window.setTimeout(() => rowDeleteRefs.current.get(cardId)?.focus(), 0);
  };

  const openCardsWithCategory = (categoryId: CategoryId) => {
    setQuery('');
    setCategoryFilter(categoryId);
    setTypeFilter('all');
    setStatusFilter('all');
    setAdminView('cards');
  };

  const openDrafts = () => {
    setQuery('');
    setCategoryFilter('all');
    setTypeFilter('all');
    setStatusFilter('draft');
    setAdminView('cards');
  };

  const createFromDashboard = () => {
    setAdminView('cards');
    startCreate();
  };

  const handleDrawerKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditor();
      return;
    }
    if (event.key !== 'Tab' || !drawerRef.current) return;

    const focusable = [...drawerRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )];
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const save = async () => {
    if (!draft || busy) return;
    const id = draft.id.trim();
    const options = optionsText.split(',').map((option) => option.trim()).filter(Boolean);
    const total = Math.max(1, Math.floor(draft.illustration.total) || 1);
    const present = Math.max(0, Math.min(total, Math.floor(draft.illustration.present) || 0));

    const nextErrors: CardFieldErrors = {};
    if (!id) nextErrors.id = 'ID kartu wajib diisi.';
    if (!draft.title.trim()) nextErrors.title = 'Judul wajib diisi.';
    if (!draft.question.trim()) nextErrors.question = 'Soal wajib diisi.';
    if (!draft.audioText.trim()) nextErrors.audioText = 'Teks audio wajib diisi.';
    if (!draft.explanation.trim()) nextErrors.explanation = 'Pembahasan wajib diisi.';
    if (!draft.correctAnswer.trim()) nextErrors.correctAnswer = 'Jawaban benar wajib diisi.';
    if (cards.some((card) => card.id === id && card.id !== editingId)) {
      nextErrors.id = 'ID kartu sudah dipakai. Gunakan ID lain.';
    }
    if (draft.type !== 'LISAN') {
      if (options.length < 2) nextErrors.options = 'Tambahkan minimal dua pilihan.';
      else if (draft.correctAnswer.trim() && !options.includes(draft.correctAnswer.trim())) {
        nextErrors.correctAnswer = 'Jawaban benar harus sama dengan salah satu pilihan.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError('Periksa kembali field yang ditandai.');
      const firstField = (['id', 'title', 'question', 'audioText', 'explanation', 'correctAnswer', 'options'] as const)
        .find((field) => nextErrors[field]);
      if (firstField) {
        const elementId = {
          id: 'card-id',
          title: 'card-title',
          question: 'card-question',
          audioText: 'card-audio',
          explanation: 'card-explanation',
          correctAnswer: 'card-correct',
          options: 'card-options',
        }[firstField];
        window.setTimeout(() => document.getElementById(elementId)?.focus(), 0);
      }
      return;
    }

    const saved: Card = {
      ...draft,
      id,
      title: draft.title.trim(),
      question: draft.question.trim(),
      audioText: draft.audioText.trim(),
      audioUrl: draft.audioUrl?.trim() ? draft.audioUrl.trim() : undefined,
      imageUrl: draft.imageUrl?.trim() ? draft.imageUrl.trim() : undefined,
      explanation: draft.explanation.trim(),
      correctAnswer: draft.correctAnswer.trim(),
      options: draft.type === 'LISAN' ? undefined : options,
      illustration: { ...draft.illustration, total, present },
    };

    setBusy(true);
    setFormError('');
    setFieldErrors({});
    try {
      const wasEditingId = editingId;
      const result = wasEditingId ? await api.updateCard(wasEditingId, saved) : await api.createCard(saved);
      const updatedCards = await loadCards();
      await onCardsChanged();
      setDraft(null);
      setEditingId(null);
      if (!wasEditingId) {
        clearFilters();
        const savedIndex = updatedCards.findIndex((card) => card.id === saved.id);
        const targetPage = savedIndex >= 0
          ? Math.max(1, Math.ceil((savedIndex + 1) / PAGE_SIZE))
          : Math.max(1, Math.ceil(updatedCards.length / PAGE_SIZE));
        window.setTimeout(() => setPage(targetPage), 0);
      }
      setStatusMessage(
        `${wasEditingId ? `Perubahan kartu ${saved.title} disimpan.` : `Kartu ${saved.title} ditambahkan.`}${result.audioWarning ? ` ${result.audioWarning}` : ''}`,
      );
      setPendingFocusCardId(saved.id);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Kartu gagal disimpan.';
      if (message.includes('Jawaban benar')) setFieldErrors({ correctAnswer: message });
      else if (message.includes('ID kartu')) setFieldErrors({ id: message });
      else setFormError(message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (busy) return;
    const deletedCard = cards.find((card) => card.id === id);
    setBusy(true);
    setLoadError('');
    setStatusMessage('');
    try {
      await api.deleteCard(id);
      await loadCards();
      await onCardsChanged();
      setConfirmDeleteId(null);
      if (editingId === id) {
        setDraft(null);
        setEditingId(null);
        setFieldErrors({});
      }
      setStatusMessage(`Kartu ${deletedCard?.title || id} dihapus.`);
      focusTableTitle();
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Kartu gagal dihapus.');
    } finally {
      setBusy(false);
    }
  };

  const resetToSeed = async () => {
    if (busy) return;
    setBusy(true);
    setLoadError('');
    setStatusMessage('');
    try {
      const data = await api.resetCards();
      setCards(data.cards);
      setConfirmReset(false);
      setDraft(null);
      setEditingId(null);
      setFieldErrors({});
      await onCardsChanged();
      setStatusMessage(`${data.cards.length} kartu bawaan dipulihkan.`);
      focusTableTitle();
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Kartu bawaan gagal dipulihkan.');
    } finally {
      setBusy(false);
    }
  };

  const exportCurrentCards = async () => {
    setExportBusy(true);
    setLoadError('');
    try {
      const blob = await api.exportCards({ q: query, category: categoryFilter, type: typeFilter, status: statusFilter });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'dengaryuk-kartu.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Export Excel gagal.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleImportFile = async (file: File | null) => {
    setImportFile(file);
    setImportPreview(null);
    setImportError('');
    if (!file) return;
    setImportBusy(true);
    try {
      const preview = await api.importPreview(file);
      setImportPreview(preview);
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Pratinjau import gagal.');
    } finally {
      setImportBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!importFile) return;
    setImportBusy(true);
    setImportError('');
    try {
      const result = await api.importCards(importFile, importMode);
      await loadCards();
      await onCardsChanged();
      setImportOpen(false);
      setImportFile(null);
      setImportPreview(null);
      setStatusMessage(
        `Import selesai: ${result.inserted} kartu baru, ${result.updated} diperbarui, ${result.skipped} dilewati.${result.audioWarnings.length > 0 ? ` ${result.audioWarnings.length} audio gagal dibuat dan memakai fallback browser.` : ''}`,
      );
      focusTableTitle();
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Import gagal.');
    } finally {
      setImportBusy(false);
    }
  };

  if (currentUser?.role !== 'admin') {
    return (
      <main className="screen admin-screen">
        <h1>Admin — Kelola Kartu</h1>
        <p className="prototype-note" role="note">
          Masuk dengan akun admin server. Akun dibuat melalui perintah <code>npm run admin:create</code>.
        </p>
        <form onSubmit={login} className="admin-form">
          <label htmlFor="admin-email">Email admin</label>
          <input
            id="admin-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <label htmlFor="admin-pass">Password</label>
          <input
            id="admin-pass"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            aria-invalid={loginError !== ''}
            aria-describedby={loginError ? 'admin-login-error' : undefined}
          />
          {loginError && <p id="admin-login-error" className="field-error" role="alert">{loginError}</p>}
          <button type="submit" className="button button-primary" disabled={loginBusy}>
            {loginBusy ? 'Memproses...' : 'Masuk Admin'}
          </button>
        </form>
        <button type="button" className="button button-secondary" onClick={onExit}>Kembali</button>
      </main>
    );
  }

  return (
    <main className="admin-dashboard">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <strong>DengarYuk</strong>
          <span>Admin</span>
        </div>
        <p className="admin-user-email">{currentUser.email}</p>
        <nav className="admin-nav" aria-label="Admin">
          <button
            type="button"
            className={`admin-nav-item${adminView === 'dashboard' ? ' is-active' : ''}`}
            aria-current={adminView === 'dashboard' ? 'page' : undefined}
            onClick={() => setAdminView('dashboard')}
          >
            Dashboard
          </button>
          <button
            type="button"
            className={`admin-nav-item${adminView === 'cards' ? ' is-active' : ''}`}
            aria-current={adminView === 'cards' ? 'page' : undefined}
            onClick={() => setAdminView('cards')}
          >
            Kelola Kartu
          </button>
        </nav>
        <div className="admin-sidebar-actions">
          <button type="button" className="admin-sidebar-button" onClick={onExit}>Lihat aplikasi</button>
          <button type="button" className="admin-sidebar-button" onClick={onLogout}>Keluar</button>
        </div>
        <p className="admin-sidebar-note">Database: SQLite lokal<br />web/data/dengaryuk.db</p>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div>
            <h1>{adminView === 'dashboard' ? 'Dashboard' : 'Kelola Kartu'}</h1>
            <p>
              {adminView === 'dashboard'
                ? 'Ringkasan konten DengarYuk dan pekerjaan yang perlu diperhatikan.'
                : 'Tambah, ubah, cari, dan saring kartu dari semua materi.'}
            </p>
          </div>
          {adminView === 'cards' && (
            <label className="admin-search">
              <span>Cari kartu</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Judul, ID, atau isi soal..."
              />
            </label>
          )}
          {adminView === 'cards' && (
            <>
              <button type="button" className="button button-secondary admin-add-button" onClick={() => void exportCurrentCards()} disabled={exportBusy || busy}>
                {exportBusy ? 'Export...' : 'Export Excel'}
              </button>
              <button
                type="button"
                className="button button-secondary admin-add-button"
                aria-expanded={importOpen}
                onClick={() => setImportOpen((value) => !value)}
                disabled={busy}
              >
                Import Excel
              </button>
            </>
          )}
          <button
            type="button"
            ref={addCardButtonRef}
            className="button button-primary admin-add-button"
            onClick={adminView === 'dashboard' ? createFromDashboard : startCreate}
            disabled={busy}
          >
            Tambah kartu
          </button>
        </header>

        {loadError && <p className="field-error" role="alert">{loadError}</p>}
        {statusMessage && (
          <p className="admin-status-message" role="status">
            {statusMessage}
          </p>
        )}

        {adminView === 'dashboard' && (
          <>
            <section className="admin-stats" aria-label="Statistik kartu">
              <div className="admin-stat"><strong>{loaded ? stats.total : '—'}</strong><span>Total kartu</span></div>
              <div className="admin-stat"><strong>{loaded ? stats.published : '—'}</strong><span>Terbit</span></div>
              <div className="admin-stat"><strong>{loaded ? stats.draft : '—'}</strong><span>Draft</span></div>
              <div className="admin-stat"><strong>{loaded ? stats.activeCategories : '—'}</strong><span>Materi berisi kartu</span></div>
            </section>

            <div className="admin-dashboard-grid">
              <section className="admin-panel" aria-labelledby="admin-category-summary-title">
                <div className="admin-panel-header">
                  <h2 id="admin-category-summary-title">Ringkasan materi</h2>
                  <span>{loaded ? `${stats.activeCategories} materi berisi kartu` : 'Memuat...'}</span>
                </div>
                <ul className="admin-category-list">
                  {categoryOptions.map((category) => {
                    const count = stats.byCategory.get(category.id) ?? 0;
                    const target = categoryTarget(category.id);
                    const percent = target > 0 ? Math.min(100, Math.round((count / target) * 100)) : 0;
                    return (
                      <li key={category.id}>
                        <button
                          type="button"
                          className="admin-category-row"
                          onClick={() => openCardsWithCategory(category.id)}
                          aria-label={`Lihat kartu ${category.name}`}
                        >
                          <span className="admin-category-name">{category.name}</span>
                          <span className="admin-bar" aria-hidden="true">
                            <span style={{ width: `${percent}%` }} />
                          </span>
                          <strong>{count}</strong>
                          <small>dari {target} target</small>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <div className="admin-dashboard-side">
                <section className="admin-panel admin-side-panel" aria-labelledby="admin-type-summary-title">
                  <div className="admin-panel-header">
                    <h2 id="admin-type-summary-title">Jenis jawaban</h2>
                  </div>
                  <ul className="admin-breakdown-list">
                    {answerTypes.map((type) => (
                      <li key={type}>
                        <span>{TYPE_LABELS[type]}</span>
                        <strong>{typeCounts.get(type) ?? 0}</strong>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="admin-panel admin-side-panel" aria-labelledby="admin-attention-title">
                  <div className="admin-panel-header">
                    <h2 id="admin-attention-title">Perlu perhatian</h2>
                  </div>
                  <div className="admin-attention-body">
                    {draftCards.length > 0 ? (
                      <>
                        <p>{draftCards.length} draft belum terbit.</p>
                        <button type="button" className="button button-secondary" onClick={openDrafts}>
                          Lihat draft
                        </button>
                      </>
                    ) : (
                      <p>Tidak ada draft. Semua kartu yang dimuat sudah terbit.</p>
                    )}
                    <button type="button" className="text-button" onClick={() => setAdminView('cards')}>
                      Lihat semua kartu
                    </button>
                  </div>
                </section>
              </div>
            </div>

            <section className="admin-panel admin-danger-panel" aria-labelledby="admin-reset-title">
              <div className="admin-danger-zone">
                <h2 id="admin-reset-title">Kembalikan seed</h2>
                <p>Ini mengganti seluruh kartu database dengan kartu bawaan.</p>
                {confirmReset ? (
                  <div className="admin-confirm">
                    <p>Hapus semua kartu dan pakai kartu bawaan?</p>
                    <button type="button" className="button button-primary" onClick={() => void resetToSeed()} disabled={busy}>Ya, kembalikan</button>
                    <button type="button" className="button button-secondary" onClick={() => setConfirmReset(false)} disabled={busy}>Batal</button>
                  </div>
                ) : (
                  <button type="button" className="button button-secondary" onClick={() => setConfirmReset(true)} disabled={busy}>
                    Kembalikan kartu bawaan
                  </button>
                )}
              </div>
            </section>
          </>
        )}

        {adminView === 'cards' && (
          <>
        <fieldset className="admin-toolbar">
          <legend className="sr-only">Filter kartu</legend>
          <label>
            Materi
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value as 'all' | CategoryId)}>
              <option value="all">Semua materi</option>
              {categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>
            Tipe jawaban
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as 'all' | AnswerType)}>
              <option value="all">Semua tipe</option>
              {answerTypes.map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
            </select>
          </label>
          <label>
            Status
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | 'published' | 'draft')}>
              <option value="all">Semua status</option>
              <option value="published">Terbit</option>
              <option value="draft">Draft</option>
            </select>
          </label>
          <p className="admin-result-count" role="status">
            {filteredCards.length} dari {cards.length} kartu
          </p>
          {hasActiveFilter && (
            <button type="button" className="text-button" onClick={clearFilters}>Atur ulang filter</button>
          )}
        </fieldset>

        {importOpen && (
          <section className="admin-panel admin-import-panel" aria-labelledby="admin-import-title">
            <div className="admin-panel-header">
              <h2 id="admin-import-title">Import kartu dari Excel</h2>
              <button type="button" className="text-button" onClick={() => setImportOpen(false)} disabled={importBusy}>
                Tutup
              </button>
            </div>
            <div className="admin-form admin-import-body">
              <label htmlFor="card-import-file">File .xlsx</label>
              <input
                id="card-import-file"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={importBusy}
                onChange={(event) => void handleImportFile(event.target.files?.[0] ?? null)}
              />
              {importFile && <p className="field-hint">Dipilih: {importFile.name}</p>}

              <fieldset className="admin-import-mode">
                <legend>Mode import</legend>
                <label>
                  <input
                    type="radio"
                    name="import-mode"
                    checked={importMode === 'upsert'}
                    onChange={() => setImportMode('upsert')}
                  />
                  Perbarui berdasarkan ID
                </label>
                <label>
                  <input
                    type="radio"
                    name="import-mode"
                    checked={importMode === 'only_new'}
                    onChange={() => setImportMode('only_new')}
                  />
                  Hanya kartu baru
                </label>
              </fieldset>

              {importError && (
                <p className="field-error" role="alert">
                  {importError}
                </p>
              )}

              {importPreview && (
                <div className="admin-import-preview" role="status">
                  <p>
                    {importPreview.validRows} baris valid dari {importPreview.totalRows}. {importPreview.newCount} kartu baru,{' '}
                    {importPreview.existingCount} kartu sudah ada.
                  </p>
                  {importPreview.errors.length > 0 && (
                    <>
                      <p>Perbaiki baris berikut sebelum import:</p>
                      <ul className="admin-import-errors">
                        {importPreview.errors.map((item, index) => (
                          <li key={`${item.row}-${item.field}-${index}`}>
                            Baris {item.row}
                            {item.id ? ` (${item.id})` : ''}: {item.message}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}

              <div className="admin-actions">
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => void confirmImport()}
                  disabled={!importFile || !importPreview || importPreview.errors.length > 0 || importBusy}
                >
                  {importBusy ? 'Mengimport...' : 'Import kartu'}
                </button>
                <button type="button" className="button button-secondary" onClick={() => setImportOpen(false)} disabled={importBusy}>
                  Batal
                </button>
              </div>
              <p className="prototype-note" role="note">
                Kosongkan kolom audioUrl agar MP3 dibuat otomatis. Import tidak menghapus kartu yang tidak ada di file.
              </p>
            </div>
          </section>
        )}

        <div className="admin-content">
          <section className="admin-panel admin-table-panel" aria-labelledby="admin-list-title">
            <div className="admin-panel-header">
              <h2 id="admin-list-title" ref={tableTitleRef} tabIndex={-1}>Daftar kartu</h2>
              <span>{loaded ? `Halaman ${currentPage} dari ${totalPages}` : 'Memuat...'}</span>
            </div>

            {filteredCards.length > 0 ? (
              <>
                <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Daftar kartu flashcard yang dapat dicari, disaring, diubah, atau dihapus</caption>
                  <thead>
                    <tr>
                      <th scope="col">Kartu</th>
                      <th scope="col">Materi</th>
                      <th scope="col">Tipe</th>
                      <th scope="col">Status</th>
                      <th scope="col">Ilustrasi</th>
                      <th scope="col">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedCards.map((card) => {
                      const published = card.isPublished !== false;
                      return (
                        <tr key={card.id}>
                          <td>
                            <strong>{card.title || card.id}</strong>
                            <small>{card.id}</small>
                            <small className="admin-question-cell" title={card.question}>{card.question}</small>
                          </td>
                          <td>{categoryName(card.category)}</td>
                          <td>{TYPE_LABELS[card.type]}</td>
                          <td>
                            <span className={`admin-status ${published ? 'is-published' : 'is-draft'}`}>
                              {published ? 'Terbit' : 'Draft'}
                            </span>
                          </td>
                          <td>{card.illustration.kind} · {card.illustration.present}/{card.illustration.total}</td>
                          <td>
                            {confirmDeleteId === card.id ? (
                              <div className="admin-row-confirm">
                                <span>Hapus kartu ini?</span>
                                <button
                                  type="button"
                                  className="button button-primary"
                                  aria-label={`Ya, hapus ${card.title || card.id} (${card.id})`}
                                  onClick={() => void remove(card.id)}
                                  disabled={busy}
                                >
                                  Ya
                                </button>
                                <button
                                  type="button"
                                  ref={(element) => {
                                    if (element) deleteCancelRefs.current.set(card.id, element);
                                    else deleteCancelRefs.current.delete(card.id);
                                  }}
                                  className="button button-secondary"
                                  aria-label={`Batal hapus ${card.title || card.id} (${card.id})`}
                                  onClick={() => cancelDelete(card.id)}
                                  disabled={busy}
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="admin-row-actions">
                                <button
                                  type="button"
                                  ref={(element) => {
                                    if (element) rowEditRefs.current.set(card.id, element);
                                    else rowEditRefs.current.delete(card.id);
                                  }}
                                  className="button button-secondary"
                                  aria-label={`Edit ${card.title || card.id} (${card.id})`}
                                  onClick={() => startEdit(card)}
                                  disabled={busy}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  ref={(element) => {
                                    if (element) rowDeleteRefs.current.set(card.id, element);
                                    else rowDeleteRefs.current.delete(card.id);
                                  }}
                                  className="button button-secondary"
                                  aria-label={`Hapus ${card.title || card.id} (${card.id})`}
                                  onClick={() => setConfirmDeleteId(card.id)}
                                  disabled={busy}
                                >
                                  Hapus
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <AdminPagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageNumbers={pageNumbers}
                onPrevious={() => setPage((value) => Math.max(1, value - 1))}
                onNext={() => setPage((value) => Math.min(totalPages, value + 1))}
                onPageChange={setPage}
              />
              </>
            ) : (
              <div className="admin-empty">
                <p>{loaded ? 'Tidak ada kartu yang cocok dengan pencarian/filter.' : 'Memuat kartu...'}</p>
                {hasActiveFilter && (
                  <button type="button" className="button button-secondary" onClick={clearFilters}>Atur ulang filter</button>
                )}
              </div>
            )}
          </section>

          {draft && (
            <>
              <button type="button" className="admin-drawer-backdrop" aria-label="Tutup editor kartu" onClick={cancelEditor} />
              <section
                ref={drawerRef}
                className="admin-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Editor kartu"
                onKeyDown={handleDrawerKeyDown}
              >
              <form
                className="admin-form admin-drawer-form"
                onSubmit={(event) => { event.preventDefault(); void save(); }}
                aria-labelledby="card-editor-title"
              >
                <div className="admin-drawer-header">
                  <h2 id="card-editor-title" ref={editorTitleRef} tabIndex={-1}>{editingId ? 'Ubah kartu' : 'Kartu baru'}</h2>
                  <button type="button" className="admin-drawer-close" aria-label="Tutup editor kartu" onClick={cancelEditor} disabled={busy}>×</button>
                </div>

                <label htmlFor="card-id">ID kartu</label>
                <input
                  id="card-id"
                  value={draft.id}
                  onChange={(event) => patch({ id: event.target.value })}
                  disabled={Boolean(editingId)}
                  aria-invalid={Boolean(fieldErrors.id)}
                  aria-describedby={fieldErrors.id ? 'card-id-error' : editingId ? 'card-id-hint' : undefined}
                />
                {editingId && !fieldErrors.id && <p id="card-id-hint" className="field-hint">ID tidak bisa diubah setelah kartu dibuat.</p>}
                {fieldErrors.id && <p id="card-id-error" className="field-error" role="alert">{fieldErrors.id}</p>}

                <label htmlFor="card-title">Judul</label>
                <input
                  id="card-title"
                  value={draft.title}
                  onChange={(event) => patch({ title: event.target.value })}
                  aria-invalid={Boolean(fieldErrors.title)}
                  aria-describedby={fieldErrors.title ? 'card-title-error' : undefined}
                />
                {fieldErrors.title && <p id="card-title-error" className="field-error" role="alert">{fieldErrors.title}</p>}

                <label htmlFor="card-question">Soal</label>
                <textarea
                  id="card-question"
                  rows={3}
                  value={draft.question}
                  onChange={(event) => patch({ question: event.target.value })}
                  aria-invalid={Boolean(fieldErrors.question)}
                  aria-describedby={fieldErrors.question ? 'card-question-error' : undefined}
                />
                {fieldErrors.question && <p id="card-question-error" className="field-error" role="alert">{fieldErrors.question}</p>}

                <label htmlFor="card-audio">Teks audio</label>
                <textarea
                  id="card-audio"
                  rows={3}
                  value={draft.audioText}
                  onChange={(event) => patch({ audioText: event.target.value })}
                  aria-invalid={Boolean(fieldErrors.audioText)}
                  aria-describedby={fieldErrors.audioText ? 'card-audio-error' : undefined}
                />
                {fieldErrors.audioText && <p id="card-audio-error" className="field-error" role="alert">{fieldErrors.audioText}</p>}

                <label htmlFor="card-audio-url">URL audio (opsional — kosongkan untuk generate otomatis)</label>
                <input id="card-audio-url" value={draft.audioUrl ?? ''} onChange={(event) => patch({ audioUrl: event.target.value })} placeholder="https://.../MAT-001.mp3" />

                <label htmlFor="card-explanation">Pembahasan</label>
                <input
                  id="card-explanation"
                  value={draft.explanation}
                  onChange={(event) => patch({ explanation: event.target.value })}
                  aria-invalid={Boolean(fieldErrors.explanation)}
                  aria-describedby={fieldErrors.explanation ? 'card-explanation-error' : undefined}
                />
                {fieldErrors.explanation && <p id="card-explanation-error" className="field-error" role="alert">{fieldErrors.explanation}</p>}

                <label htmlFor="card-category">Materi</label>
                <select
                  id="card-category"
                  value={draft.category}
                  onChange={(event) => patch({ category: event.target.value as CategoryId })}
                >
                  {categoryOptions.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>

                <label htmlFor="card-level">Level</label>
                <select id="card-level" value={draft.level} onChange={(event) => patch({ level: Number(event.target.value) as 1 | 2 })}>
                  <option value={1}>Level 1 (5–6 tahun)</option>
                  <option value={2}>Level 2 (7–8 tahun)</option>
                </select>

                <label htmlFor="card-type">Tipe jawaban</label>
                <select
                  id="card-type"
                  value={draft.type}
                  onChange={(event) => patch({ type: event.target.value as AnswerType, options: event.target.value === 'LISAN' ? undefined : (draft.options ?? ['apel:1', 'apel:2']) })}
                >
                  {answerTypes.map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
                </select>

                {draft.type !== 'LISAN' && (
                  <>
                    <label htmlFor="card-options">Pilihan (pisahkan koma)</label>
                    <input
                      id="card-options"
                      value={optionsText}
                      onChange={(event) => {
                        setOptionsText(event.target.value);
                        setFieldErrors((previous) => {
                          const next = { ...previous };
                          delete next.options;
                          delete next.correctAnswer;
                          return next;
                        });
                      }}
                      placeholder="apel:1, apel:2, apel:3"
                      aria-invalid={Boolean(fieldErrors.options)}
                      aria-describedby={fieldErrors.options ? 'card-options-error' : undefined}
                    />
                    {fieldErrors.options && <p id="card-options-error" className="field-error" role="alert">{fieldErrors.options}</p>}
                  </>
                )}

                <label htmlFor="card-correct">Jawaban benar</label>
                <input
                  id="card-correct"
                  value={draft.correctAnswer}
                  onChange={(event) => patch({ correctAnswer: event.target.value })}
                  aria-invalid={Boolean(fieldErrors.correctAnswer)}
                  aria-describedby={fieldErrors.correctAnswer ? 'card-correct-error' : undefined}
                />
                {fieldErrors.correctAnswer && <p id="card-correct-error" className="field-error" role="alert">{fieldErrors.correctAnswer}</p>}

                <label htmlFor="card-published">Status</label>
                <select
                  id="card-published"
                  value={draft.isPublished === false ? 'draft' : 'published'}
                  onChange={(event) => patch({ isPublished: event.target.value === 'published' })}
                >
                  <option value="published">Diterbitkan</option>
                  <option value="draft">Draft</option>
                </select>

                <fieldset className="admin-fieldset">
                  <legend>Ilustrasi</legend>
                  <label htmlFor="card-kind">Jenis benda</label>
                  <select
                    id="card-kind"
                    value={draft.illustration.kind}
                    onChange={(event) => patchIllustration({ kind: event.target.value as ObjectKind })}
                  >
                    {objectKinds.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                  </select>
                  <label htmlFor="card-total">Jumlah benda</label>
                  <input
                    id="card-total"
                    type="number"
                    min={1}
                    max={12}
                    value={draft.illustration.total}
                    onChange={(event) => patchIllustration({ total: Number(event.target.value) })}
                  />
                  <label htmlFor="card-present">Jumlah terlihat jelas</label>
                  <input
                    id="card-present"
                    type="number"
                    min={0}
                    max={12}
                    value={draft.illustration.present}
                    onChange={(event) => patchIllustration({ present: Number(event.target.value) })}
                  />
                </fieldset>

                <label htmlFor="card-image-url">URL gambar (opsional)</label>
                <input id="card-image-url" value={draft.imageUrl ?? ''} onChange={(event) => patch({ imageUrl: event.target.value })} placeholder="https://.../apel.png" />

                {formError && <p className="field-error" role="alert">{formError}</p>}
                <div className="admin-actions admin-drawer-footer">
                  <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan kartu'}</button>
                  <button type="button" className="button button-secondary" onClick={cancelEditor} disabled={busy}>
                    Batal
                  </button>
                </div>
              </form>
              </section>
            </>
          )}
        </div>
          </>
        )}
      </div>
    </main>
  );
}
