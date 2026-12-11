'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { HandMark } from '@/components/brand';

/**
 * El cierre real de la landing.
 *
 * Antes de esto, la página terminaba en una frase y un botón hacia el
 * diagnóstico. Ahora ofrece las tres puertas en su orden real: agendar la
 * reunión por Google Meet —la vía principal—, hacer el diagnóstico para llegar
 * con contexto, y pedir una cotización, que solo se emite cuando ya hay una
 * inversión en curso.
 *
 * Los horarios que se muestran son los que el servidor acaba de confirmar como
 * libres. Si la agenda todavía no está conectada, el bloque no inventa nada:
 * enseña el camino de la reunión sin horarios y sigue siendo útil.
 *
 * A diferencia del resto de las escenas, este bloque no se ancla al viewport ni
 * se revela al pasar de largo. Sus tres accesos son la acción principal de la
 * página: tienen que verse —y poder tocarse— desde que aparecen, y el andamiaje
 * de las escenas los dejaba invisibles y con `inert` hasta media pantalla más
 * abajo.
 */

type AvailabilitySlot = { start: number; time: string; label: string };
type AvailabilityDay = { dayKey: string; label: string; slots: AvailabilitySlot[] };

type LoadState =
  | { status: 'cargando' }
  | { status: 'listo'; days: AvailabilityDay[] }
  | { status: 'sin-agenda' }
  | { status: 'error' };

const QUICK_SLOTS = 4;

export default function ContactSection() {
  const [state, setState] = useState<LoadState>({ status: 'cargando' });

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch('/api/agenda/disponibilidad?dias=6', {
          signal: controller.signal,
          headers: { accept: 'application/json' },
        });
        if (response.status === 503) {
          setState({ status: 'sin-agenda' });
          return;
        }
        if (!response.ok) {
          setState({ status: 'error' });
          return;
        }
        const payload = (await response.json()) as { days?: AvailabilityDay[] };
        setState({ status: 'listo', days: payload.days ?? [] });
      } catch (error) {
        if ((error as Error).name !== 'AbortError') setState({ status: 'error' });
      }
    })();
    return () => controller.abort();
  }, []);

  const quick = state.status === 'listo' ? state.days.flatMap(day => day.slots).slice(0, QUICK_SLOTS) : [];

  return (
    <section className="studio-contact-block" id="contacto" aria-labelledby="contacto-titulo">
      <div className="contact-note">
        <span className="studio-kicker">HABLEMOS DE TU PROYECTO</span>
        <span className="studio-kicker">SIN COSTO · SIN REGISTRO · CHILE Y EL MUNDO</span>
      </div>

      <div className="contact-layout">
        <div className="contact-lede">
          <h2 id="contacto-titulo">
            Una conversación
            <br />
            <em>de treinta minutos.</em>
          </h2>
          <p>
            Nos cuentas dónde está tu negocio hoy y qué te gustaría mover. Te decimos qué necesita tu web, en qué
            orden conviene hacerlo y qué tendría sentido invertir primero. Si no somos la opción, también te lo
            decimos.
          </p>
          <Link className="pill-cta contact-lede-cta" data-glass href="/agenda" data-onda>
            Agendar una reunión
            <span aria-hidden="true">
              <HandMark light />
            </span>
          </Link>
        </div>

        <ol className="contact-options">
          <li className="contact-option contact-option--primary">
            <div className="contact-option-head">
              <span className="contact-option-number">01</span>
              <span className="studio-kicker contact-option-tag">LA VÍA PRINCIPAL</span>
            </div>
            <h3>Reunión por Google Meet</h3>
            <p>
              Treinta minutos por videollamada. Salimos con un alcance claro, un orden de pasos y una idea concreta
              de la inversión.
            </p>

            {state.status === 'cargando' && (
              <p className="contact-slots-state" role="status">
                Buscando horarios libres…
              </p>
            )}

            {state.status === 'listo' && quick.length > 0 && (
              <>
                <span className="contact-slots-label">Próximos horarios libres</span>
                <div className="contact-slots" role="group" aria-label="Próximos horarios disponibles">
                  {quick.map(slot => (
                    <Link
                      key={slot.start}
                      href={`/agenda?t=${slot.start}`}
                      className="contact-slot"
                      data-onda
                      aria-label={`Agendar para el ${slot.label}`}
                    >
                      <span className="contact-slot-time">{slot.time}</span>
                      <span className="contact-slot-day">{slot.label.replace(/^\w+\s/, '').split(',')[0]}</span>
                    </Link>
                  ))}
                </div>
                <Link className="contact-more" href="/agenda" data-onda>
                  Ver toda la agenda <span aria-hidden="true">↗</span>
                </Link>
              </>
            )}

            {state.status === 'listo' && quick.length === 0 && (
              <p className="contact-slots-state">
                No quedan horarios en las próximas semanas. <Link href="/agenda">Escríbenos</Link> y
                buscamos uno.
              </p>
            )}

            {state.status === 'sin-agenda' && (
              <p className="contact-slots-state">
                La agenda en línea se está activando. Mientras tanto,{' '}
                <Link href="/diagnostico">haz el diagnóstico</Link> para llegar a la reunión con tu punto de partida claro.
              </p>
            )}

            {state.status === 'error' && (
              <p className="contact-slots-state">
                No pudimos leer la agenda en este momento. <Link href="/agenda">Inténtalo aquí</Link> o
                escríbenos.
              </p>
            )}
          </li>

          <li className="contact-option">
            <div className="contact-option-head">
              <span className="contact-option-number">02</span>
              <span className="studio-kicker contact-option-tag">SI QUIERES LLEGAR CON CONTEXTO</span>
            </div>
            <h3>Diagnóstico inicial</h3>
            <p>Cuatro preguntas y una orientación honesta sobre por dónde partir. Toma dos minutos y no pide datos.</p>
            <Link className="contact-option-link" href="/diagnostico" data-onda>
              Empezar mi diagnóstico <span aria-hidden="true">↗</span>
            </Link>
          </li>

          <li className="contact-option">
            <div className="contact-option-head">
              <span className="contact-option-number">03</span>
              <span className="studio-kicker contact-option-tag">CON UNA INVERSIÓN EN CURSO</span>
            </div>
            <h3>Cotización por escrito</h3>
            <p>
              Si ya estás invirtiendo en tu presencia digital, te enviamos una cotización con alcance, plazos y montos
              el mismo día. Si todavía no, partimos por la reunión.
            </p>
            <Link className="contact-option-link" href="/agenda#cotizacion" data-onda>
              Solicitar una cotización <span aria-hidden="true">↗</span>
            </Link>
          </li>
        </ol>
      </div>
    </section>
  );
}
