import type { Metadata } from 'next';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand';
import AgendaFlow from '@/components/agenda-flow';
import '../studio.css';
import './agenda.css';

export const metadata: Metadata = {
  title: 'Agenda una reunión',
  description:
    'Agenda una reunión de 30 minutos por Google Meet con Ideartek. Definimos qué necesita tu web y qué tiene sentido invertir primero.',
};

export default function Page() {
  return (
    <div className="studio-shell">
      <header className="studio-header">
        <Link className="studio-logo" href="/" aria-label="Ideartek, inicio">
          <BrandLogo light />
        </Link>
        <nav aria-label="Navegación principal">
          <Link href="/#casos">Casos</Link>
          <Link href="/#servicios">Servicios</Link>
          <Link href="/#contacto">Contacto</Link>
        </nav>
        <Link className="studio-contact" data-glass href="/diagnostico">
          Hacer el diagnóstico<span aria-hidden="true">✳</span>
        </Link>
      </header>

      <main id="contenido" className="agenda">
        <aside className="agenda-aside">
          <Link href="/" className="agenda-back">
            Volver al inicio
          </Link>
          <span className="studio-kicker">TU PRÓXIMO PASO</span>
          <h1>
            Hablemos
            <br />
            de tu <em>proyecto.</em>
          </h1>
          <p>
            Treinta minutos por Google Meet. Nos cuentas dónde estás, te decimos qué necesita tu web y qué conviene
            hacer primero.
          </p>
          <ol className="agenda-aside-steps">
            <li>
              <span>01</span>Elige el horario que te acomode
            </li>
            <li>
              <span>02</span>Cuéntanos el contexto de tu negocio
            </li>
            <li>
              <span>03</span>Te llega la invitación con el enlace de Meet
            </li>
          </ol>
          <div className="agenda-aside-note">
            30 MINUTOS · SIN COSTO
            <br />
            SIN COMPROMISO · CHILE Y EL MUNDO
          </div>
          <span className="agenda-aside-star" aria-hidden="true">
            ✳
          </span>
        </aside>

        <div className="agenda-main">
          <AgendaFlow />
        </div>
      </main>

      <footer className="studio-footer">
        <Link href="/" className="footer-wordmark" aria-label="Ideartek, inicio">
          <img src="/brand/wordmark-light.png" alt="Ideartek" />
        </Link>
        <div>
          <span>© {new Date().getFullYear()} IDEARTEK</span>
          <span>IDEAS CLARAS. TECNOLOGÍA CON SENTIDO.</span>
          <Link href="/diagnostico">
            HACER EL DIAGNÓSTICO ↑
          </Link>
        </div>
      </footer>
      <div className="studio-bottom-blur" aria-hidden="true" />
    </div>
  );
}
