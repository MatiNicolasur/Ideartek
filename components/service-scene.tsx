'use client';
import { useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';

export default function ServiceScene({ kind, paused }: { kind: string; paused: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const pause = useRef(paused);
  const update = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { pause.current = paused; update.current?.(); }, [paused]);
  useEffect(() => {
    let disposed = false;
    let teardown = () => {};
    async function mount() {
      const T = await import('three');
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      const { RoundedBoxGeometry } = await import('three/examples/jsm/geometries/RoundedBoxGeometry.js');
      if (disposed || !host.current) return;
      setReady(false);
      const el = host.current;
      let renderer: InstanceType<typeof T.WebGLRenderer>;
      try { renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); } catch { return; }
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.setClearColor(0, 0);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      el.appendChild(renderer.domElement);
      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(35, 1, .1, 50);
      camera.position.set(0, .3, 8.5);
      const pmrem = new T.PMREMGenerator(renderer), room = new RoomEnvironment();
      const env = pmrem.fromScene(room, .04);
      scene.environment = env.texture;
      room.dispose(); pmrem.dispose();
      const purple = new T.MeshPhysicalMaterial({ color: '#8a31da', metalness: .65, roughness: .22, clearcoat: 1 });
      const orange = new T.MeshPhysicalMaterial({ color: '#ea6024', metalness: .35, roughness: .2, clearcoat: 1 });
      const chrome = new T.MeshPhysicalMaterial({ color: '#eadcf3', metalness: .95, roughness: .16 });
      const black = new T.MeshStandardMaterial({ color: '#18121f', metalness: .4, roughness: .3 });
      const cream = new T.MeshStandardMaterial({ color: '#f6edf7', roughness: .35 });
      const aim = new T.Group(); scene.add(aim);
      const model = new T.Group(); aim.add(model);
      const textures: InstanceType<typeof T.Texture>[] = [];
      const mesh = (geo: import('three').BufferGeometry<import('three').NormalBufferAttributes>, mat: InstanceType<typeof T.Material>, parent = model) => { const m = new T.Mesh(geo, mat); parent.add(m); return m; };
      const box = (w:number,h:number,d:number,mat:InstanceType<typeof T.Material>,x=0,y=0,z=0) => { const m=mesh(new RoundedBoxGeometry(w,h,d,3,.055),mat);m.position.set(x,y,z);return m; };
      const rod = (a:number[], b:number[], radius=.026, mat=chrome, parent=model) => { const start=new T.Vector3(...a as [number,number,number]), end=new T.Vector3(...b as [number,number,number]);const m=mesh(new T.CylinderGeometry(radius,radius,start.distanceTo(end),10),mat,parent);m.position.copy(start).add(end).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());return m; };
      const orbitGroups: InstanceType<typeof T.Group>[] = [];
      if (kind === 'web') {
        box(3.25,2.05,.22,purple,0,.45,0);
        box(3.04,1.82,.035,black,0,.46,.13);
        const canvas=document.createElement('canvas');canvas.width=900;canvas.height=520;
        const ctx=canvas.getContext('2d')!;
        ctx.fillStyle='#131214';ctx.fillRect(0,0,900,520);
        ctx.fillStyle='#8a31da';ctx.fillRect(0,0,900,42);
        ctx.fillStyle='#f6edf7';[24,44,64].forEach(x=>{ctx.beginPath();ctx.arc(x,21,5,0,Math.PI*2);ctx.fill()});
        ctx.font='20px monospace';ctx.fillStyle='#c599ef';ctx.fillText('IDEARTEK / DIGITAL STUDIO',50,95);
        ctx.font='bold 100px Arial';ctx.fillStyle='#f6edf7';ctx.fillText('hello,',50,220);
        ctx.font='italic 115px Georgia';ctx.fillStyle='#c599ef';ctx.fillText('world.',50,325);
        ctx.fillStyle='#ea6024';ctx.fillRect(52,390,225,45);ctx.fillStyle='#131214';ctx.font='18px Arial';ctx.fillText('Una idea, en vivo ↗',68,419);
        ctx.strokeStyle='#8a31da';ctx.lineWidth=24;ctx.beginPath();ctx.ellipse(680,275,115,140,.45,0,Math.PI*2);ctx.stroke();
        const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;textures.push(tex);
        const screen=mesh(new T.PlaneGeometry(2.9,1.68),new T.MeshBasicMaterial({map:tex}));screen.position.set(0,.46,.155);
        box(.24,.7,.26,chrome,0,-.85,-.03);box(1.4,.12,.9,chrome,0,-1.21,.16);
        const keyboard=box(2.65,.13,.9,black,0,-1.38,1.1);keyboard.rotation.x=.08;
        for(let r=0;r<4;r++)for(let c=0;c<12;c++)box(.15,.055,.12,(r===0&&c===0)?orange:cream,-1.12+c*.2,-1.275, .78+r*.18);
        box(.9,.035,.12,purple,0,-1.275,1.47);
        model.rotation.set(.08,-.38,-.055);
      } else if (kind === 'shop') {
        // Open wire basket: individually modeled bars, frame and handle.
        const back=-.9, front=.95;
        rod([-1.05,.95,back],[1.05,.95,back],.045);
        rod([-1.05,.95,back],[-1.05,.95,front],.045);rod([1.05,.95,back],[1.05,.95,front],.045);rod([-1.05,.95,front],[1.05,.95,front],.045);
        for(let i=0;i<9;i++){const x=-.9+i*.225;rod([x,.93,front],[x*.8,-.05,.65]);rod([x,.93,back],[x*.8,-.05,back]);rod([x*.8,-.05,back],[x*.8,-.05,.65]);}
        for(let i=0;i<7;i++){const z=back+i*.28;rod([-1.05,.95,z],[-.85,-.05,z*.85]);rod([1.05,.95,z],[.85,-.05,z*.85]);}
        for(const y of [.27,.61]){rod([-1,y,back],[1,y,back]);rod([-1,y,front],[1,y,front]);rod([-1,y,back],[-1,y,front]);rod([1,y,back],[1,y,front]);}
        rod([-.85,-.08,-.85],[.85,-.08,-.85],.055);rod([-.85,-.08,.7],[.85,-.08,.7],.055);
        for(const x of [-.8,.8]){rod([x,-.85,.9],[x,-.08,-.8],.055);rod([x,-.85,.9],[x,-.85,-1],.055);rod([x,-.08,-.8],[x,1.35,-1.18],.05);}
        rod([-.8,1.35,-1.18],[.8,1.35,-1.18],.085,purple);
        for(const x of [-.82,.82])for(const z of [-.9,.78]){const wheel=mesh(new T.TorusGeometry(.21,.065,12,28),black);wheel.rotation.y=Math.PI/2;wheel.position.set(x,-1.06,z);const hub=mesh(new T.SphereGeometry(.08,12,10),orange);hub.position.copy(wheel.position);}
        box(.92,1.05,.8,purple,-.28,.49,-.08);box(.7,.78,.7,orange,.47,.4,.22);box(.97,.06,.84,chrome,-.28,1.03,-.08);
        model.rotation.set(.2,-.55,-.09);model.scale.setScalar(1.05);
      } else if (kind === 'paid') {
        box(1.65,2.95,.2,purple,0,-.24,0);
        box(1.51,2.79,.035,black,0,-.24,.115);
        const canvas=document.createElement('canvas');canvas.width=480;canvas.height=860;
        const ctx=canvas.getContext('2d')!;
        ctx.fillStyle='#f6edf7';ctx.fillRect(0,0,480,860);
        ctx.fillStyle='#131214';ctx.font='bold 22px Arial';ctx.fillText('9:41',32,44);
        ctx.fillStyle='#8a31da';ctx.beginPath();ctx.arc(52,106,21,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#131214';ctx.font='bold 25px Arial';ctx.fillText('tu marca',90,104);
        ctx.font='17px Arial';ctx.fillText('Publicidad',90,129);
        const gradient=ctx.createLinearGradient(0,180,480,580);gradient.addColorStop(0,'#8a31da');gradient.addColorStop(1,'#c599ef');
        ctx.fillStyle=gradient;ctx.fillRect(20,163,440,430);
        ctx.fillStyle='#f6edf7';ctx.font='bold 62px Arial';ctx.fillText('Una idea.',43,287);ctx.fillText('Mil formas',43,360);ctx.fillText('de llegar.',43,433);
        ctx.fillStyle='#ea6024';ctx.beginPath();ctx.arc(365,518,42,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#131214';ctx.font='34px Arial';ctx.fillText('↗',350,530);
        ctx.fillStyle='#8a31da';ctx.fillRect(20,622,440,60);ctx.fillStyle='#f6edf7';ctx.font='bold 22px Arial';ctx.fillText('Conoce más',42,660);
        ctx.fillStyle='#131214';ctx.font='26px Arial';ctx.fillText('♡   ◯   ↗',25,727);
        ctx.fillStyle='#c599ef';ctx.fillRect(25,757,340,10);ctx.fillRect(25,782,260,10);
        const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;textures.push(tex);
        const screen=mesh(new T.PlaneGeometry(1.4,2.55),new T.MeshBasicMaterial({map:tex}));screen.position.set(0,-.24,.139);
        box(.43,.065,.015,black,0,1.08,.16);box(.42,.035,.015,chrome,0,-1.59,.16);
        const heart=new T.Shape();heart.moveTo(0,-.48);heart.bezierCurveTo(-.16,-.29,-.6,.02,-.6,.3);heart.bezierCurveTo(-.6,.72,-.14,.82,0,.47);heart.bezierCurveTo(.14,.82,.6,.72,.6,.3);heart.bezierCurveTo(.6,.02,.16,-.29,0,-.48);
        const like=mesh(new T.ExtrudeGeometry(heart,{depth:.18,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.055,bevelThickness:.055}),orange);
        like.scale.setScalar(.64);like.position.set(.44,1.75,.18);like.rotation.set(-.12,-.12,.13);
        model.rotation.set(.04,-.24,-.06);
      } else {
        for(const [x,y,z] of [[0,0,0],[.3,.1,.05],[-.22,.16,.1],[.06,-.24,.12],[-.03,.1,-.22]]){const nucleus=mesh(new T.SphereGeometry(.3,28,20),x>.1?orange:purple);nucleus.position.set(x,y,z);}
        for(let i=0;i<3;i++){
          const orbit=new T.Group();orbit.rotation.set(.55,i*Math.PI/3, i*Math.PI/3);model.add(orbit);
          const ring=mesh(new T.TorusGeometry(1.65,.018,8,100),chrome,orbit);ring.scale.y=.66;
          const ellipse=new T.Group();ellipse.scale.y=.66;orbit.add(ellipse);const carrier=new T.Group();ellipse.add(carrier);orbitGroups.push(carrier);
          const electron=mesh(new T.SphereGeometry(.14,20,16),i===1?purple:orange,carrier);electron.position.x=1.65;
        }
        model.rotation.set(.2,-.25,.15);
      }
      (window as unknown as { __scenes?: unknown[] }).__scenes = (window as unknown as { __scenes?: unknown[] }).__scenes ?? [];
      (window as unknown as { __scenes: unknown[] }).__scenes.push({ T, kind, scene, camera, model, aim, renderer });
      scene.add(new T.HemisphereLight(0xffffff,0x582078,2.5));
      const light=new T.DirectionalLight(0xffcfa5,4);light.position.set(3,5,6);scene.add(light);
      const motions=[animate(model.position,{y:[-.08,.12],duration:3600,alternate:true,loop:true,ease:'inOutSine',autoplay:false}),animate(model.rotation,{y:[model.rotation.y-.12,model.rotation.y+.22],z:[model.rotation.z-.03,model.rotation.z+.03],duration:9000,alternate:true,loop:true,ease:'inOutSine',autoplay:false}),...orbitGroups.map((o,i)=>animate(o.rotation,{z:[i*2,Math.PI*2+i*2],duration:4200+i*1100,loop:true,ease:'linear',autoplay:false}))];
      const mq=matchMedia('(prefers-reduced-motion: reduce)');let visible=false,frame=0,lost=false;
      const fine=matchMedia('(hover: hover) and (pointer: fine)');
      const target={x:0,y:0};let previousTime=0;
      const pointerMove=(event:PointerEvent)=>{
        if(!visible||pause.current||mq.matches||!fine.matches||event.pointerType!=='mouse')return;
        const rect=el.getBoundingClientRect();
        target.y=Math.max(-1,Math.min(1,(event.clientX-rect.left-rect.width/2)/(innerWidth/2)))*.22;
        target.x=Math.max(-1,Math.min(1,(event.clientY-rect.top-rect.height/2)/(innerHeight/2)))*.14;
      };
      const resetPointer=()=>{target.x=0;target.y=0;};
      addEventListener('pointermove',pointerMove,{passive:true});
      document.documentElement.addEventListener('pointerleave',resetPointer);
      addEventListener('blur',resetPointer);
      const render=(time:number)=>{const blend=1-Math.exp(-Math.min((time-previousTime)/1000,.05)*7);previousTime=time;aim.rotation.x+=(target.x-aim.rotation.x)*blend;aim.rotation.y+=(target.y-aim.rotation.y)*blend;renderer.render(scene,camera);frame=requestAnimationFrame(render)};
      const sync=()=>{cancelAnimationFrame(frame);const active=visible&&!pause.current&&!mq.matches&&!document.hidden&&!lost;motions.forEach(m=>active?m.resume():m.pause());if(!active){resetPointer();aim.rotation.set(0,0,0);}if(!lost)renderer.render(scene,camera);if(active)frame=requestAnimationFrame(render)};
      const resize=()=>{const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.position.z=Math.max(kind==='web'?10.4:9.3, 5.8/camera.aspect);camera.lookAt(0,kind==='web'?-.18:.1,0);camera.updateProjectionMatrix();if(!lost)renderer.render(scene,camera)};
      const ro=new ResizeObserver(resize);ro.observe(el);resize();
      const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()});io.observe(el);
      const onLost=(e:Event)=>{e.preventDefault();lost=true;setReady(false);sync()};renderer.domElement.addEventListener('webglcontextlost',onLost);
      mq.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);update.current=sync;sync();setReady(true);
      teardown=()=>{removeEventListener('pointermove',pointerMove);document.documentElement.removeEventListener('pointerleave',resetPointer);removeEventListener('blur',resetPointer);cancelAnimationFrame(frame);motions.forEach(m=>m.revert());ro.disconnect();io.disconnect();mq.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);renderer.domElement.removeEventListener('webglcontextlost',onLost);const materials=new Set<InstanceType<typeof T.Material>>();scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m));}});[purple,orange,chrome,black,cream].forEach(m=>materials.add(m));materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());env.dispose();renderer.dispose();renderer.domElement.remove();update.current=null;};
    }
    mount().catch(()=>{if(!disposed)setReady(false)});
    return()=>{disposed=true;teardown()};
  },[kind]);
  return <div className="service-scene" ref={host} role="img" aria-label={kind==='web'?'Computador 3D flotante':kind==='shop'?'Carrito de compras 3D flotante':kind==='paid'?'Teléfono 3D con un me gusta flotante':'Átomo 3D con electrones en órbita'}><span className={'service-scene-fallback '+(ready?'is-ready':'')} aria-hidden="true">{kind==='web'?'↗':kind==='shop'?'+':kind==='paid'?'♡':'✳'}</span></div>;
}
