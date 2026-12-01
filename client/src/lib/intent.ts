/** How long a mouse or pen pointer rests on a link before it counts as intent to open it. */
export const INTENT_DELAY = 80;

/** Tells when someone looks likely to open a link, from what happens to it. */
export type Intent = {
  /** A pointer entered the link: a touch is intent at once; a mouse or pen once it rests there for INTENT_DELAY. */
  pointerEntered(pointerType: string): void;
  /** The pointer left before resting long enough: a sweep across the link, not intent. */
  pointerLeft(): void;
  /** The link took focus (by keyboard, or the press of a click): intent at once. */
  focused(): void;
  /** The link is gone: nothing more counts. */
  dispose(): void;
};

/** Call `onIntent` whenever someone looks likely to open a link, so its page can start loading. */
export function createIntent(onIntent: () => void): Intent {
  let resting: ReturnType<typeof setTimeout> | undefined;
  const stopResting = () => {
    clearTimeout(resting);
    resting = undefined;
  };
  return {
    pointerEntered(pointerType) {
      stopResting();
      if (pointerType === "touch") onIntent();
      else resting = setTimeout(onIntent, INTENT_DELAY);
    },
    pointerLeft: stopResting,
    focused() {
      stopResting();
      onIntent();
    },
    dispose: stopResting,
  };
}
