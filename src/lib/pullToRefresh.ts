export const PULL_START_PX = 10;
export const PULL_THRESHOLD_PX = 72;
export const PULL_MAX_PX = 128;
const PULL_RESISTANCE = 0.55;

export interface PullSample {
  atTop: boolean;
  dx: number;
  dy: number;
  fromInteractive: boolean;
  refreshing: boolean;
}

export interface PullGesture {
  tracking: boolean;
  offset: number;
  armed: boolean;
}

export function startPullGesture(): PullGesture {
  return { tracking: false, offset: 0, armed: false };
}

function dampPull(dy: number): number {
  if (dy <= 0) return 0;
  return Math.min(PULL_MAX_PX, Math.round(dy * PULL_RESISTANCE));
}

export function movePullGesture(gesture: PullGesture, sample: PullSample): PullGesture {
  if (sample.refreshing || sample.fromInteractive || !sample.atTop) {
    return startPullGesture();
  }

  if (!gesture.tracking) {
    const vertical = sample.dy > PULL_START_PX && sample.dy > Math.abs(sample.dx) * 1.2;
    if (!vertical) return gesture;
  }

  const offset = dampPull(sample.dy);
  return {
    tracking: true,
    offset,
    armed: offset >= PULL_THRESHOLD_PX,
  };
}

export function releasePullGesture(gesture: PullGesture): { refresh: boolean } {
  return { refresh: gesture.tracking && gesture.armed };
}
