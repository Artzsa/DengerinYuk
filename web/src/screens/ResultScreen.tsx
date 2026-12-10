import { StarIcon, TrophyIllustration } from '../components/Illustrations';
import { fill, uiStrings, type UiLanguage } from '../i18n';
import type { SessionResult } from '../types';

interface ResultScreenProps {
  result: SessionResult;
  language: UiLanguage;
  onReplay: () => void;
  onHome: () => void;
  onOpenPaywall: () => void;
}

export function ResultScreen({ result, language, onReplay, onHome, onOpenPaywall }: ResultScreenProps) {
  const t = uiStrings(language);
  const scoreStars =
    result.isDaily && result.total > 0
      ? result.correct / result.total >= 0.9
        ? 3
        : result.correct / result.total >= 0.6
          ? 2
          : 1
      : 0;

  return (
    <main className="screen result-screen">
      <div className="result-trophy">
        <TrophyIllustration />
      </div>
      <h1>{result.isDaily ? t.dailyResultTitle : result.isStory ? t.storyResultTitle : t.regularResultTitle}</h1>
      <p className="result-subtitle">
        {result.isDaily ? t.dailySubtitle : result.isStory ? t.storyResultSubtitle : t.regularSubtitle}
        {result.isDaily && result.streak ? ` ${fill(t.streakSubtitle, { streak: result.streak })}` : ''}
      </p>

      {result.isDaily && result.total > 0 && (
        <div className="result-score-stars" role="img" aria-label={fill(t.starsAria, { stars: scoreStars })}>
          {[0, 1, 2].map((index) => (
            <StarIcon key={index} size={40} filled={index < scoreStars} />
          ))}
        </div>
      )}

      <div className="result-stats">
        <div>
          <strong>{result.correct} dari {result.total}</strong>
          <span>{t.correctAnswers}</span>
        </div>
        {result.isDaily ? (
          <div>
            <strong>{result.total > 0 ? Math.round((result.correct / result.total) * 100) : 0}%</strong>
            <span>{t.quizScore}</span>
          </div>
        ) : (
          <div>
            <strong><StarIcon size={22} /> {result.starsEarned}</strong>
            <span>{t.starsToday}</span>
          </div>
        )}
      </div>

      {result.isDaily && result.recap && result.recap.length > 0 && (
        <section className="result-recap" aria-label={t.recapTitle}>
          <h2>{t.recapTitle}</h2>
          <ol>
            {result.recap.map((item, index) => (
              <li key={`${index}-${item.question}`}>
                <span className={`recap-badge ${item.correct ? 'is-correct' : 'is-wrong'}`}>
                  {item.correct ? t.benar : t.salah}
                </span>
                <span>{item.question}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="result-actions">
        {result.total > 0 && result.correct === result.total && (
          <p className="result-cheer">{t.allCorrect}</p>
        )}
        {result.total === 0 ? (
          <button type="button" className="button button-primary" onClick={onHome}>
            {t.backHome}
          </button>
        ) : result.isDaily ? (
          <>
            <button type="button" className="button button-primary" onClick={onHome}>
              {t.backHome}
            </button>
            <button type="button" className="text-button" onClick={onOpenPaywall}>
              {t.seePackage}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="button button-primary" onClick={onReplay}>
              {result.isStory ? t.playAgainStory : t.replay}
            </button>
            <button type="button" className="button button-secondary" onClick={onHome}>
              {t.backHome}
            </button>
            <button type="button" className="text-button" onClick={onOpenPaywall}>
              {t.seePackage}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
