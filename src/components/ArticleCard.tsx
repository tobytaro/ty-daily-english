import { useEffect, useMemo, useRef, useState } from 'react';
import {
  groupSentencesIntoParagraphs,
  hasSentenceTimings,
  isTimedSentence,
  resolveSafeExternalHref,
} from '../lib/content';
import type { Article } from '../types/content';

interface ArticleCardProps {
  article: Article;
  articleNumber: number;
  imageUrl: string | null;
  hasAudio: boolean;
  isActiveArticle: boolean;
  isPlaying: boolean;
  activeSentenceIndex: number;
  onSelectArticle: (articleId: string) => void;
  onSentenceTap: (articleId: string, sentenceIndex: number, startSeconds: number) => void;
}

export function ArticleCard({
  article,
  articleNumber,
  imageUrl,
  hasAudio,
  isActiveArticle,
  isPlaying,
  activeSentenceIndex,
  onSelectArticle,
  onSentenceTap,
}: ArticleCardProps) {
  const sentenceRefs = useRef<Map<number, HTMLSpanElement>>(new Map());
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [imageUrl]);

  const imageAlt =
    typeof article.image?.alt === 'string' ? article.image.alt.trim() : '';
  const imageCredit =
    typeof article.image?.credit === 'string' ? article.image.credit.trim() : '';
  const imageHref = resolveSafeExternalHref(article.image?.href);
  const paragraphs = useMemo(
    () => groupSentencesIntoParagraphs(article.sentences),
    [article.sentences],
  );
  const timed = useMemo(
    () => hasAudio && hasSentenceTimings(article.sentences),
    [article.sentences, hasAudio],
  );

  useEffect(() => {
    if (!isActiveArticle || !timed || activeSentenceIndex < 0) return;
    const node = sentenceRefs.current.get(activeSentenceIndex);
    if (!node) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    node.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [activeSentenceIndex, isActiveArticle, timed]);

  return (
    <article
      id={`article-${article.id}`}
      className={`article-card${isActiveArticle ? ' is-selected' : ''}`}
      aria-labelledby={`heading-${article.id}`}
    >
      <div className="article-reading-pane">
        <div className="article-kicker-row">
          <span className="article-kicker">Article {articleNumber}</span>

          <button
            type="button"
            className={`article-audio-chip${isActiveArticle ? ' is-current' : ''}`}
            onClick={() => onSelectArticle(article.id)}
            aria-pressed={isActiveArticle}
          >
            {hasAudio
              ? isActiveArticle && isPlaying
                ? 'Playing in player'
                : isActiveArticle
                  ? 'Selected in player'
                  : 'Load in player'
              : isActiveArticle
                ? 'Audio not yet available.'
                : 'Select in player'}
          </button>
        </div>

        <h2 id={`heading-${article.id}`} className="article-title">
          {article.title}
        </h2>

        {imageUrl && !imageFailed && (
          <figure className="article-figure">
            <img
              src={imageUrl}
              alt={imageAlt}
              className="article-image"
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
            />
            {imageCredit && (
              <figcaption className="article-credit">
                <span className="article-credit-label">Photo: </span>
                {imageHref ? (
                  <a
                    href={imageHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="article-credit-link"
                  >
                    {imageCredit}
                  </a>
                ) : (
                  <span>{imageCredit}</span>
                )}
              </figcaption>
            )}
          </figure>
        )}

        {timed && (
          <p className="sync-hint">
            Tap any sentence to jump to it and play.
          </p>
        )}

        <div className="article-body">
          {paragraphs.map((group, pIdx) => (
            <p key={pIdx} className="article-paragraph">
              {group.map(({ index, sentence }, itemIdx) => {
                const sentenceTimed = hasAudio && isTimedSentence(sentence);
                const isHighlighted =
                  isActiveArticle && sentenceTimed && activeSentenceIndex === index;

                return (
                  <span key={index}>
                    <span
                      ref={(el) => {
                        if (el) {
                          sentenceRefs.current.set(index, el);
                        } else {
                          sentenceRefs.current.delete(index);
                        }
                      }}
                      data-sentence-index={index}
                      className={[
                        'sentence',
                        sentenceTimed ? 'is-interactive' : '',
                        isHighlighted ? 'is-highlighted' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      role={sentenceTimed ? 'button' : undefined}
                      tabIndex={sentenceTimed ? 0 : undefined}
                      aria-current={isHighlighted ? 'true' : undefined}
                      onClick={
                        sentenceTimed
                          ? () => onSentenceTap(article.id, index, sentence.start)
                          : undefined
                      }
                      onKeyDown={
                        sentenceTimed
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onSentenceTap(article.id, index, sentence.start);
                              }
                            }
                          : undefined
                      }
                    >
                      {sentence.text}
                    </span>
                    {itemIdx < group.length - 1 ? ' ' : ''}
                  </span>
                );
              })}
            </p>
          ))}
        </div>
      </div>

      {article.vocabulary.length > 0 && (
        <section
          className="vocab-section"
          aria-labelledby={`vocab-${article.id}`}
        >
          <h3 id={`vocab-${article.id}`} className="section-label">
            Vocabulary
          </h3>
          <dl className="vocab-list">
            {article.vocabulary.map((item) => (
              <div key={item.word} className="vocab-item">
                <dt className="vocab-word">{item.word}</dt>
                <dd className="vocab-meaning">{item.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </article>
  );
}
