'use client';

import Link from 'next/link';
import type { CSSProperties } from 'react';

/**
 * The hero is a poster, not a scene.
 *
 * The statement takes the whole width and is uncovered line by line over the
 * backdrop; under it, the one-line offer and the action. No objects: the colour
 * field is the world and the page arriving is the motion. Nothing moves
 * position — everything is revealed with clip-path and opacity — so the resting
 * composition is exactly the finished design.
 *
 * The backdrop is a single graded still (a blurred colour field), kept behind a
 * left-hand scrim so the type never fights it, and drifting very slowly so the
 * surface is alive without asking for attention. The drift, like every other
 * moving part, stops with the global pause and never starts under reduced
 * motion. When the showreel arrives it can take this slot: the <img> becomes a
 * muted looping <video> with the same overlay and hooks.
 */

const INDEX = [
  ['01', 'Diseño'],
  ['02', 'Desarrollo'],
  ['03', 'Captación'],
];

export default function Hero({ paused, reduced, onTogglePause }: {
  paused: boolean;
  reduced: boolean;
  onTogglePause: () => void;
}) {
  return <section className="sh" aria-labelledby="studio-title">
    <div className="sh-bg" aria-hidden="true"><img src="/hero/fondo.jpg" alt="" width={2400} height={1350}/></div>
    <div className="sh-top"><span>ESTUDIO DIGITAL INDEPENDIENTE</span><span>SANTIAGO DE CHILE</span></div>
    <div className="sh-main">
      <h1 className="sh-title" id="studio-title" aria-label="Ideas que mueven negocios">
        <span className="sh-line" style={{ '--i': 0 } as CSSProperties} aria-hidden="true">Ideas</span>
        <span className="sh-line" style={{ '--i': 1 } as CSSProperties} aria-hidden="true">que mueven</span>
        <span className="sh-line" style={{ '--i': 2 } as CSSProperties} aria-hidden="true"><em>negocios.</em><span className="sh-mark">✳</span></span>
      </h1>
      <div className="sh-offer">
        <p>Webs, tiendas online y captación.</p>
        <div className="sh-links">
          <Link className="sh-cta" href="/diagnostico">Empezar un proyecto<span aria-hidden="true">↗</span></Link>
          <a className="sh-secondary" href="#casos">Ver el trabajo<span aria-hidden="true">↓</span></a>
        </div>
      </div>
    </div>
    <div className="sh-bottom">
      <ul className="sh-index" aria-label="Servicios">
        {INDEX.map(([number, name]) => <li key={number}><span>{number}</span>{name}</li>)}
      </ul>
      <div className="sh-end">
        <button className="sh-motion" type="button" onClick={onTogglePause} aria-pressed={paused || reduced} disabled={reduced}>
          <span aria-hidden="true">{paused || reduced ? '▶' : 'Ⅱ'}</span>{paused || reduced ? 'Reanudar' : 'Pausar'}
        </button>
        <span className="sh-scroll">SCROLL <span aria-hidden="true">↓</span></span>
      </div>
    </div>
  </section>;
}
