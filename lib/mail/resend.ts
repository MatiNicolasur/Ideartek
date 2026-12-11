import { serverEnv } from "../env";

/**
 * Envío por Resend.
 *
 * Nunca lanza: devuelve un resultado. Un correo que no salió es información que
 * la interfaz tiene que poder mostrar, no una excepción que deje al visitante
 * creyendo que su reunión quedó confirmada por escrito.
 */

export type Attachment = { filename: string; content: string };

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: Attachment[];
};

export type MailResult =
  | { ok: true; id: string }
  | { ok: false; code: "no_configurado" | "rechazado" | "red" | "respuesta_invalida"; message: string };

const ENDPOINT = "https://api.resend.com/emails";

export function mailIsConfigured(): boolean {
  return serverEnv.mockIntegrations || Boolean(serverEnv.resendApiKey && serverEnv.mailFrom);
}

export async function sendMail(message: MailMessage): Promise<MailResult> {
  if (serverEnv.mockIntegrations) {
    return { ok: true, id: `verificacion-${Date.now().toString(36)}` };
  }
  if (!serverEnv.resendApiKey || !serverEnv.mailFrom) {
    return {
      ok: false,
      code: "no_configurado",
      message: "Falta configurar el correo saliente (RESEND_API_KEY y MAIL_FROM).",
    };
  }

  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${serverEnv.resendApiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: serverEnv.mailFrom,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        ...(message.attachments?.length ? { attachments: message.attachments } : {}),
      }),
    });
  } catch (error) {
    return { ok: false, code: "red", message: `No se pudo contactar al servicio de correo: ${(error as Error).message}` };
  }

  const body = await response.text();
  if (!response.ok) {
    let detail = body.slice(0, 300);
    try {
      const parsed = JSON.parse(body) as { message?: string };
      if (parsed.message) detail = parsed.message;
    } catch {
      /* la respuesta no era JSON: se conserva el texto recortado */
    }
    return {
      ok: false,
      code: response.status === 401 || response.status === 403 ? "no_configurado" : "rechazado",
      message: `El servicio de correo respondió ${response.status}: ${detail}`,
    };
  }

  try {
    const parsed = JSON.parse(body) as { id?: string };
    return { ok: true, id: parsed.id ?? "sin-identificador" };
  } catch {
    return { ok: true, id: "sin-identificador" };
  }
}
