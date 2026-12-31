'use client';

export default function ViewAngle({ angle, setAngle }: {angle: number; setAngle: (angle: number) => void}) {
  return <div className="museum-orbit" role="group" aria-label="Viewpoint">
    <button type="button" title="Centre the view" aria-label="Centre the view" onClick={() => setAngle(0)}>
      <svg viewBox="0 0 28 20" width="25" height="20" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="M11 15C5 14 2 12 2 9c0-3 5-5 12-5s12 2 12 5c0 2-2 4-6 5M8 11l4 4-5 2" strokeWidth="1.25"/>
        <circle cx="14" cy="9" r="1.6" fill="currentColor"/>
      </svg>
      Angle
    </button>
    <input aria-label="Viewing angle" type="range" min="-44" max="44" step="1" value={angle}
      aria-valuetext={angle === 0 ? 'Centred' : Math.abs(angle) + ' degrees ' + (angle > 0 ? 'right' : 'left')}
      onChange={event => setAngle(event.currentTarget.valueAsNumber)} />
  </div>;
}
