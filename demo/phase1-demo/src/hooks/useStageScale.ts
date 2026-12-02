import { useEffect, useState } from 'react';

export const STAGE_WIDTH = 1920;
export const STAGE_HEIGHT = 1080;

/** Pure: the scale that fits a STAGE_WIDTH×STAGE_HEIGHT stage into the viewport. */
export function computeScale(viewportW: number, viewportH: number): number {
  return Math.min(viewportW / STAGE_WIDTH, viewportH / STAGE_HEIGHT);
}

/** Tracks window size and returns the current stage scale (mirrors wall-v2.html fit()). */
export function useStageScale(): number {
  const [scale, setScale] = useState(() => computeScale(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const onResize = () => setScale(computeScale(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', onResize);
    onResize();
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return scale;
}
