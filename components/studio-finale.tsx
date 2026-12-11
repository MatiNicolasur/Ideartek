'use client';

import { useState } from 'react';
import Link from 'next/link';
import { HandMark } from '@/components/brand';
import ServiceAscii from '@/components/service-ascii';

// Two phrases built from the same glyph slots. Every slot turns at the same
// instant, so the second phrase is already on the back of the first: one flip,
// no crossfade. Slots the new phrase does not use turn into blank plates.
const rawPhrases = [['Tu próximo', 'gran paso.'], ['Empieza', 'aquí.']];
const phrases = rawPhrases.map(lines => lines.map((line, row) => ({
  row, letters: [...line.padEnd(Math.max(...rawPhrases.map(phrase => phrase[row].length)), '\u00a0')],
})));
const label = (face: number) => ['Tu próximo gran paso.', 'Empieza aquí.'][face];

export default function StudioFinale({ paused = false }: { paused?: boolean }) {
  const [flipped, setFlipped] = useState(false);
  return <div className="studio-finale" data-flipped={flipped} data-motion-paused={paused}>
    {/* The star is the ground of the whole section, not of the title: it is
        painted first so the headline is read over it, and it takes its height
        from the section itself. */}
    <div className="finale-star" aria-hidden="true"><ServiceAscii kind="web" paused={paused} variant="bare"/></div>
    <div data-reveal-title>
      <div className="finale-note"><span className="studio-kicker">UNA BUENA IDEA EMPIEZA CON UNA CONVERSACIÓN.</span><span>EL PRÓXIMO PASO ES TUYO.</span></div>
      <h2 className={`finale-title ${flipped ? 'is-back' : 'is-front'}`} aria-label={label(flipped ? 1 : 0)}>
        {phrases.map((lines, face) => <span className={`finale-phrase finale-phrase--${face === 0 ? 'front' : 'back'}`} aria-hidden="true" key={face}>
          {lines.map(line => <span className="finale-line" key={line.row}>
            {line.letters.map((letter, index) => <span className={`finale-letter${line.row > 0 ? ' finale-letter--serif' : ''}${line.row === 1 && (face === 1 || index >= 5) ? ' finale-letter--purple' : ''}`} key={index}>{letter}</span>)}
          </span>)}
        </span>)}
      </h2>
    </div>
    <div className="finale-bottom" data-reveal-content>
      <p>Cuéntanos dónde estás y hacia dónde quieres ir.<br/>Te ayudamos a encontrar por dónde empezar.</p>
      <Link href="/diagnostico" className="pill-cta" data-glass onPointerEnter={event => { if (event.pointerType === 'mouse' && matchMedia('(hover: hover) and (pointer: fine)').matches) setFlipped(true); }} onPointerLeave={() => setFlipped(false)} onBlur={() => setFlipped(false)}>Empezar mi diagnóstico<span aria-hidden="true"><HandMark/></span></Link>
      <span>SIN COSTO · SIN REGISTRO</span>
    </div>
  </div>;
}
