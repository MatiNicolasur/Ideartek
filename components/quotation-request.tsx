'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MINIMUM_MONTHLY_INVESTMENT_CLP,
  investmentChannels,
  investmentStages,
  qualificationGap,
} from '@/lib/cotizacion/policy';
import { rates } from '@/lib/cotizacion/rates';
import { services } from '@/lib/services';

/**
 * Solicitud de cotización.
 *
 * La condición del estudio se explica antes de pedir nada: se emite una
 * cotización con montos cuando ya hay una inversión en curso. Cuando no se
 * cumple, la respuesta del servidor se muestra tal cual y se ofrece la reunión,
 * que es lo que corresponde en ese caso.
 */

const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const serviceOptions = Object.entries(services).map(([slug, service]) => ({ slug, name: service.name }));

type Result =
  | { kind: 'enviada'; folio: string; totalClp: number; serviceName: string; emailed: boolean; emailError: string; mode: string }
  | { kind: 'no-califica'; code: string; reason: string; nextStep: string }
  | { kind: 'error'; message: string };

export default function QuotationRequest({
  defaults,
  bookingId,
}: {
  defaults: { name: string; email: string; phone: string; company: string; serviceSlug: string };
  bookingId: string;
}) {
  const [serviceSlug, setServiceSlug] = useState(defaults.serviceSlug);
  const [notes, setNotes] = useState('');
  const [stage, setStage] = useState<'' | 'activo' | 'ocasional' | 'ninguna'>('');
  const [monthly, setMonthly] = useState('');
  const [channels, setChannels] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const amount = Number(monthly.replace(/\D/g, '') || 0);

  const missing = useMemo(
    () =>
      qualificationGap({
        serviceSlug,
        notes,
        consent,
        investmentStage: stage,
      }),
    [serviceSlug, notes, consent, stage],
  );

  const belowThreshold = stage === 'activo' && amount > 0 && amount < MINIMUM_MONTHLY_INVESTMENT_CLP;
  const estimate = serviceSlug && serviceSlug in rates ? rates[serviceSlug as keyof typeof rates] : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setResult(null);

    try {
      const response = await fetch('/api/cotizacion', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: defaults.name,
          email: defaults.email,
          phone: defaults.phone,
          company: defaults.company,
          serviceSlug,
          notes,
          investmentStage: stage,
          monthlyInvestmentClp: amount,
          investmentChannels: channels,
          consent,
          bookingId,
        }),
      });
      const payload = (await response.json()) as Record<string, unknown>;

      if (!response.ok) {
        setResult({ kind: 'error', message: String(payload.message ?? 'No pudimos procesar la solicitud.') });
        return;
      }
      if (payload.qualified) {
        setResult({
          kind: 'enviada',
          folio: String(payload.folio),
          totalClp: Number(payload.totalClp),
          serviceName: String(payload.serviceName),
          emailed: Boolean(payload.emailed),
          emailError: String(payload.emailError ?? ''),
          mode: String(payload.mode ?? 'produccion'),
        });
        return;
      }
      setResult({
        kind: 'no-califica',
        code: String(payload.code),
        reason: String(payload.reason),
        nextStep: String(payload.nextStep),
      });
    } catch {
      setResult({ kind: 'error', message: 'No pudimos contactar al servidor. Inténtalo otra vez.' });
    } finally {
      setSending(false);
    }
  }

  if (result?.kind === 'enviada') {
    return (
      <section className="quotation" id="cotizacion" aria-labelledby="cotizacion-titulo">
        <span className="studio-kicker agenda-step-tag">COTIZACIÓN ENVIADA</span>
        <h2 id="cotizacion-titulo">
          Tu cotización <em>{result.folio}</em> va en camino.
        </h2>
        <p>
          {result.serviceName} · <strong>{clp.format(result.totalClp)}</strong> con IVA incluido. Llega a{' '}
          {defaults.email} con el detalle del alcance, los plazos y las condiciones, y el mismo documento adjunto en
          PDF.
        </p>
        {!result.emailed && (
          <p className="agenda-notice agenda-notice--warn" role="alert">
            El documento quedó emitido con el folio {result.folio}, pero el correo no salió
            {result.emailError ? `: ${result.emailError}` : '.'} Escríbenos y te lo hacemos llegar.
          </p>
        )}
        {result.mode === 'verificacion' && (
          <p className="agenda-notice agenda-notice--warn" role="status">
            Entorno de verificación: la cotización se generó y se guardó, pero no salió ningún correo real.
          </p>
        )}
        <p className="quotation-foot">
          ¿Algo no cuadra? <Link href="/agenda">Agenda una reunión</Link> y lo revisamos juntos.
        </p>
      </section>
    );
  }

  return (
    <section className="quotation" id="cotizacion" aria-labelledby="cotizacion-titulo">
      <span className="studio-kicker agenda-step-tag">03 · COTIZACIÓN</span>
      <h2 id="cotizacion-titulo">
        Si ya estás invirtiendo,
        <br />
        <em>te la enviamos hoy.</em>
      </h2>
      <p className="quotation-intro">
        Emitimos una cotización con alcance, plazos y montos cuando ya existe una inversión en curso en tu presencia
        digital. Es la forma de que los números tengan sentido y no sean una cifra al azar.
      </p>

      <ul className="quotation-conditions">
        <li data-ok={serviceSlug ? 'true' : 'false'}>
          <span aria-hidden="true">✳</span> Eliges el servicio que quieres cotizar
        </li>
        <li data-ok={notes.trim().length >= 40 ? 'true' : 'false'}>
          <span aria-hidden="true">✳</span> Nos cuentas el contexto con unas líneas
        </li>
        <li data-ok={stage === 'activo' ? 'true' : 'false'}>
          <span aria-hidden="true">✳</span> Declaras una inversión mensual activa
        </li>
        <li data-ok={amount >= MINIMUM_MONTHLY_INVESTMENT_CLP ? 'true' : 'false'}>
          <span aria-hidden="true">✳</span> Esa inversión llega a {clp.format(MINIMUM_MONTHLY_INVESTMENT_CLP)} al mes
        </li>
      </ul>

      {result?.kind === 'no-califica' && (
        <div className="quotation-blocked" role="status">
          <strong>Todavía no corresponde emitir montos.</strong>
          <p>{result.reason}</p>
          <p>{result.nextStep}</p>
          <Link className="pill-cta" data-glass href="/agenda#elegir-horario">
            Agendar una reunión
            <span aria-hidden="true">✳</span>
          </Link>
        </div>
      )}

      <form className="quotation-form" onSubmit={submit} noValidate>
        <div className="agenda-fields">
          <label className="agenda-field agenda-field--wide">
            <span>¿Qué quieres cotizar? *</span>
            <select value={serviceSlug} onChange={event => setServiceSlug(event.target.value)} required>
              <option value="">Elige un servicio</option>
              {serviceOptions.map(option => (
                <option key={option.slug} value={option.slug}>
                  {option.name}
                  {rates[option.slug as keyof typeof rates]
                    ? ` — desde ${clp.format(rates[option.slug as keyof typeof rates].baseNetClp)}${rates[option.slug as keyof typeof rates].monthly ? ' al mes' : ''} + IVA`
                    : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="agenda-field agenda-field--wide">
            <span>Contexto del proyecto *</span>
            <textarea
              rows={5}
              value={notes}
              onChange={event => setNotes(event.target.value)}
              placeholder="Qué tienes hoy, qué necesitas resolver, para cuándo y cualquier condición que importe."
              required
              aria-describedby="quotation-notes-hint"
            />
            <span className="agenda-field-hint" id="quotation-notes-hint">
              {notes.trim().length < 40
                ? `Faltan ${40 - notes.trim().length} caracteres para que el alcance tenga sentido.`
                : 'Con esto podemos escribir un alcance concreto.'}
            </span>
          </label>

          <label className="agenda-field">
            <span>¿Cuánto inviertes al mes hoy? *</span>
            <input
              value={monthly}
              onChange={event => setMonthly(event.target.value)}
              inputMode="numeric"
              placeholder="300000"
              required
            />
            {belowThreshold && (
              <span className="agenda-field-hint agenda-field-hint--warn">
                Por debajo de {clp.format(MINIMUM_MONTHLY_INVESTMENT_CLP)} no emitimos cotización automática: te
                ofrecemos la reunión.
              </span>
            )}
          </label>
        </div>

        <div className="agenda-radios" role="group" aria-label="Situación de inversión">
          {investmentStages.map(option => (
            <label key={option.value} className={'agenda-radio' + (stage === option.value ? ' is-selected' : '')}>
              <input
                type="radio"
                name="quotationStage"
                value={option.value}
                checked={stage === option.value}
                onChange={() => setStage(option.value)}
              />
              <span>
                <strong>{option.label}</strong>
                <em>{option.hint}</em>
              </span>
            </label>
          ))}
        </div>

        <div className="agenda-channels" role="group" aria-label="En qué inviertes hoy">
          {investmentChannels.map(channel => (
            <label key={channel.value} className="agenda-channel">
              <input
                type="checkbox"
                checked={channels.includes(channel.value)}
                onChange={() =>
                  setChannels(current =>
                    current.includes(channel.value)
                      ? current.filter(item => item !== channel.value)
                      : [...current, channel.value],
                  )
                }
              />
              <span>{channel.label}</span>
            </label>
          ))}
        </div>

        <label className="agenda-consent">
          <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
          <span>Autorizo a Ideartek a usar estos datos para preparar y enviarme la cotización por correo.</span>
        </label>

        {estimate && (
          <p className="quotation-estimate">
            Referencia para {services[estimate.slug].name}: <strong>{clp.format(estimate.baseNetClp)}</strong> neto
            {estimate.monthly ? ' al mes' : ''}, más IVA. El documento final detalla cada etapa.
          </p>
        )}

        {result?.kind === 'error' && (
          <p className="agenda-error" role="alert">
            {result.message}
          </p>
        )}

        <div className="agenda-submit">
          <button className="pill-cta" data-glass type="submit" disabled={sending}>
            {sending ? 'Emitiendo…' : 'Enviar mi cotización'}
            <span aria-hidden="true">✳</span>
          </button>
          <span className="agenda-submit-note">
            {missing.length && result?.kind !== 'no-califica'
              ? `Falta: ${missing.join(', ')}.`
              : 'Se envía al correo apenas el servidor la emite.'}
          </span>
        </div>
      </form>
    </section>
  );
}
