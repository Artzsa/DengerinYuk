import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CardIllustration,
  CheckIcon,
  HijabAvatar,
  OptionArt,
  optionLabel,
  RetryIcon,
  SpeakerIcon,
  StarIcon,
  VolumeIcon,
} from '../components/Illustrations';
import { fill, uiStrings, type UiLanguage } from '../i18n';
import { shuffleOptions } from '../shuffle';
import { cancelSpeech, speakCard, speakFeedback } from '../speech';
import type { AnswerResponse, PublicCard } from '../types';

interface PlayScreenProps {
  card: PublicCard;
  childName?: string;
  silentMode?: boolean;
  examMode?: boolean;
  language: UiLanguage;
  index: number;
  total: number;
  stars: number;
  onAnswer: (cardId: string, answerKey: string) => Promise<AnswerResponse>;
  onNext: () => void | Promise<void>;
  onExit: () => void;
}

type SpeechState = 'loading' | 'ready' | 'error';

export function PlayScreen({ card, childName, silentMode = false, examMode = false, language, index, total, stars, onAnswer, onNext, onExit }: PlayScreenProps) {
  const t = uiStrings(language);
  const [feedback, setFeedback] = useState<boolean | null>(null);
  const [selectedValue, setSelectedValue] = useState<string | null>(null);
  const [explanation, setExplanation] = useState('');
  const [checking, setChecking] = useState(false);
  const [answerError, setAnswerError] = useState('');
  const [speechState, setSpeechState] = useState<SpeechState>('loading');
  const mounted = useRef(true);
  const options = useMemo(() => shuffleOptions(card.options ?? []), [card.id]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelSpeech();
    };
  }, []);

  useEffect(() => {
    let active = true;
    setFeedback(null);
    setSelectedValue(null);
    setExplanation('');
    setChecking(false);
    setAnswerError('');
    setSpeechState(silentMode ? 'ready' : 'loading');
    if (silentMode) {
      return () => {
        active = false;
        cancelSpeech();
      };
    }
    speakCard(card, language)
      .then(() => {
        if (active && mounted.current) setSpeechState('ready');
      })
      .catch(() => {
        if (active && mounted.current) setSpeechState('error');
      });
    return () => {
      active = false;
      cancelSpeech();
    };
  }, [card.id, card.audioText, silentMode, language]);

  const replay = async () => {
    if (silentMode) return;
    setSpeechState('loading');
    try {
      await speakCard(card, language);
      if (mounted.current) setSpeechState('ready');
    } catch {
      if (mounted.current) setSpeechState('error');
    }
  };

  const choose = async (value: string) => {
    if (checking) return;
    if (examMode ? feedback !== null : feedback === true) return;
    cancelSpeech();
    setSelectedValue(value);
    setChecking(true);
    setAnswerError('');
    try {
      const response = await onAnswer(card.id, value);
      if (!mounted.current) return;
      setExplanation(response.explanation);
      setFeedback(response.correct);
      if (!silentMode) {
        void speakFeedback(response.correct, language).catch(() => undefined);
      }
    } catch {
      if (!mounted.current) return;
      setAnswerError(t.answerError);
      setFeedback(null);
    } finally {
      if (mounted.current) setChecking(false);
    }
  };

  const answerValues = card.type === 'LISAN' ? ['benar', 'salah'] : options;
  const optionKinds = new Set(options.map((value) => value.split(':')[0]));
  const showActualCount =
    card.type === 'PILIH_GAMBAR' && optionKinds.size === 1 && options.every((value) => /:\d+$/.test(value));
  const rowState = feedback === null ? '' : feedback ? 'is-correct' : 'is-wrong';

  return (
    <main className="screen play-screen">
      <header className="play-header">
        <button type="button" className="header-close" onClick={onExit} aria-label={t.exitToHome}>
          <span aria-hidden="true">×</span>
        </button>
        <HijabAvatar size={48} />
        <div className="header-greeting">
          <h1>{t.hello}, {childName || 'teman'}!</h1>
          <p>{t.playSub}</p>
        </div>
        <div
          className="header-pill"
          aria-label={fill(t.pillAria, {
            stars,
            unit: examMode ? t.unitQuestion : t.unitCard,
            current: index + 1,
            total,
          })}
        >
          <span className="pill-stars">
            <StarIcon size={20} />
            <strong>{stars}</strong>
          </span>
          <span className="pill-progress">{examMode ? t.unitQuestion : t.unitCard} {index + 1}/{total}</span>
        </div>
      </header>

      <section className="question-card" aria-label={t.questionCardLabel}>
        {feedback === true && (
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => <span key={i} />)}
          </div>
        )}

        <div className="card-illustration">
          <CardIllustration
            kind={card.illustration.kind}
            total={card.illustration.total}
            present={card.illustration.present}
          />
        </div>

        {silentMode ? (
          <p className="silent-note" role="status">
            {t.silentNote}
          </p>
        ) : (
          <>
            <button
              type="button"
              className="speaker-button"
              onClick={() => void replay()}
              aria-label={t.speakerAgainLabel}
            >
              <SpeakerIcon size={48} className="speaker-icon-white" />
            </button>

            <div className="speaker-status" role="status" aria-live="polite">
              {speechState === 'loading' && t.listening}
              {speechState === 'error' && (
                <span className="speaker-error" role="alert">
                  {t.speechError}
                </span>
              )}
            </div>
          </>
        )}

        {card.narration && <p className="story-narration">{card.narration}</p>}

        <p className="question-text">{card.question}</p>
        {!silentMode && (
          <button type="button" className="replay-button" onClick={() => void replay()}>
            <VolumeIcon size={18} /> {t.listenAgain}
          </button>
        )}
      </section>

      <div className={`answer-row ${rowState}`} role="group" aria-label={t.chooseAnswer}>
        {answerValues.map((value) => {
          const label = card.type === 'LISAN'
            ? value === 'benar' ? t.benar : t.salah
            : optionLabel(value, language);
          const isSelected = selectedValue === value;
          const stateClass = feedback === null
            ? ''
            : isSelected
              ? feedback ? 'selected-correct' : 'selected-wrong'
              : 'is-muted';

          return (
            <button
              key={value}
              type="button"
              className={`answer-button ${stateClass}`}
              disabled={checking || (examMode ? feedback !== null : feedback === true)}
              onClick={() => void choose(value)}
              aria-label={card.type === 'LISAN' ? label : `${t.pickLabel} ${label}`}
            >
              {card.type === 'PILIH_GAMBAR' ? (
                showActualCount ? (
                  <span className="answer-number">{value.split(':')[1]}</span>
                ) : (
                  <>
                    <OptionArt value={value} />
                    <span className="answer-label answer-option-label">{label}</span>
                  </>
                )
              ) : (
                <span className="answer-label">{label}</span>
              )}
              {stateClass === 'selected-correct' && <CheckIcon size={20} />}
            </button>
          );
        })}
      </div>

      {answerError && (
        <p className="field-error answer-error" role="alert">
          {answerError}
        </p>
      )}

      {feedback === false && (
        <>
          <p className="retry-hint" role="status">
            {examMode ? (
              t.wrongExam
            ) : (
              <>
                <RetryIcon size={24} /> {t.retryHint}
              </>
            )}
          </p>
          <p className="answer-explanation">{explanation}</p>
          {examMode && (
            <button type="button" className="button button-primary next-button" onClick={() => void onNext()}>
              {t.next}
            </button>
          )}
        </>
      )}

      {feedback === true && (
        <>
          <p className="success-message" role="status">
            <CheckIcon size={24} /> {t.correctMsg}
          </p>
          <button type="button" className="button button-primary next-button" onClick={() => void onNext()}>
            {t.next}
          </button>
        </>
      )}
    </main>
  );
}
