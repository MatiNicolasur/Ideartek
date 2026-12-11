'use client';

import { useEffect, useRef, useState } from 'react';

// Light, midtone and shadow glyphs. The ramp is stepped, not smooth: a hard
// threshold per band is what makes it read as terminal art and not as a photo.
// Fifteen steps rather than nine: with one glyph per pixel the extra banding is
// what carries the facets of the star instead of flattening them into two tones.
const GLYPHS = ['@', '%', '#', '8', '&', '$', '*', 'o', '=', '+', '~', ':', '-', '.', ' '];
const BANDS = [0.860, 0.740, 0.630, 0.530, 0.440, 0.360, 0.290, 0.228, 0.174, 0.128, 0.089, 0.058, 0.033, 0.015];
const LEVELS = GLYPHS.length - 1;
// The page ground paints on light grey, where a scatter of the lightest glyphs
// reads as dirt rather than as shade, so it leaves those last steps empty.
const BARE_CLEAR = 2;
const SPIN = {
  web: { y: 0.130, x: 0.180, z: 0.090, bob: 0.085, rate: 0.185 },
  shop: { y: 0.420, x: -0.140, z: 0.110, bob: 0.065, rate: 0.240 },
  growth: { y: -0.260, x: 0.310, z: -0.130, bob: 0.105, rate: 0.155 },
} as const;

export type AsciiKind = keyof typeof SPIN;
export type AsciiVariant = 'panel' | 'bare';

