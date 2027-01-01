/**
 * Full JavaScript anti-zoom guard stack for iPadOS / iOS Safari.
 * Blocks accidental page pinch, double-tap zoom on non-interactive chrome,
 * Magic Keyboard trackpad pinch (ctrlKey wheel), and Cmd/Ctrl zoom shortcuts,
 * while preserving single-touch taps, enabled buttons, dialog scroll, and
 * canvas-local pointer camera gestures.
 */
export function installIPadNoZoomGuards(): () => void {
  const cleanups: Array<() => void> = [];

  // 1. WebKit pinch/gesture page zoom
  const onGesture = (e: Event) => {
    e.preventDefault();
  };
  for (const evtName of ['gesturestart', 'gesturechange', 'gestureend'] as const) {
    document.addEventListener(evtName, onGesture, { passive: false });
    cleanups.push(() => document.removeEventListener(evtName, onGesture));
  }

  // 2. Multi-touch pinch over HUD/chrome outside canvas
  const onTouchMulti = (e: TouchEvent) => {
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  };
  document.addEventListener('touchstart', onTouchMulti, { passive: false });
  document.addEventListener('touchmove', onTouchMulti, { passive: false });
  cleanups.push(() => {
    document.removeEventListener('touchstart', onTouchMulti);
    document.removeEventListener('touchmove', onTouchMulti);
  });

  // 3. Rapid double-tap zoom on non-interactive or disabled targets only
  let lastTouchEndAt = 0;
  const onTouchEnd = (e: TouchEvent) => {
    const now = performance.now();
    const target = e.target as Element | null;
    const isInteractive =
      target !== null &&
      typeof target.closest === 'function' &&
      target.closest('button:not(:disabled), a, input, select, textarea, label') !== null;
    if (!isInteractive && e.touches.length === 0 && now - lastTouchEndAt <= 320) {
      e.preventDefault();
    }
    lastTouchEndAt = now;
  };
  document.addEventListener('touchend', onTouchEnd, { passive: false });
  cleanups.push(() => document.removeEventListener('touchend', onTouchEnd));

  // 4. Trackpad pinch (Magic Keyboard / desktop browsers)
  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey) {
      e.preventDefault();
    }
  };
  window.addEventListener('wheel', onWheel, { passive: false });
  cleanups.push(() => window.removeEventListener('wheel', onWheel));

  // 5. Hardware-keyboard zoom shortcuts (Cmd/Ctrl + +/-/_/0)
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) {
      e.preventDefault();
    }
  };
  window.addEventListener('keydown', onKeyDown, { passive: false });
  cleanups.push(() => window.removeEventListener('keydown', onKeyDown));

  return () => {
    for (const fn of cleanups) fn();
  };
}
