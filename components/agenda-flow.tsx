'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { googleCalendarLink } from '@/lib/agenda/calendar-link';
import { investmentChannels, investmentStages } from '@/lib/cotizacion/policy';
import { services } from '@/lib/services';
import QuotationRequest from '@/components/quotation-request';

/**
 * Agenda de reuniones por Google Meet.
 *
 * Tres bloques numerados: horario, datos y confirmación. El horario que se
 * envía al servidor es el que el servidor ofreció; si entremedio alguien tomó
 * la franja, se dice tal cual y se recarga la disponibilidad en vez de mostrar
 * una pantalla de éxito que no ocurrió.
 */

type AvailabilitySlot = { start: number; time: string; label: string };
type AvailabilityDay = { dayKey: string; label: string; slots: AvailabilitySlot[] };

type Availability =
  | { status: 'cargando' }
  | {
      status: 'listo';
      timezone: string;
      label: string;
      durationMinutes: number;
      days: AvailabilityDay[];
      mode: 'produccion' | 'verificacion';
      integrations: { calendar: boolean; mail: boolean };
    }
  | { status: 'sin-agenda'; message: string }
  | { status: 'error'; message: string };

type Confirmation = {
  bookingId: string;
  whenLabel: string;
  start: number;
  end: number;
  meetUrl: string;
  emailDelivered: boolean;
  emailError: string;
  mode: 'produccion' | 'verificacion';
};

const serviceOptions = Object.entries(services).map(([slug, service]) => ({ slug, name: service.name }));

