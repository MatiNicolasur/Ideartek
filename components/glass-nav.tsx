'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';

/**
 * The floating bar.
 *
 * The editorial header at the top of the page is part of the composition, so it
 * scrolls away with it. This is the second, smaller one: an island of glass that
 * is out of the way at the top of the document, slides down once the page has
 * moved, and then stays.
 *
 * Three things it does not do.
 *
 * It never re-renders React on scroll — the loop writes `data-shown`, `data-ink`
 * and `inert` straight onto the node, which is also what takes its links out of
 * the tab order while it is away.
 *
 * Its silhouette is a real SVG clip path rather than a border-radius: four
 * different corner radii and a slight bow on both long edges, so it reads as a
 * cut piece of glass instead of a rectangle. The path is rebuilt from the
 * measured box, because a unit-space path would shear into ellipses at this
 * aspect ratio.
 *
 * And it has no colour of its own. Its veil is one flat tone — pale against the
 * gallery, smoked against the manifesto — with no gradient across the surface,
 * and the bar probes the surfaces beneath it to flip its ink, and which brand
 * mark it shows, so it stays readable over the pale gallery and the dark
 * manifesto alike. The two marks crossfade rather than swap, because the ink
 * changes while you scroll and a hard cut reads as a flicker.
 */

/** The mark on its own — the bar carries no wordmark, which is the other
    header's job. Two tones, because the bar flips its ink with the backdrop. */
function Symbol({ light = false }: { light?: boolean }) {
  return <img className="brand-symbol" src={`/brand/symbol-${light ? 'light' : 'dark'}.png`} alt="" aria-hidden="true" />;
}

/** Four different corner radii, and a bow on each long edge. */
function silhouette(w: number, h: number) {
  const cap = h / 2;
  const tl = Math.min(30, cap);
  const tr = Math.min(20, cap);
  const br = Math.min(34, cap);
  const bl = Math.min(24, cap);
  const bow = Math.min(2.4, h * 0.045);
  const sag = Math.min(3.2, h * 0.06);
  return [
    `M ${tl} ${bow}`,
    `C ${w * 0.28} 0 ${w * 0.72} 0 ${w - tr} ${bow}`,
    `Q ${w} ${bow} ${w} ${tr + bow}`,
    `C ${w} ${h * 0.42} ${w} ${h * 0.58} ${w} ${h - br - sag}`,
    `Q ${w} ${h - sag} ${w - br} ${h - sag}`,
    `C ${w * 0.74} ${h} ${w * 0.26} ${h} ${bl} ${h - sag}`,
    `Q 0 ${h - sag} 0 ${h - bl - sag}`,
    `C 0 ${h * 0.58} 0 ${h * 0.42} 0 ${tl + bow}`,
    `Q 0 ${bow} ${tl} ${bow}`,
    'Z',
  ].join(' ');
}

const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };

/** Luminance of whatever the bar is actually floating over. */
function backdropTone(bar: HTMLElement) {
  const box = bar.getBoundingClientRect();
  const y = box.top + box.height / 2;
  const samples: number[] = [];
  for (const ratio of [0.06, 0.5, 0.94]) {
    for (const node of document.elementsFromPoint(box.left + box.width * ratio, y)) {
      if (node === bar || bar.contains(node)) continue;
      const parts = getComputedStyle(node as HTMLElement).backgroundColor.match(/[\d.]+/g);
      if (!parts || parts.length < 3) continue;
      const alpha = parts.length > 3 ? Number(parts[3]) : 1;
      if (alpha < 0.05) continue;
      samples.push(0.2126 * lin(+parts[0]) + 0.7152 * lin(+parts[1]) + 0.0722 * lin(+parts[2]));
      break;
    }
  }
  return samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : null;
}

export default function GlassNav() {
  const bar = useRef<HTMLElement>(null);
  const cut = useRef<SVGPathElement>(null);

  useEffect(() => {
    const el = bar.current;
    const path = cut.current;
    if (!el || !path) return;

    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0) path.setAttribute('d', silhouette(width, height));
    };

    let frame = 0;
    let probed = 0;
    let tone = 'dark';
    let candidate = 'dark';
    let agreed = 0;

    const update = () => {
      frame = 0;
      measure();
      // Out of the way until the page has actually moved.
      const ashore = scrollY > innerHeight * 0.55;
      if (el.dataset.shown !== String(ashore)) {
        el.dataset.shown = String(ashore);
        el.inert = !ashore;
      }
      // Reading the stack under the bar costs, so it is probed on a clock rather
      // than every frame. A dead band stops a boundary from flickering, and a
      // reading has to repeat before it is believed: during a smooth scroll the
      // bar crosses several sections, and a single sample flips the logo back
      // and forth in the middle of the journey.
      const now = performance.now();
      if (!ashore || now - probed < 120) return;
      probed = now;
      const lum = backdropTone(el);
      if (lum === null) return;
      const next = tone === 'light' ? (lum > 0.42 ? 'dark' : 'light') : (lum < 0.58 ? 'light' : 'dark');
      if (next !== candidate) {
        candidate = next;
        agreed = 1;
        return;
      }
      if (next !== tone && ++agreed >= 2) {
        agreed = 0;
        tone = next;
        el.dataset.ink = next;
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };

    const box = new ResizeObserver(measure);
    box.observe(el);
    schedule();
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      box.disconnect();
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
    };
  }, []);

  return (
    <>
      <svg className="glass-lens" aria-hidden="true" focusable="false">
        <clipPath id="glass-nav-cut" clipPathUnits="userSpaceOnUse">
          <path ref={cut} d="" />
        </clipPath>
      </svg>
      <nav className="glass-nav" ref={bar} data-glass data-shown="false" data-ink="dark" inert aria-label="Navegación flotante">
        <Link className="glass-nav-brand" href="/" aria-label="Ideartek, inicio">
          <span className="glass-nav-mark" data-tone="dark"><Symbol /></span>
          <span className="glass-nav-mark" data-tone="light"><Symbol light /></span>
        </Link>
        <div className="glass-nav-links">
          <Link href="/#casos">Casos</Link>
          <Link href="/#servicios">Servicios</Link>
          <Link href="/#metodo">El estudio</Link>
        </div>
        <Link className="glass-nav-cta" href="/diagnostico">Hablemos<span aria-hidden="true">✳</span></Link>
      </nav>
    </>
  );
}
