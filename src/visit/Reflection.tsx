'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { HallwayStageHandle } from '../components/HallwayStage';
import type { CaptionStyle } from '../exhibits/types';
import './reflection.css';

type Props = {
  text: string;
  style: CaptionStyle;
  index: number;
  stage?: RefObject<HallwayStageHandle | null>;
};

function LightTrail({ index, stage }: Pick<Props, 'stage' | 'index'>) {
  const path = useRef<SVGPathElement>(null);
  useLayoutEffect(() => {
    const trace = path.current;
    if (!trace || !stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const plate = stage.current?.labelPosition(index);
    if (!plate) return;
    const anchor = trace.ownerSVGElement!.getBoundingClientRect();
    const dx = plate.x - anchor.x;
    const dy = plate.y - anchor.y;
    // When standing very close, the base can be behind the words.
    if (dy > -12 || Math.hypot(dx, dy) < 54) return;
    trace.setAttribute('d', 'M ' + dx + ' ' + dy + ' C ' + dx + ' ' + (dy * .3) +
      ' ' + (dx * .35) + ' 0 0 0');
  }, [index, stage]);

  return <svg className="museum-light-trail" width="1" height="1" aria-hidden="true">
    <path ref={path} pathLength="1" fill="none" stroke="currentColor" strokeLinecap="round" />
  </svg>;
}

export default function Reflection({ text, style, stage, index }: Props) {
  // Keep the author's whitespace and one continuous, selectable sentence.
  // Stagger short groups instead of animating individual letters.
  const phrases = style === 'light' ? text.match(/\s*(?:\S+\s*){1,4}/g) : null;
  return <div className="museum-reflection" data-caption={style} data-side={index % 2 ? 'right' : 'left'}>
    {style === 'light' && stage && <LightTrail stage={stage} index={index} />}
    <p>{phrases ? phrases.map((phrase, i) =>
      <span key={i} className="museum-phrase" style={{ animationDelay: (200 + 330*i/phrases.length) + 'ms' }}>
        {phrase}
      </span>) : text}</p>
  </div>;
}
