import { ArrowDown, ArrowUp, ArrowUpDown, GripVertical } from 'lucide-react';
import { useRef, useState } from 'react';
import { numberLabel } from '../visit/paging';
import type { Draft } from './room';
import './reorder.css';

export function Reorder({ works, index, busy, onOrder }: {
  works: Draft[]; index: number; busy: boolean; onOrder: (next: Draft[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<number | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [pick, setPick] = useState<number>();
  const [target, setTarget] = useState<number>();
  const [announcement, announce] = useState('');

  function move(from: number, to: number, swap = false) {
    setPick(undefined);
    setTarget(undefined);
    if (from === to || to < 0 || to >= order.length) return;
    const next = order.slice();
    if (swap) [next[from], next[to]] = [next[to], next[from]];
    else next.splice(to, 0, ...next.splice(from, 1));
    setOrder(next);
    announce('Moved exhibit ' + (from+1) + ' to position ' + (to+1));
    requestAnimationFrame(() => {
      dialog.current?.querySelectorAll('li')[to]?.scrollIntoView({ block: 'nearest' });
    });
  }

  return <>
    <button disabled={busy} onClick={() => {
      setOrder(works.map((_, i) => i));
      setPick(undefined);
      announce('');
      dialog.current!.showModal();
    }}><ArrowUpDown /> Reorder</button>
    <dialog className="make-reorder" aria-labelledby="sort-title" ref={dialog} onClose={() => setOrder([])}>
      <section>
        <div>
          <h2 id="sort-title">Reorder exhibits</h2>
          <p aria-live="polite">{pick === undefined ? 'Tap two exhibits to swap them, drag a row or use the arrows.'
            : 'Swap ' + numberLabel(pick+1) + ' with another exhibit. Tap again to cancel.'}</p>
          <span className="sr-only" aria-live="polite">{announcement}</span>
        </div>
        <ol>{order.map((id, i) => {
          const work = works[id];
          const label = work.title.trim() || 'Exhibit ' + numberLabel(i+1);
          return <li key={id} aria-current={index === id ? 'true' : undefined} data-target={target === i || undefined}
            draggable onDragStart={event => {
              drag.current = i;
              event.dataTransfer.setData('text/plain', String(i));
              event.dataTransfer.effectAllowed = 'move';
            }} onDragOver={event => {
              if (drag.current === null) return;
              event.preventDefault();
              setTarget(i);
            }} onDragEnd={() => { setTarget(undefined); drag.current = null; }}
            onDrop={event => {
              event.preventDefault();
              if (drag.current !== null) move(drag.current, i);
              drag.current = null;
            }}>
            <button aria-pressed={pick === i} aria-label={'Swap ' + numberLabel(i+1) + ' · ' + label}
              onClick={() => pick === undefined ? setPick(i) : move(pick, i, true)}>
              <GripVertical /><small>{numberLabel(i+1)}</small>
              {work.photo ? <img draggable={false} alt="" src={work.photo.dataUrl} /> : <i />}
              <span>{label}</span>
            </button>
            <button aria-label={'Move ' + label + ' earlier'} disabled={i === 0} onClick={() => move(i, i-1)}><ArrowUp /></button>
            <button aria-label={'Move ' + label + ' later'} disabled={i === order.length-1} onClick={() => move(i, i+1)}><ArrowDown /></button>
          </li>;
        })}</ol>
        <div className="make-sort-actions">
          <button onClick={() => dialog.current!.close()}>Cancel</button>
          <button onClick={() => {
            if (order.some((id, i) => id !== i)) onOrder(order.map(id => works[id]));
            dialog.current!.close();
          }}>Save order</button>
        </div>
      </section>
    </dialog>
  </>;
}
