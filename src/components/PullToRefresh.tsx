import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  movePullGesture,
  releasePullGesture,
  startPullGesture,
  type PullGesture,
} from '../lib/pullToRefresh';

interface PullToRefreshProps {
  children: ReactNode;
  enabled: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
}

function scrollOffset(): number {
  return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('.player-dock, input, textarea, select, audio'));
}

export function PullToRefresh({
  children,
  enabled,
  refreshing,
  error,
  onRefresh,
}: PullToRefreshProps) {
  const [gesture, setGesture] = useState<PullGesture>(() => startPullGesture());
  const gestureRef = useRef(gesture);
  const enabledRef = useRef(enabled);
  const refreshingRef = useRef(refreshing);
  const onRefreshRef = useRef(onRefresh);

  enabledRef.current = enabled;
  refreshingRef.current = refreshing;
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    let originX = 0;
    let originY = 0;
    let watching = false;

    const publish = (next: PullGesture) => {
      gestureRef.current = next;
      document.documentElement.classList.toggle('is-pulling', next.tracking);
      setGesture(next);
    };

    const onStart = (event: TouchEvent) => {
      if (!enabledRef.current || refreshingRef.current || event.touches.length !== 1) {
        return;
      }
      if (scrollOffset() > 0 || isInteractiveTarget(event.target)) {
        return;
      }
      originX = event.touches[0].clientX;
      originY = event.touches[0].clientY;
      watching = true;
      publish(startPullGesture());
    };

    const onMove = (event: TouchEvent) => {
      if (!watching || event.touches.length !== 1) return;
      const dx = event.touches[0].clientX - originX;
      const dy = event.touches[0].clientY - originY;
      const atTop = scrollOffset() <= 0;
      if (atTop && dy > 0 && dy > Math.abs(dx) && event.cancelable) {
        event.preventDefault();
      }
      publish(
        movePullGesture(gestureRef.current, {
          atTop,
          dx,
          dy,
          fromInteractive: false,
          refreshing: refreshingRef.current,
        }),
      );
    };

    const finish = (commit: boolean) => {
      if (!watching) return;
      const result = commit ? releasePullGesture(gestureRef.current) : { refresh: false };
      watching = false;
      publish(startPullGesture());
      if (result.refresh) onRefreshRef.current();
    };
    const onEnd = () => finish(true);
    const onCancel = () => finish(false);

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onCancel);
    return () => {
      document.documentElement.classList.remove('is-pulling');
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, []);

  const dragging = gesture.offset > 0;
  const showError = Boolean(error) && !refreshing && !dragging;
  const openHeight = refreshing ? 44 : dragging ? gesture.offset : 0;
  const label = refreshing
    ? 'Refreshing…'
    : dragging
      ? gesture.armed
        ? 'Release to refresh'
        : 'Pull to refresh'
      : error;

  return (
    <>
      <div
        className={`pull-indicator${gesture.tracking ? ' is-dragging' : ''}${
          showError ? ' is-error' : ''
        }`}
        style={showError ? undefined : { height: openHeight }}
        role="status"
        aria-live="polite"
        aria-busy={refreshing}
        aria-hidden={openHeight === 0 && !showError}
      >
        {(openHeight > 0 || showError) && label ? <span>{label}</span> : null}
      </div>
      {children}
    </>
  );
}