export default function AgendaFlow() {
  const [availability, setAvailability] = useState<Availability>({ status: 'cargando' });
  const [activeDay, setActiveDay] = useState<string>('');
  const [startAt, setStartAt] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    serviceSlug: '',
    message: '',
    investmentStage: '' as '' | 'activo' | 'ocasional' | 'ninguna',
    monthlyInvestmentClp: '',
    channels: [] as string[],
    consent: false,
    website: '',
  });
  const [sending, setSending] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [failure, setFailure] = useState<string>('');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  /**
   * Carga la disponibilidad.
   *
   * No marca «cargando» por su cuenta: quien la llama desde un manejador de
   * eventos decide si quiere mostrar ese estado. Así el efecto de montaje no
   * provoca renders en cascada, porque todo `setState` ocurre en una
   * continuación asíncrona y no en el cuerpo del efecto.
   */
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/agenda/disponibilidad?dias=15', {
        signal,
        headers: { accept: 'application/json' },
      });
      const payload = (await response.json()) as Record<string, unknown>;
      if (response.status === 503) {
        setAvailability({
          status: 'sin-agenda',
          message: String(payload.message ?? 'La agenda todavía no está conectada.'),
        });
        return;
      }
      if (!response.ok) {
        setAvailability({
          status: 'error',
          message: String(payload.message ?? 'No pudimos leer la agenda.'),
        });
        return;
      }
      const days = (payload.days as AvailabilityDay[]) ?? [];
      setAvailability({
        status: 'listo',
        timezone: String(payload.timezone ?? 'America/Santiago'),
        label: String(payload.label ?? ''),
        durationMinutes: Number(payload.durationMinutes ?? 30),
        days,
        mode: (payload.mode as 'produccion' | 'verificacion') ?? 'produccion',
        integrations: (payload.integrations as { calendar: boolean; mail: boolean }) ?? {
          calendar: true,
          mail: true,
        },
      });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        setAvailability({ status: 'error', message: 'No pudimos contactar al servidor.' });
      }
    }
  }, []);

  /** Reintento a mano: aquí sí tiene sentido volver al estado de carga. */
  const reload = useCallback(() => {
    setAvailability({ status: 'cargando' });
    void load();
  }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      // Los parámetros se leen aquí, dentro de la tarea asíncrona, para que el
      // efecto solo arranque trabajo y no actualice estado de forma síncrona.
      const params = new URLSearchParams(location.search);
      const requested = Number(params.get('t'));
      if (Number.isFinite(requested) && requested > 0) setStartAt(requested);
      const goal = params.get('objetivo');
      if (goal) {
        const match = Object.entries(services).find(([, service]) => service.goal === goal);
        if (match) setForm(current => ({ ...current, serviceSlug: match[0] }));
      }
      await load(controller.signal);
    })();

    return () => controller.abort();
  }, [load]);

  const days = availability.status === 'listo' ? availability.days : [];
  const timezone = availability.status === 'listo' ? availability.timezone : 'America/Santiago';

  /**
   * El día abierto se deriva en vez de sincronizarse con un efecto: si el
   * enlace trae una hora de otro día, ese día es el que se muestra.
   */
  const currentDay =
    days.find(day => day.dayKey === activeDay) ??
    (startAt ? days.find(day => day.slots.some(slot => slot.start === startAt)) : undefined) ??
    days[0];

  const chosen = useMemo(() => {
    if (!startAt || availability.status !== 'listo') return null;
    for (const day of availability.days) {
      const slot = day.slots.find(candidate => candidate.start === startAt);
      if (slot) return slot;
    }
    return null;
  }, [startAt, availability]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm(current => ({ ...current, [key]: value }));
    setFieldError(current => (current?.field === key ? null : current));
  }

  function toggleChannel(value: string) {
    setForm(current => ({
      ...current,
      channels: current.channels.includes(value)
        ? current.channels.filter(item => item !== value)
        : [...current.channels, value],
    }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;

    if (!startAt) {
      setFailure('Elige un horario antes de confirmar.');
      panel.current?.querySelector<HTMLElement>('#elegir-horario')?.focus();
      return;
    }
    setSending(true);
    setFailure('');
    setFieldError(null);

    try {
      const response = await fetch('/api/agenda', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          phone: form.phone,
          company: form.company,
          serviceSlug: form.serviceSlug,
          message: form.message,
          investmentStage: form.investmentStage,
          monthlyInvestmentClp: Number(form.monthlyInvestmentClp.replace(/\D/g, '') || 0),
          investmentChannels: form.channels,
          startAt,
          timezone,
          consent: form.consent,
          source: 'agenda',
          website: form.website,
        }),
      });
      const payload = (await response.json()) as Record<string, unknown>;

      if (response.ok && payload.ok) {
        setConfirmation({
          bookingId: String(payload.bookingId),
          whenLabel: String(payload.whenLabel),
          start: Number(payload.start),
          end: Number(payload.end),
          meetUrl: String(payload.meetUrl ?? ''),
          emailDelivered: Boolean(payload.emailDelivered),
          emailError: String(payload.emailError ?? ''),
          mode: (payload.mode as 'produccion' | 'verificacion') ?? 'produccion',
        });
        window.requestAnimationFrame(() => {
          panel.current?.querySelector<HTMLElement>('#reunion-confirmada')?.focus();
        });
        return;
      }

      if (payload.field) {
        setFieldError({ field: String(payload.field), message: String(payload.message ?? '') });
        const target = panel.current?.querySelector<HTMLElement>(`[data-field="${payload.field}"]`);
        target?.focus();
        return;
      }

      setFailure(String(payload.message ?? 'No pudimos agendar la reunión.'));
      if (payload.code === 'franja_ocupada' || payload.code === 'franja_no_ofrecida') {
        setStartAt(null);
        void load();
      }
    } catch {
      setFailure('No pudimos contactar al servidor. Revisa tu conexión e inténtalo otra vez.');
    } finally {
      setSending(false);
    }
  }

  if (confirmation) {
    const calendarLink = googleCalendarLink({
      title: 'Ideartek · reunión',
      details: `Reunión con Ideartek. Enlace de Google Meet: ${confirmation.meetUrl}`,
      location: confirmation.meetUrl,
      start: confirmation.start,
      end: confirmation.end,
    });

    return (
      <div className="agenda-panel" ref={panel}>
        <section className="agenda-confirmed" id="reunion-confirmada" tabIndex={-1} aria-labelledby="confirmada-titulo">
          <span className="studio-kicker agenda-step-tag">REUNIÓN CONFIRMADA</span>
          <h2 id="confirmada-titulo">
            Nos vemos el <em>{confirmation.whenLabel}</em>.
          </h2>
          <p>
            Te enviamos la invitación con el enlace de Google Meet. La referencia de tu reunión es{' '}
            <strong>{confirmation.bookingId}</strong>.
          </p>

          {confirmation.mode === 'verificacion' && (
            <p className="agenda-notice agenda-notice--warn" role="status">
              Entorno de verificación: la reunión quedó registrada en la base de datos, pero no se creó en Google
              Calendar ni salió ningún correo real.
            </p>
          )}

          {!confirmation.emailDelivered && (
            <p className="agenda-notice agenda-notice--warn" role="alert">
              La reunión quedó agendada, pero el correo de confirmación no salió
              {confirmation.emailError ? `: ${confirmation.emailError}` : '.'} Guarda el enlace de abajo.
            </p>
          )}

          <div className="agenda-confirmed-actions">
            {confirmation.meetUrl ? (
              <a className="pill-cta" data-glass href={confirmation.meetUrl}>
                Entrar a la reunión
                <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <p className="agenda-notice agenda-notice--warn">
                Google creó el evento sin enlace de Meet. Te lo enviamos por correo apenas lo tengamos.
              </p>
            )}
            <a className="agenda-outline" href={calendarLink}>
              Agregar a mi calendario
            </a>
          </div>

          <div className="agenda-confirmed-next">
            <p>
              ¿Ya estás invirtiendo en tu presencia digital? Puedes pedir tu cotización por escrito ahora mismo.
            </p>
            <a className="agenda-link" href="#cotizacion">
              Ir a la cotización <span aria-hidden="true">↓</span>
            </a>
          </div>
        </section>

        <QuotationRequest
          defaults={{ name: form.name, email: form.email, phone: form.phone, company: form.company, serviceSlug: form.serviceSlug }}
          bookingId={confirmation.bookingId}
        />
      </div>
    );
  }

  return (
    <div className="agenda-panel" ref={panel}>
      {availability.status === 'sin-agenda' && (
        <p className="agenda-notice agenda-notice--warn" role="status">
          {availability.message} Mientras tanto puedes <Link href="/diagnostico">hacer el diagnóstico</Link>{' '}
          y te escribimos nosotros.
        </p>
      )}

      {availability.status === 'error' && (
        <p className="agenda-notice agenda-notice--warn" role="alert">
          {availability.message}{' '}
          <button type="button" className="agenda-link" onClick={reload}>
            Reintentar
          </button>
        </p>
      )}

      <form onSubmit={submit} noValidate>
        <fieldset className="agenda-step" id="elegir-horario" tabIndex={-1}>
          <legend className="agenda-step-legend">
            <span className="agenda-step-number">01</span>
            <span>
              Elige un horario
              <span className="agenda-step-hint">
                {availability.status === 'listo'
                  ? `${availability.label} · hora de ${availability.timezone}`
                  : 'Cargando la agenda…'}
              </span>
            </span>
          </legend>

          {availability.status === 'cargando' && <p className="agenda-loading" role="status">Buscando horarios libres…</p>}

          {availability.status === 'listo' && days.length === 0 && (
            <p className="agenda-notice">
              No quedan horarios libres en las próximas semanas. Escríbenos y buscamos uno contigo.
            </p>
          )}

          {availability.status === 'listo' && days.length > 0 && (
            <>
              <div className="agenda-days" role="group" aria-label="Días con horarios disponibles">
                {days.map(day => (
                  <button
                    key={day.dayKey}
                    type="button"
                    className="agenda-day"
                    aria-pressed={currentDay?.dayKey === day.dayKey}
                    onClick={() => setActiveDay(day.dayKey)}
                  >
                    {day.label}
                    <span>{day.slots.length} {day.slots.length === 1 ? 'hora' : 'horas'}</span>
                  </button>
                ))}
              </div>

              <div className="agenda-times" role="group" aria-label={`Horarios del ${currentDay?.label ?? ''}`}>
                {currentDay?.slots.map(slot => (
                  <button
                    key={slot.start}
                    type="button"
                    className="agenda-time"
                    aria-pressed={startAt === slot.start}
                    onClick={() => {
                      setStartAt(slot.start);
                      setFailure('');
                    }}
                  >
                    {slot.time}
                  </button>
                ))}
              </div>

              <p className="agenda-selection" role="status">
                {chosen
                  ? `Elegiste el ${chosen.label}.`
                  : 'Todavía no eliges un horario.'}
              </p>
            </>
          )}
        </fieldset>

        <fieldset className="agenda-step">
          <legend className="agenda-step-legend">
            <span className="agenda-step-number">02</span>
            <span>
              Cuéntanos de ti
              <span className="agenda-step-hint">Solo lo necesario para llegar preparados.</span>
            </span>
          </legend>

          <div className="agenda-fields">
            <label className="agenda-field">
              <span>Nombre y apellido *</span>
              <input
                data-field="name"
                value={form.name}
                onChange={event => update('name', event.target.value)}
                autoComplete="name"
                required
                aria-invalid={fieldError?.field === 'name'}
              />
            </label>
            <label className="agenda-field">
              <span>Correo *</span>
              <input
                data-field="email"
                type="email"
                value={form.email}
                onChange={event => update('email', event.target.value)}
                autoComplete="email"
                required
                aria-invalid={fieldError?.field === 'email'}
              />
            </label>
            <label className="agenda-field">
              <span>Empresa o proyecto</span>
              <input
                data-field="company"
                value={form.company}
                onChange={event => update('company', event.target.value)}
                autoComplete="organization"
              />
            </label>
            <label className="agenda-field">
              <span>Teléfono o WhatsApp</span>
              <input
                data-field="phone"
                value={form.phone}
                onChange={event => update('phone', event.target.value)}
                autoComplete="tel"
                inputMode="tel"
              />
            </label>
            <label className="agenda-field agenda-field--wide">
              <span>¿Qué te gustaría mover?</span>
              <select
                data-field="serviceSlug"
                value={form.serviceSlug}
                onChange={event => update('serviceSlug', event.target.value)}
              >
                <option value="">Aún no lo tengo claro</option>
                {serviceOptions.map(option => (
                  <option key={option.slug} value={option.slug}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="agenda-field agenda-field--wide">
              <span>Contexto para la reunión</span>
              <textarea
                data-field="message"
                rows={3}
                value={form.message}
                onChange={event => update('message', event.target.value)}
                placeholder="Dónde está tu negocio hoy, qué te está frenando y qué te gustaría conseguir."
              />
            </label>
            <label className="agenda-field agenda-field--wide">
              <span>¿Cuánto inviertes al mes en tu presencia digital?</span>
              <input
                data-field="monthlyInvestmentClp"
                value={form.monthlyInvestmentClp}
                onChange={event => update('monthlyInvestmentClp', event.target.value)}
                inputMode="numeric"
                placeholder="En pesos chilenos, por ejemplo 300000"
              />
              <span className="agenda-field-hint">
                Si todavía no inviertes, déjalo en blanco. No cambia el que te recibamos.
              </span>
            </label>
          </div>

          <div className="agenda-radios" role="group" aria-label="Situación de inversión">
            {investmentStages.map(stage => (
              <label key={stage.value} className={'agenda-radio' + (form.investmentStage === stage.value ? ' is-selected' : '')}>
                <input
                  type="radio"
                  name="investmentStage"
                  value={stage.value}
                  checked={form.investmentStage === stage.value}
                  onChange={() => update('investmentStage', stage.value)}
                />
                <span>
                  <strong>{stage.label}</strong>
                  <em>{stage.hint}</em>
                </span>
              </label>
            ))}
          </div>

          <div className="agenda-channels" role="group" aria-label="En qué inviertes hoy">
            {investmentChannels.map(channel => (
              <label key={channel.value} className="agenda-channel">
                <input
                  type="checkbox"
                  checked={form.channels.includes(channel.value)}
                  onChange={() => toggleChannel(channel.value)}
                />
                <span>{channel.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="agenda-step">
          <legend className="agenda-step-legend">
            <span className="agenda-step-number">03</span>
            <span>
              Confirma
              <span className="agenda-step-hint">Te llega la invitación con el enlace de Meet.</span>
            </span>
          </legend>

          <div className="agenda-summary">
            <div>
              <span className="studio-kicker">REUNIÓN</span>
              <strong>{chosen ? chosen.label : 'Sin horario elegido'}</strong>
            </div>
            <div>
              <span className="studio-kicker">DURACIÓN</span>
              <strong>
                {availability.status === 'listo' ? `${availability.durationMinutes} minutos` : '30 minutos'} · Google
                Meet
              </strong>
            </div>
            <div>
              <span className="studio-kicker">CONTACTO</span>
              <strong>{form.email || 'Sin correo todavía'}</strong>
            </div>
          </div>

          <label className="agenda-consent">
            <input
              data-field="consent"
              type="checkbox"
              checked={form.consent}
              onChange={event => update('consent', event.target.checked)}
              aria-invalid={fieldError?.field === 'consent'}
            />
            <span>
              Autorizo a Ideartek a usar estos datos para agendar la reunión y escribirme sobre ella. Sin cesión a
              terceros.
            </span>
          </label>

          {/* Campo trampa: invisible para las personas, tentador para los robots. */}
          <label className="agenda-honeypot" aria-hidden="true">
            No completes este campo
            <input
              tabIndex={-1}
              autoComplete="off"
              value={form.website}
              onChange={event => update('website', event.target.value)}
            />
          </label>

          {fieldError && (
            <p className="agenda-error" role="alert">
              {fieldError.message}
            </p>
          )}
          {failure && (
            <p className="agenda-error" role="alert">
              {failure}
            </p>
          )}

          <div className="agenda-submit">
            <button className="pill-cta" data-glass type="submit" disabled={sending}>
              {sending ? 'Agendando…' : 'Confirmar la reunión'}
              <span aria-hidden="true">✳</span>
            </button>
            <span className="agenda-submit-note">
              Solo se agenda cuando el servidor confirma la reunión en el calendario.
            </span>
          </div>
        </fieldset>
      </form>

      <QuotationRequest
        defaults={{ name: form.name, email: form.email, phone: form.phone, company: form.company, serviceSlug: form.serviceSlug }}
        bookingId=""
      />
    </div>
  );
}
