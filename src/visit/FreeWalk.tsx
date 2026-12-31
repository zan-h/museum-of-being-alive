'use client';

import { useEffect, useReducer } from 'react';

const directions = [
  { label: 'Move forward', key: 'ArrowUp', letter: 'w', rotation: -90 },
  { label: 'Move backward', key: 'ArrowDown', letter: 's', rotation: 90 },
  { label: 'Turn left', key: 'ArrowLeft', letter: 'a', rotation: 180 },
  { label: 'Turn right', key: 'ArrowRight', letter: 'd', rotation: 0 },
];

// Track inputs separately so releasing one finger or key never cancels another.
// Queue a small first step too, for quick taps between two rendered frames.
export function createWalkInput() {
  const held = new Map<string, number>();
  const taps = new Set<number>();
  return {
    press(id: string, direction: number) {
      if (held.has(id)) return;
      held.set(id, direction);
      taps.add(direction);
    },
    release(id: string) { return held.delete(id); },
    clear() { held.clear(); taps.clear(); },
    active(direction: number) {
      for (const value of held.values()) if (value === direction) return true;
      return false;
    },
    get moving() { return held.size > 0 || taps.size > 0; },
    read(dt: number) {
      const amount = (i: number) => taps.has(i) ? .082 : this.active(i) ? dt : 0;
      const distance = (amount(0) - amount(1)) * 3.2;
      const turn = (amount(2) - amount(3)) * 1.65;
      taps.clear();
      return { distance, turn };
    },
  };
}
export type WalkInput = ReturnType<typeof createWalkInput>;

export function FreeWalkControls({ input }: { input: WalkInput }) {
  const [, refresh] = useReducer(x => x + 1, 0);
  useEffect(() => {
    const reset = () => { input.clear(); refresh(); };
    const release = (event: KeyboardEvent) => {
      if (input.release(event.key.toLowerCase())) refresh();
    };
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target instanceof Element && target.closest('.museum-soundtrack-panel, input, textarea, select, [contenteditable], [role="slider"]')) return;
      const key = event.key.toLowerCase();
      const direction = directions.findIndex(d => d.key.toLowerCase() === key || d.letter === key);
      if (direction < 0) return;
      event.preventDefault();
      if (event.repeat) return;
      // After a click on a mode or playback button, steering returns
      // keyboard control to the aisle so Space can open a nearby caption.
      if (target instanceof HTMLButtonElement && target.closest('.museum-visit')) target.blur();
      input.press(key, direction);
      refresh();
    };
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      input.clear();
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [input]);

  const key = (i: number) => {
    const direction = directions[i];
    const release = (event: React.PointerEvent<HTMLButtonElement>) => {
      if (input.release(String(event.pointerId))) refresh();
    };
    return (
      <button type="button" aria-label={direction.label}
        title={direction.label + ' (' + direction.key + ' or ' + direction.letter.toUpperCase() + ')'}
        aria-keyshortcuts={direction.key + ' ' + direction.letter}
        data-held={input.active(i) || undefined}
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          input.press(String(event.pointerId), i);
          refresh();
        }}
        onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
        onClick={event => {
          if (event.detail) return;
          input.press('tap', i);
          input.release('tap');
        }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path transform={'rotate(' + direction.rotation + ' 12 12)'} d="M4 12h16m-6-6 6 6-6 6" />
        </svg>
      </button>
    );
  };
  return <div className="museum-walk-keys" role="group" aria-label="Free walk controls">
    <span>Move</span>{key(0)}{key(1)}
    <span>Turn</span>{key(2)}{key(3)}
    <small className="museum-sr">Use the arrow keys or W, A, S, D. Space toggles a nearby caption. Escape closes it or returns to the selected work.</small>
  </div>;
}
