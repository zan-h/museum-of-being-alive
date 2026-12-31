'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { PRESET_EXHIBITS } from '../exhibits/presets';
import { Arrow, numberLabel, usePaging } from './paging';
import type { ExhibitManifest } from '../exhibits/types';
import { roomCover, workCount } from './display';
import './rooms.css';

export function Rooms({ rooms = PRESET_EXHIBITS, name = 'The Museum of Being Alive' }: {
  rooms?: ExhibitManifest[];
  name?: string;
}) {
  const multiple = rooms.length > 1;
  const roomIndex = (i: number) => ((i % rooms.length) + rooms.length) % rooms.length;
  // Unbounded position keeps the same card under the pointer when wrapping around.
  const [position, setPosition] = useState(0);
  const link = useRef<HTMLAnchorElement>(null);
  const refocus = useRef(false);
  const step = useCallback((by: number) => {
    refocus.current = document.activeElement === link.current;
    setPosition(previous => previous + by);
  }, []);
  const { root, drag, handlers } = usePaging(step, false, multiple);
  const active = roomIndex(position);

  useEffect(() => {
    const restore = () => {
      if (location.hash !== '#museum') return;
      const slug = new URLSearchParams(location.search).get('room');
      const index = rooms.findIndex(room => room.slug === slug);
      if (index >= 0) setPosition(index);
    };
    restore();
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, [rooms]);

  useEffect(() => {
    if (refocus.current) link.current?.focus({ preventScroll: true });
    refocus.current = false;
  }, [position]);

  function choose(index: number) {
    const distance = roomIndex(index - active);
    if (distance) step(distance > rooms.length / 2 ? distance - rooms.length : distance);
  }

  function rememberRoom() {
    const url = new URL(location.href);
    url.hash = 'museum';
    url.searchParams.set('room', rooms[active].slug);
    history.replaceState(history.state, '', url);
  }

  return (
    <section ref={root} aria-label={name} aria-roledescription={multiple ? 'carousel' : undefined}
      data-single={!multiple || undefined}
      className="museum-rooms">
      <header className="museum-heading">
        <h2>{name}</h2>
        {multiple && <span aria-live="polite" aria-atomic="true">
          <span className="museum-room-label">Room </span>{numberLabel(active+1)}
          <span className="museum-of"> / {numberLabel(rooms.length)}</span>
          <span className="museum-sr"> — {rooms[active].title}</span>
        </span>}
      </header>
      <div className="museum-stage" {...handlers} data-dragging={drag !== 0 || undefined}>
        {(multiple ? [-2, -1, 0, 1, 2] : [0]).map(delta => {
          const index = roomIndex(position + delta);
          const room = rooms[index];
          const current = delta === 0;
          const cover = roomCover(room);
          return (
            <a
              key={position + delta}
              ref={current ? link : undefined}
              aria-label={current ? 'Enter exhibit — ' + room.title : undefined}
              aria-hidden={!current}
              href={current ? '/museum/' + room.slug : undefined}
              draggable={false}
              onClick={current ? rememberRoom : event => {
                // Selecting this cover adds its href before the browser follows the click.
                event.preventDefault();
                step(delta);
              }}
              className="museum-cover"
              data-position={Math.abs(delta)}
              style={{
                '--position': delta,
                '--drag': drag + 'px',
              } as CSSProperties}
            >
              {cover && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="museum-print" alt="" draggable={false} loading={current ? 'eager' : 'lazy'}
                  decoding="async" src={cover} />
              )}
              <div className="museum-label">
                <h3 data-long={room.title.length > 22 || undefined}>{room.title}</h3>
                <p>{room.subtitle && <span>{room.subtitle} · </span>}{workCount(room)}</p>
                <span className="museum-enter">Enter exhibit <Arrow /></span>
              </div>
            </a>
          );
        })}
      </div>
      {multiple && <div className="museum-navigation">
        <button className="museum-arrow" aria-label="Previous room" onClick={() => step(-1)}><Arrow back /></button>
        <div className="museum-index" role="group" aria-label="Select room">
          {rooms.map((room,i) => (
            <button key={room.id} aria-current={active === i ? 'true' : undefined}
              onClick={() => choose(i)}>
              <span>{room.title}</span>
            </button>
          ))}
        </div>
        <button className="museum-arrow" aria-label="Next room" onClick={() => step(1)}><Arrow /></button>
      </div>}
    </section>
  );
}
