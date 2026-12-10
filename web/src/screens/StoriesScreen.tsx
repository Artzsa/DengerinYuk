import { CardIllustration, CheckIcon } from '../components/Illustrations';
import { fill, uiStrings, type UiLanguage } from '../i18n';
import type { StorySummary } from '../types';

interface StoriesScreenProps {
  stories: StorySummary[];
  language: UiLanguage;
  onSelect: (storyId: string) => void;
  onBack: () => void;
}

export function StoriesScreen({ stories, language, onSelect, onBack }: StoriesScreenProps) {
  const t = uiStrings(language);

  return (
    <main className="screen stories-screen">
      <button type="button" className="text-button stories-back" onClick={onBack}>
        {t.backHome}
      </button>
      <h1>{t.storiesTitle}</h1>
      <ul className="story-list">
        {stories.map((story) => (
          <li key={story.id}>
            <button type="button" className="story-card" onClick={() => onSelect(story.id)}>
              <span className="story-cover" aria-hidden="true">
                <CardIllustration kind={story.coverKind} total={1} present={1} />
              </span>
              <span className="story-card-body">
                <strong>{story.title}</strong>
                <span>{story.description}</span>
                <span className="story-meta">
                  {fill(t.storyScenes, { count: story.sceneCount })}
                  {' · '}
                  {story.completed ? t.storyCompleted : t.storyNotCompleted}
                </span>
              </span>
              {story.completed && (
                <span className="story-done-badge" aria-label={t.storyCompleted}>
                  <CheckIcon size={20} />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
