'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { animate, createScope } from 'animejs';

/** Native sticky time for one title entrance, followed by one content entrance. */
export default function ScrollScene({ id, children, paused = false }: { id?: string; children: ReactNode; paused?: boolean }) {
  const root = useRef<HTMLElement>(null);
  const seen = useRef(new Set<HTMLElement>());
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = matchMedia('(max-width: 767px)');
    const groups = [...el.querySelectorAll<HTMLElement>('[data-reveal-title], [data-reveal-content]')];
    const animations: ReturnType<typeof animate>[] = [];
    const scope = createScope({ root });
    let frame = 0;
    const prepare = () => {
      el.dataset.static = String(motion.matches || mobile.matches);
      groups.forEach(group => {
        if (motion.matches || paused || seen.current.has(group)) {
          group.inert = false;
          group.style.removeProperty('opacity');
          group.style.removeProperty('transform');
        } else {
          group.inert = true;
          group.style.opacity = '0';
          group.style.transform = 'translateY(40px)';
        }
      });
    };
    const reveal = (group: HTMLElement) => {
      if (seen.current.has(group)) return;
      seen.current.add(group);
      group.inert = false;
      animations.push(animate(group, { opacity: [0, 1], y: [40, 0], duration: 620, ease: 'outExpo' }));
    };
    const update = () => {
      frame = 0;
      if (motion.matches || paused) return;
      const top = el.getBoundingClientRect().top;
      groups.forEach(group => {
        const isTitle = group.hasAttribute('data-reveal-title');
        const reached = mobile.matches
          ? group.getBoundingClientRect().top < innerHeight * .86
          : top < (isTitle ? innerHeight * .4 : -innerHeight * .18);
        if (reached) reveal(group);
      });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const change = () => { animations.forEach(animation => animation.revert()); prepare(); schedule(); };
    scope.add(prepare);
    schedule();
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    motion.addEventListener('change', change);
    mobile.addEventListener('change', change);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
      motion.removeEventListener('change', change);
      mobile.removeEventListener('change', change);
      animations.forEach(animation => animation.revert());
      scope.revert();
      groups.forEach(group => { group.inert = false; group.style.removeProperty('opacity'); group.style.removeProperty('transform'); });
    };
  }, [paused]);
  return <section className="scroll-scene" id={id} ref={root}><div className="scroll-scene-viewport">{children}</div></section>;
}
