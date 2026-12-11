'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand';
import Hero from '@/components/hero';
import ProjectGallery from '@/components/project-gallery';
import ServiceExplorer from '@/components/service-explorer';
import ScrollScene from '@/components/scroll-scene';
import StudioFinale from '@/components/studio-finale';
import ContactSection from '@/components/contact-section';
import './studio.css';

export default function Home(){
 const [paused,setPaused]=useState(false);const [reduced,setReduced]=useState(false);
 useEffect(()=>{const mq=matchMedia('(prefers-reduced-motion: reduce)');const sync=()=>setReduced(mq.matches);sync();mq.addEventListener('change',sync);return()=>mq.removeEventListener('change',sync)},[]);
 return <div className="studio-shell" data-motion-paused={paused||reduced}>
  <header className="studio-header"><Link className="studio-logo" href="/" aria-label="Ideartek, inicio"><BrandLogo light/></Link><nav aria-label="Navegación principal"><a href="#casos">Casos</a><a href="#servicios">Servicios</a><a href="#metodo">El estudio</a></nav><Link className="studio-contact" href="/agenda" data-glass>Hagamos algo bueno<span>✳</span></Link></header>
  <main id="contenido">
   <Hero paused={paused} reduced={reduced} onTogglePause={()=>setPaused(p=>!p)}/>
   <ProjectGallery paused={paused||reduced}/>
   <ScrollScene id="metodo" paused={paused||reduced}><div className="studio-manifesto"><div data-reveal-title><span className="studio-kicker">IDEARTEK / DE LA IDEA A LO CONCRETO</span><h2>Primero entendemos.<br/><span>Después, <em>creamos.</em></span></h2></div><div className="manifesto-bottom" data-reveal-content><span className="manifesto-mark" aria-hidden="true">✳</span><div>Tu negocio tiene su propia historia. La escuchamos, encontramos lo que necesita y lo convertimos en una experiencia digital con dirección, personalidad y propósito.</div><Link href="/diagnostico">Empecemos por tu idea<span aria-hidden="true">↗</span></Link></div></div></ScrollScene>
   <ServiceExplorer paused={paused||reduced}/>
   <ScrollScene paused={paused||reduced}><StudioFinale paused={paused||reduced}/></ScrollScene>
   <ContactSection/>
  </main>
  <footer className="studio-footer"><Link href="/" className="footer-wordmark" aria-label="Ideartek, inicio"><img src="/brand/wordmark-light.png" alt="Ideartek"/></Link><div><span>© {new Date().getFullYear()} IDEARTEK</span><span>IDEAS CLARAS. TECNOLOGÍA CON SENTIDO.</span><a href="#contenido">VOLVER ARRIBA ↑</a></div></footer><div className="studio-bottom-blur" aria-hidden="true"/>
 </div>;
}
