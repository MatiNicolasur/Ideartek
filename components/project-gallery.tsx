'use client';

import { useEffect, useRef, useState } from 'react';
import { projects, type Project } from '@/lib/projects';
import './project-gallery.css';

const last = projects.length - 1;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const pad = (value: number) => String(value).padStart(2, '0');

function ProjectImage({ project, paused, active }: { project: Project; paused: boolean; active: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const sync = () => {
      if (active && visible && !paused && !motion.matches && !document.hidden) void el.play().catch(() => {});
      else el.pause();
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: .1 });
    observer.observe(el);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', sync); motion.removeEventListener('change', sync); el.pause(); };
  }, [active, paused, project.video]);
  return <div className={`case-visual case-visual--${project.id}`} style={{ backgroundColor: project.color }}>
    {project.video && !failed
      ? <video ref={video} src={project.video} poster={project.poster} muted loop playsInline preload="metadata" onError={() => setFailed(true)} aria-label={`Vista de ${project.name}`} />
      : project.poster && !failed
        ? <img src={project.poster} alt={`Vista del sitio de ${project.name}`} loading="lazy" draggable={false} onError={() => setFailed(true)} />
        : <div className="case-placeholder" aria-hidden="true"><span className="case-placeholder-orbit"/><span className="case-placeholder-window"><i/><i/><i/><b/></span><span className="case-placeholder-star">✳</span></div>}
  </div>;
}

export default function ProjectGallery({ paused }: { paused: boolean }) {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const railStack = useRef<HTMLDivElement>(null);
  const activeRef = useRef(0);
  const [active, setActive] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const root = section.current;
    const scene = stage.current;
    if (!root || !scene) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = matchMedia('(max-width: 767px)');
    let frame = 0;
    let previous = -1;
    const update = () => {
      frame = 0;
      const isStatic = motion.matches || mobile.matches;
      root.dataset.static = String(isStatic);
      if (isStatic) {
        cards.current.forEach(card => {
          if (!card) return;
          card.style.removeProperty('transform');
          card.style.removeProperty('opacity');
          card.style.removeProperty('z-index');
          card.style.removeProperty('pointer-events');
        });
        return;
      }
      const rect = root.getBoundingClientRect();
      const travel = Math.max(1, rect.height - innerHeight);
      const position = clamp(-rect.top / travel, 0, 1) * last;
      const current = clamp(Math.round(position), 0, last);
      if (current !== previous) { previous = current; activeRef.current = current; setActive(current); }
      // The card on screen sits on the centre line; its neighbours stack right
      // against it, standing on edge, so the reel reads as one continuous strip.
      // The row of three is the pinned frame, so its own centre is the line the
      // cards cross.
      const focus = scene.clientHeight * .5;
      // The stack step is a fraction of the card itself, not of the scroll
      // range: the deck stays tight however long the section has to be.
      const cardHeight = cards.current[0]?.offsetHeight ?? scene.clientHeight * .54;
      const step = cardHeight * .92;
      cards.current.forEach((card, index) => {
        if (!card) return;
        const distance = index - position;
        const away = Math.abs(distance);
        const side = Math.sign(distance);
        const ramp = Math.min(away, 1);
        const y = side * step * (ramp * .88 + Math.max(0, away - 1) * .55);
        // The deck is one hinge. The card on the line turns to face the viewer
        // and the rest stand almost on edge; the square of the distance is what
        // makes them swing upright as they arrive instead of snapping flat.
        const turn = ramp * ramp;
        const tilt = side * turn * 72;
        const depth = -Math.min(away, 3.4) * 250;
        // A long tail, so three or four of them are still readable behind the
        // one in front.
        const fade = Math.max(0, 1 - Math.pow(away * .45, 2.8));
        card.style.transform = `translate(-50%, -50%) translate3d(0, ${(focus + y).toFixed(1)}px, ${depth.toFixed(1)}px) rotateX(${tilt.toFixed(2)}deg)`;
        card.style.opacity = fade.toFixed(3);
        card.style.zIndex = String(Math.round(120 - away * 12));
        card.style.pointerEvents = fade < .28 ? 'none' : 'auto';
      });
      // The name stack rides the same value, so the name on the centre line is
      // always the case currently on screen.
      const stack = railStack.current;
      if (stack) {
        const pitch = stack.firstElementChild?.getBoundingClientRect().height ?? 0;
        if (pitch > 0) stack.style.transform = `translateY(${(-(position * pitch + pitch / 2)).toFixed(1)}px)`;
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const onMotion = () => { setReduced(motion.matches); setCompact(mobile.matches); schedule(); };
    const resizer = new ResizeObserver(schedule);
    resizer.observe(root);
    resizer.observe(scene);
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    motion.addEventListener('change', onMotion);
    mobile.addEventListener('change', onMotion);
    setCompact(mobile.matches);
    setReduced(motion.matches);
    update();
    return () => { cancelAnimationFrame(frame); resizer.disconnect(); removeEventListener('scroll', schedule); removeEventListener('resize', schedule); motion.removeEventListener('change', onMotion); mobile.removeEventListener('change', onMotion); };
  }, []);

  // Section height is the pinned viewport plus one stop per step. Each stop
  // advances the reel exactly one card, so the cards clear the pinned frame by
  // the time the section releases.
  const stops = ['100svh', ...projects.slice(1).map(() => '86svh')].join(' + ');

  return <section className="case-gallery" id="casos" ref={section} aria-label="Trabajo seleccionado de Ideartek" style={{ height: `calc(${stops})` }}>
    <div className="case-gallery-viewport">
      <div className="case-columns">
        {/* Left column: the name of the case on screen. Text, not controls. */}
        <div className="case-lane case-lane--name">
          <p className="visually-hidden" aria-live="polite">{projects[active].name}, {projects[active].category.toLowerCase()}</p>
          <div className="case-name-stack" ref={railStack}>
            {projects.map((project, index) => <p className="case-name" data-current={active === index} key={project.id}>
              <span className="case-name-text">{project.name}</span>
            </p>)}
          </div>
        </div>

        <div className="case-reel" ref={stage} role="region" aria-roledescription="carrusel vertical" aria-label="Proyectos de Ideartek">
          <div className="case-reel-track">{projects.map((project, index) => <article className="case-entry" data-current={active === index} key={project.id} ref={(node) => { cards.current[index] = node; }} aria-label={`${pad(index + 1)} de ${pad(projects.length)}: ${project.name}`}>
            {project.url && project.status === 'live'
              ? <a className="case-image-link" href={project.url} target="_blank" rel="noopener noreferrer" tabIndex={reduced || compact || active === index ? 0 : -1} aria-label={`Visitar ${project.name} en una pestaña nueva`}><ProjectImage project={project} paused={paused} active={active === index}/></a>
              : <div className="case-image-static"><ProjectImage project={project} paused={paused} active={active === index}/></div>}
            <div className="case-copy"><h3>{project.name}</h3><p>{project.caption}</p></div>
          </article>)}</div>
        </div>

        {/* Right column: what the case is. */}
        <div className="case-lane case-lane--what">
          <div className="case-what-stack">
            {projects.map((project, index) => <div className="case-what" data-current={active === index} key={project.id}>
              <span className="case-what-category">{project.category}</span>
              <p>{project.caption}</p>
            </div>)}
          </div>
        </div>
      </div>
    </div>
  </section>;
}
