import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';

export function numberLabel(value: number) {
  return String(value).padStart(2, '0');
}

export function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12h17m-7-7 7 7-7 7" transform={back ? 'rotate(180 12 12)' : undefined} />
    </svg>
  );
}

// The homepage scrolls vertically. Only claim the gesture once its axis is clear.
export function usePaging(step: (direction: number) => void, inRoom = false, enabled = true) {
  const root = useRef<HTMLElement>(null);
  const gesture = useRef({ id: -1, x: 0, y: 0, start: 0, moved: false });
  const [drag, setDrag] = useState(0);

  useEffect(() => {
    const element = root.current;
    if (!element || !enabled) return;
    function handleKey(event: KeyboardEvent) {
      if (!element || event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement;
      if (target.isContentEditable || target.closest('.museum-soundtrack-panel, input, select, textarea, [role="slider"]')) return;
      const rect = element.getBoundingClientRect();
      const centered = rect.top <= innerHeight / 2 && rect.bottom >= innerHeight / 2;
      if (!inRoom && !centered && !(element.contains(target) && rect.bottom > 0 && rect.top < innerHeight)) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopImmediatePropagation();
        step(event.key === 'ArrowRight' ? 1 : -1);
      }
    }

    let lastEvent = -Infinity;
    let distance = 0;
    let stepped = false;
    function handleWheel(event: WheelEvent) {
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.3;
      if (event.ctrlKey || (!inRoom && !horizontal)) return;
      if ((event.target as HTMLElement).closest('.museum-soundtrack')) return;
      const rail = (event.target as HTMLElement).closest('.museum-work-rail');
      if (horizontal && rail && rail.scrollWidth > rail.clientWidth) return;
      const caption = (event.target as HTMLElement).closest('.museum-caption');
      if (!horizontal && caption && caption.scrollHeight > caption.clientHeight) return;
      event.preventDefault();
      if (event.timeStamp - lastEvent > 180) {
        distance = 0;
        stepped = false;
      }
      lastEvent = event.timeStamp;
      distance += (horizontal ? event.deltaX : event.deltaY) * (event.deltaMode === 1 ? 16 : 1);
      if (!stepped && Math.abs(distance) > 35) {
        step(Math.sign(distance));
        stepped = true;
      }
    }

    window.addEventListener('keydown', handleKey, true);
    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', handleKey, true);
      element.removeEventListener('wheel', handleWheel);
    };
  }, [step, inRoom, enabled]);

  const handlers = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (!event.isPrimary || event.button !== 0) return;
      // Release a previous swipe before a user plays or seeks the new clip.
      if ((event.target as Element).closest('.museum-film-controls, .museum-orbit, .museum-soundtrack, button, a')) {
        gesture.current.id = -1;
        gesture.current.moved = false;
        return;
      }
      gesture.current = {
        id: event.pointerId, x: event.clientX, y: event.clientY, start: event.timeStamp, moved: false,
      };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const state = gesture.current;
      if (event.pointerId !== state.id) return;
      const dx = event.clientX - state.x;
      const dy = event.clientY - state.y;
      if (!state.moved) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
        if (Math.abs(dx) < Math.abs(dy)) {
          state.moved = true;
          state.id = -1;
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        state.moved = true;
      }
      if (!inRoom) setDrag(dx);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const state = gesture.current;
      if (state.id !== event.pointerId) return;
      state.id = -1;
      setDrag(0);
      if (!state.moved) return;
      const dx = event.clientX - state.x;
      const speed = Math.abs(dx) / Math.max(1, event.timeStamp - state.start);
      if (Math.abs(dx) > Math.min(innerWidth * 0.12, 90) || (speed > 0.4 && Math.abs(dx) > 26)) {
        step(dx < 0 ? 1 : -1);
      }
    },
    onPointerCancel() {
      gesture.current.id = -1;
      setDrag(0);
    },
    onClickCapture(event: MouseEvent<HTMLElement>) {
      if (gesture.current.moved && event.detail > 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
  return { root, drag, handlers: enabled ? handlers : {} };
}
