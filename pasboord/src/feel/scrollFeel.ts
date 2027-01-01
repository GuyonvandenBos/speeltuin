export interface ScrollPosition { x: number; y: number; /** Furthest y without stretching. */ max: number; time: number }

const STEP = 56;
const STRETCH = 10;
const MIN_PAUSE = 35;

/**
 * Makes scrolling tangible: a light tick for every bit that passes, and a firmer bump when the
 * page is pulled past its top, bottom or side.
 */
export function createScrollFeel(tick: () => void, bump: () => void) {
  let step = 0;
  let pastEnd = false;
  let pastSide = false;
  let last = -Infinity;

  return ({ x, y, max, time }: ScrollPosition) => {
    const end = y < -STRETCH || y > Math.max(0, max) + STRETCH;
    const side = Math.abs(x) > STRETCH;
    if ((end && !pastEnd) || (side && !pastSide)) bump();
    pastEnd = end;
    pastSide = side;

    const now = Math.round(Math.min(Math.max(y, 0), Math.max(0, max)) / STEP);
    if (now !== step) {
      step = now;
      // A fast flick would otherwise turn into one long buzz.
      if (!end && time - last >= MIN_PAUSE) {
        last = time;
        tick();
      }
    }
  };
}