export default function ServiceAscii({ kind, paused, variant = 'panel' }: { kind: AsciiKind; paused: boolean; variant?: AsciiVariant }) {
  const host = useRef<HTMLDivElement>(null);
  const out = useRef<HTMLPreElement>(null);
  const pausedRef = useRef(paused);
  const syncRef = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => { pausedRef.current = paused; syncRef.current?.(); }, [paused]);

  useEffect(() => {
    let disposed = false;
    let teardown = () => {};

    async function mount() {
      const T = await import('three');
      if (disposed || !host.current) return;
      setReady(false);
      const bare = variant === 'bare';
      if (!bare && !out.current) return;
      const el = host.current;
      const pre = out.current ?? document.createElement('pre');
      if (bare) { pre.className = 'service-ascii-grid'; el.appendChild(pre); }

      let renderer: InstanceType<typeof T.WebGLRenderer>;
      try { renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); }
      catch { return; }
      renderer.setPixelRatio(1);
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.3;
      const canvas = renderer.domElement;
      if (bare) canvas.style.display = 'none';
      else canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none';
      el.appendChild(canvas);

      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(42, 1, .1, 60);
      camera.position.set(0, .42, 9.4);
      camera.lookAt(0, .06, 0);

      const spin = SPIN[kind];
      const aim = new T.Group();
      scene.add(aim);
      const model = new T.Group();
      aim.add(model);

      const mirror = variant === 'panel';
      const metal = new T.MeshStandardMaterial({ color: mirror ? '#f7f0fd' : '#a95ce8', metalness: mirror ? .34 : .12, roughness: mirror ? .38 : .3 });
      const body = new T.MeshStandardMaterial({ color: mirror ? '#a95ce8' : '#8a31da', metalness: mirror ? .3 : .1, roughness: mirror ? .44 : .34 });
      const edge = new T.MeshStandardMaterial({ color: mirror ? '#5d2b96' : '#6f22b0', metalness: mirror ? .34 : .1, roughness: mirror ? .48 : .38 });
      const geometries: import('three').BufferGeometry[] = [];

      // Four-pointed star extruded on two crossing planes: a compass rose with
      // long top and bottom points and facets that step the light into bands.
      const profile = (outer: number, inner: number) => {
        const shape = new T.Shape();
        for (let i = 0; i < 8; i++) {
          const radius = i % 2 ? inner : outer;
          const angle = i * Math.PI / 4 - Math.PI / 2;
          const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
          if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
        }
        shape.closePath();
        return shape;
      };
      const extrude = (outer: number, inner: number, depth: number) => {
        const geometry = new T.ExtrudeGeometry(profile(outer, inner), { depth, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .075, bevelThickness: .075, curveSegments: 2 });
        geometry.center();
        geometries.push(geometry);
        return geometry;
      };
      const rose = new T.Mesh(extrude(2.45, .5, .3), metal);
      model.add(rose);
      const cross = new T.Mesh(extrude(1.62, .44, .26), body);
      cross.rotation.y = Math.PI / 2;
      model.add(cross);
      const hubGeometry = new T.IcosahedronGeometry(.42, 1);
      geometries.push(hubGeometry);
      model.add(new T.Mesh(hubGeometry, edge));
      const gemGeometry = new T.OctahedronGeometry(.19, 0);
      geometries.push(gemGeometry);
      for (const [x, y] of [[2.44, 0], [-2.44, 0], [0, 2.44], [0, -2.44]]) {
        const gem = new T.Mesh(gemGeometry, edge);
        gem.position.set(x, y, 0);
        model.add(gem);
      }
      const ringGeometry = new T.TorusGeometry(1.98, .016, 6, 96);
      geometries.push(ringGeometry);
      const ring = new T.Mesh(ringGeometry, metal);
      ring.rotation.x = Math.PI / 2.35;
      model.add(ring);
      model.rotation.z = kind === 'shop' ? .16 : kind === 'growth' ? -.14 : 0;

      scene.add(aim);
      scene.add(new T.HemisphereLight(0xfff4ff, 0x2a1545, bare ? 3.2 : 2.05));
      const key = new T.DirectionalLight(0xfff2e2, bare ? 6.4 : 4.1);
      key.position.set(3.1, 4.8, 4.6);
      scene.add(key);
      const fill = new T.DirectionalLight(0xf0d9ff, bare ? 4.2 : 2.7);
      fill.position.set(-4.2, 2.6, 3.4);
      scene.add(fill);

      // The ASCII grid lives on a small offscreen target; one pixel is one glyph.
      const target = new T.WebGLRenderTarget(1, 1, { depthBuffer: true, stencilBuffer: false });
      // Held in a box so the glyph pass always reads the live buffer.
      const store: { buffer: Uint8Array | null } = { buffer: null };
      let cols = 0, rows = 0, charW = 0;
      // Measure the cell on the element that actually renders it. A separate
      // probe can resolve to a different face and quietly stretch the art.
      const METRICS = 'MMMMM\nMMMMM';
      let advance = .6;
      const measure = () => {
        if (bare) return;
        pre.style.fontSize = '100px';
        pre.style.lineHeight = 'normal';
        pre.textContent = METRICS;
        const box = pre.getBoundingClientRect();
        if (box.width > 0) advance = box.width / 500;
        pre.textContent = '';
      };

      const resize = () => {
        const width = el.clientWidth, height = el.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        if (bare) {
          // A contained piece now, not a ground: the star is framed to fill its
          // own box, with just enough margin that the bob at the top of the
          // travel never clips. The long points reach about 2.78 units once the
          // bob and the bevel are counted, and at this field of view the
          // visible half-height is reach / 1.15, so 3.4 leaves it at ~94%.
          const fit = 3.4;
          const reach = camera.aspect > 1 ? fit : fit / Math.max(.4, camera.aspect);
          camera.fov = 25;
          camera.position.set(0, 0, reach / Math.tan(Math.PI * 25 / 360) / 1.15);
          camera.lookAt(0, 0, 0);
        }
        camera.updateProjectionMatrix();
        // A fixed cell rather than a fixed column count, so the glyphs keep the
        // same size in a small box as in a wide one. The cell is finer than a
        // full-frame ground would want: at 245 px the star is read as a shape
        // first and as characters second, so it buys definition over glyph size.
        const next = bare ? Math.max(56, Math.min(300, Math.round(width / 3.2))) : Math.max(48, Math.min(124, Math.round(width / 6.6)));
        if (next === cols && rows > 0) return;
        cols = next;
        charW = (width * .96) / cols;
        // Row count follows from the panel box and the measured glyph cell, so
        // the grid lands one glyph per render-target pixel.
        rows = Math.max(22, Math.round((height / (charW * 2)) ));
        pre.style.fontSize = `${(charW / advance).toFixed(3)}px`;
        pre.style.lineHeight = `${(charW * 2).toFixed(3)}px`;
        target.setSize(cols, rows);
        store.buffer = new Uint8Array(cols * rows * 4);
        ascii();
      };
      measure();
      const observer = new ResizeObserver(resize);
      observer.observe(el);

      // One glyph per render-target pixel, in both variants. The ground writes
      // the same string into the same kind of block the panel uses.
      function ascii() {
        const buffer = store.buffer;
        // The buffer is sized by the same pair of numbers the loop uses, so a
        // resize can never leave the glyph pass reading past the end.
        if (!buffer || cols <= 0 || rows <= 0 || buffer.length !== cols * rows * 4) return;
        // Past this step the cell is left blank instead of written.
        const limit = bare ? LEVELS - BARE_CLEAR : LEVELS;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.readRenderTargetPixels(target, 0, 0, cols, rows, buffer);
        let text = '';
        for (let y = rows - 1; y >= 0; y--) {
          const base = y * cols * 4;
          for (let x = 0; x < cols; x++) {
            const base4 = base + x * 4;
            const luminance = (buffer[base4] * .2126 + buffer[base4 + 1] * .7152 + buffer[base4 + 2] * .0722) / 255;
            let level = 0;
            while (level < LEVELS && luminance < BANDS[level]) level++;
            // Clamped: a stale grid or a short read must never put the string
            // "undefined" into the art.
            text += level >= limit ? ' ' : (GLYPHS[level] ?? ' ');
          }
          text += '\n';
        }
        pre.textContent = text;
      }

      const motion = matchMedia('(prefers-reduced-motion: reduce)');
      const fine = matchMedia('(hover: hover) and (pointer: fine)');
      const redirect = { x: 0, y: 0 };
      const onPointerMove = (event: PointerEvent) => {
        if (pausedRef.current || motion.matches || !fine.matches || event.pointerType !== 'mouse') return;
        const rect = el.getBoundingClientRect();
        redirect.y = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / (innerWidth * .5))) * .26;
        redirect.x = Math.max(-1, Math.min(1, (event.clientY - rect.top - rect.height / 2) / (innerHeight * .5))) * .18;
      };
      const resetPointer = () => { redirect.x = 0; redirect.y = 0; };
      addEventListener('pointermove', onPointerMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', resetPointer);
      addEventListener('blur', resetPointer);

      let visible = false, frame = 0, elapsed = 0, step = 0, lost = false, previous = 0;
      const render = (time: number) => {
        const dt = previous ? Math.min(.05, (time - previous) / 1000) : .016;
        previous = time;
        elapsed += dt;
        const blend = 1 - Math.exp(-dt * 6.5);
        aim.rotation.x += (redirect.x - aim.rotation.x) * blend;
        aim.rotation.y += (redirect.y - aim.rotation.y) * blend;
        model.rotation.y = elapsed * spin.y + Math.sin(elapsed * spin.rate) * .16;
        model.rotation.x = Math.sin(elapsed * spin.x) * .34;
        model.rotation.z += (Math.cos(elapsed * spin.z) * .1 - model.rotation.z) * blend;
        model.position.y = Math.sin(elapsed * spin.bob) * .26;
        if (++step % 3 === 0) ascii();
        frame = requestAnimationFrame(render);
      };
      const sync = () => {
        cancelAnimationFrame(frame);
        if (visible && !pausedRef.current && !motion.matches && !document.hidden && !lost) frame = requestAnimationFrame(render);
        else { previous = 0; resetPointer(); aim.rotation.set(0, 0, 0); ascii(); }
      };
      const onLost = (event: Event) => { event.preventDefault(); lost = true; sync(); };
      canvas.addEventListener('webglcontextlost', onLost);
      motion.addEventListener('change', sync);
      document.addEventListener('visibilitychange', sync);
      const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0, rootMargin: '25% 0px' });
      io.observe(bare ? (el.closest('section') ?? el.parentElement ?? el) : el);

      resize();
      syncRef.current = sync;
      setReady(true);
      sync();

      teardown = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        io.disconnect();
        removeEventListener('pointermove', onPointerMove);
        document.documentElement.removeEventListener('pointerleave', resetPointer);
        removeEventListener('blur', resetPointer);
        motion.removeEventListener('change', sync);
        document.removeEventListener('visibilitychange', sync);
        canvas.removeEventListener('webglcontextlost', onLost);
        geometries.forEach(geometry => geometry.dispose());
        [metal, body, edge].forEach(material => material.dispose());
        target.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        syncRef.current = null;
      };
    }

    mount().catch(() => { if (!disposed) setReady(false); });
    return () => { disposed = true; teardown(); };
  }, [kind, variant]);

  const label = kind === 'web'
    ? 'Estrella polar 3D girando, dibujada con caracteres ASCII'
    : kind === 'shop'
      ? 'Estrella polar 3D girando rápido, dibujada con caracteres ASCII'
      : 'Estrella polar 3D girando en diagonal, dibujada con caracteres ASCII';

  return <div className="service-ascii" ref={host} role="img" aria-label={label} data-variant={variant}>
    <pre className="service-ascii-grid" ref={out} aria-hidden="true" data-ready={ready}/>
    {variant === 'panel' && <span className="service-ascii-seed" aria-hidden="true">✳</span>}
  </div>;
}
