export interface SnowOptions {
  /** Element the snow is drawn in. Default: document.body (whole page). */
  container?: HTMLElement;
  /** CSS selector for elements that collect snow. Default: '[data-snow]'. */
  surfaces?: string;
  /** Number of falling flakes. Default: 70. */
  count?: number;
  /** Fall speed multiplier. Default: 0.8. */
  speed?: number;
  /** RGB values, for example '150,180,220'. Default: '245,248,255'. */
  color?: string;
  /** Maximum pile height in px. Default: 11. */
  maxDepth?: number;
  /** How fast piles build up. Default: 1. */
  pileRate?: number;
  /** Let the pointer turn piles into snowballs. Default: true. */
  snowballs?: boolean;
  /** z-index of the snow canvas. Default: 9999. */
  zIndex?: number;
  /** Show nothing if the user prefers reduced motion. Default: true. */
  respectReducedMotion?: boolean;
}

export interface SnowController {
  stop(): void;
  clear(): void;
  pause(): void;
  resume(): void;
}

export function startSnow(options?: SnowOptions): SnowController;
