'use client';
import { useEffect, useRef, type ReactNode } from 'react';

/** A shallow drift for the art inside a chapter: the model moves against the copy. */
export default function ParallaxLayer({ children, className, amount = 26, paused = false }: { children: ReactNode; className?: string; amount?: number; paused?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const update = () => {
      frame = 0;
      if (motion.matches || paused) { el.style.removeProperty('transform'); return; }
      const rect = (el.parentElement ?? el).getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) return;
      const progress = Math.max(-1, Math.min(1, (rect.top + rect.height / 2 - innerHeight / 2) / (rect.height / 2 + innerHeight / 2)));
      el.style.transform = `translate3d(0, ${(progress * amount).toFixed(2)}px, 0)`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    motion.addEventListener('change', schedule);
    update();
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', schedule); removeEventListener('resize', schedule); motion.removeEventListener('change', schedule); el.style.removeProperty('transform'); };
  }, [amount, paused]);
  return <div className={className} data-parallax ref={host}>{children}</div>;
}
