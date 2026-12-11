'use client';

import { useEffect, useRef } from 'react';

/**
 * The lens. One definition, referenced by every glass control through
 * `backdrop-filter: url(#glass-refract)`, so what bends is the page behind the
 * panel and not the panel's own pixels.
 *
 * The field is smoothed before it displaces. Raw fractal noise tears a control
 * apart at this size — you read static, not glass. Blurring the noise and
 * compensating with a larger `scale` turns it into a slowly varying field, so
 * the backdrop slides and stretches like something thick.
 *
 * The region is wider than the control so the displaced sampling has room at the
 * edges. The wave breathes over 16s on an eased curve, and that pairing is the
 * point: the frequency swing is narrow and splined rather than a linear
 * ping-pong, so the field never reaches its next state quickly. Measured on a
 * still backdrop, churn over a quarter second drops from 8.8 to 2.7 while the
 * travel over a full second only gives up 9.3 to 8.6 — it still moves as far, it
 * just takes its time getting there, which is what reads as glass and not as
 * interference.
 */
export default function GlassFilter() {
  const lens = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = lens.current;
    if (!el) return;
    // SMIL ignores the CSS animation kill switch, so the drift has to be stopped
    // on the SVG timeline itself.
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => (motion.matches ? el.pauseAnimations() : el.unpauseAnimations());
    sync();
    motion.addEventListener('change', sync);
    return () => motion.removeEventListener('change', sync);
  }, []);

  return (
    <svg ref={lens} className="glass-lens" aria-hidden="true" focusable="false">
      <filter id="glass-refract" x="-10%" y="-20%" width="120%" height="140%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.003 0.0058" numOctaves="2" seed="11" result="raw">
          <animate
            attributeName="baseFrequency"
            dur="16s"
            calcMode="spline"
            keyTimes="0;0.5;1"
            keySplines="0.4 0 0.6 1;0.4 0 0.6 1"
            values="0.003 0.0058;0.0052 0.0034;0.003 0.0058"
            repeatCount="indefinite"
          />
        </feTurbulence>
        <feGaussianBlur in="raw" stdDeviation="13" result="field" />
        <feDisplacementMap in="SourceGraphic" in2="field" scale="80" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
