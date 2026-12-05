import type { RefObject } from 'react';
import { formatAudioTime } from '../lib/content';
import { PLAYBACK_RATES, type PlaybackRate } from '../lib/storage';
import type { Article } from '../types/content';

interface AudioPlayerProps {
  articles: Article[];
  activeArticle: Article | null;
  audioUrl: string | null;
  hasTimings: boolean;
  audioRef: RefObject<HTMLAudioElement | null>;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: PlaybackRate;
  audioError: string | null;
  onSelectArticle: (articleId: string) => void;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onSkip: (deltaSeconds: number) => void;
  onRateChange: (rate: PlaybackRate) => void;
  onLoadedMetadata: () => void;
  onTimeUpdate: () => void;
  onPlayEvent: () => void;
  onPauseEvent: () => void;
  onEndedEvent: () => void;
  onAudioError: () => void;
}

export function AudioPlayer({
  articles,
  activeArticle,
  audioUrl,
  hasTimings,
  audioRef,
  isPlaying,
  currentTime,
  duration,
  playbackRate,
  audioError,
  onSelectArticle,
  onTogglePlay,
  onSeek,
  onSkip,
  onRateChange,
  onLoadedMetadata,
  onTimeUpdate,
  onPlayEvent,
  onPauseEvent,
  onEndedEvent,
  onAudioError,
}: AudioPlayerProps) {
  const hasAudio = Boolean(audioUrl) && !audioError;
  const maxDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const clampedTime = Math.min(currentTime, maxDuration || currentTime);

  return (
    <section
      className={`player-dock${!hasAudio ? ' is-unavailable' : ''}`}
      aria-label="Audio player"
    >
      <div className="player-inner">
        <audio
          ref={audioRef}
          src={audioUrl ?? undefined}
          playsInline
          preload="metadata"
          onLoadedMetadata={onLoadedMetadata}
          onTimeUpdate={onTimeUpdate}
          onPlay={onPlayEvent}
          onPause={onPauseEvent}
          onEnded={onEndedEvent}
          onError={onAudioError}
        />

        <div className="player-top-row">
          {articles.length > 1 && (
            <div className="player-article-tabs" role="tablist" aria-label="Choose article audio">
              {articles.map((article, idx) => {
                const selected = article.id === activeArticle?.id;
                return (
                  <button
                    key={article.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`player-article-tab${selected ? ' is-active' : ''}`}
                    onClick={() => onSelectArticle(article.id)}
                  >
                    Article {idx + 1}
                  </button>
                );
              })}
            </div>
          )}

          <div className="player-track-meta">
            <span className="player-track-title">
              {activeArticle ? activeArticle.title : 'No article selected'}
            </span>
            {!hasAudio ? (
              <span className="player-status-note" role="status">
                {audioError ?? 'Audio not yet available.'}
              </span>
            ) : !hasTimings ? (
              <span className="player-status-note">
                Audio ready · sentence sync unavailable
              </span>
            ) : null}
          </div>
        </div>

        <div className="player-controls-row">
          <div className="player-transport">
            <button
              type="button"
              className="icon-btn skip-btn"
              disabled={!hasAudio}
              onClick={() => onSkip(-10)}
              aria-label="Back 10 seconds"
              title="Back 10 seconds"
            >
              -10s
            </button>

            <button
              type="button"
              className="play-btn"
              disabled={!hasAudio}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
            >
              {isPlaying ? (
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" />
                  <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path d="M7 4.5v15l12.5-7.5L7 4.5z" fill="currentColor" />
                </svg>
              )}
            </button>

            <button
              type="button"
              className="icon-btn skip-btn"
              disabled={!hasAudio}
              onClick={() => onSkip(10)}
              aria-label="Forward 10 seconds"
              title="Forward 10 seconds"
            >
              +10s
            </button>
          </div>

          <div className="player-scrubber">
            <span className="time-label" aria-hidden="true">
              {formatAudioTime(clampedTime)}
            </span>
            <input
              type="range"
              className="scrubber-input"
              min={0}
              max={maxDuration || 100}
              step={0.1}
              value={maxDuration ? clampedTime : 0}
              disabled={!hasAudio || maxDuration === 0}
              aria-label="Audio progress"
              aria-valuetext={`${formatAudioTime(clampedTime)} of ${formatAudioTime(maxDuration)}`}
              onChange={(e) => onSeek(Number.parseFloat(e.target.value))}
            />
            <span className="time-label" aria-hidden="true">
              {maxDuration ? formatAudioTime(maxDuration) : '--:--'}
            </span>
          </div>
        </div>

        <div className="player-speed-row" role="group" aria-label="Playback speed">
          <span className="speed-label">Speed</span>
          <div className="speed-options">
            {PLAYBACK_RATES.map((rate) => {
              const active = playbackRate === rate;
              const label = rate === 1 ? '1.0×' : `${rate}×`;
              return (
                <button
                  key={rate}
                  type="button"
                  className={`speed-btn${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onRateChange(rate)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
