import type { ServiceSlug } from "../services";

/**
 * ⚠️ TARIFARIO DE REFERENCIA — REVISAR ANTES DE PUBLICAR
 *
 * Los alcances de abajo salen de `lib/services.ts`, que ya estaba escrito. Los
 * montos NO: son valores de referencia propuestos para que el circuito completo
 * funcione de punta a punta, y los pusimos nosotros, no el estudio.
 *
 * Mientras `ratesReviewed` siga en `false`, cada cotización que se envía llega
 * con una advertencia a la copia interna de Ideartek (nunca al cliente) para
 * que nadie olvide que el tarifario todavía no está aprobado. Al revisar los
 * montos, cambia este valor a `true` y la advertencia desaparece.
 */
export const ratesReviewed = false;

export const ratesVersion = "2026-09 · propuesta";

/** Impuesto al valor agregado en Chile. */
export const TAX_RATE = 0.19;

export type RateStage = {
  title: string;
  /** Qué se entrega en esta etapa. */
  detail: string;
  /** Proporción del total base. La suma del servicio debe dar 1. */
  share: number;
};

export type ServiceRate = {
  slug: ServiceSlug;
  /** Total neto del alcance base descrito en `lib/services.ts`, en CLP. */
  baseNetClp: number;
  /** Cuántas semanas toma, como rango honesto. */
  weeks: [number, number];
  /** Honorario mensual en vez de pago por proyecto. */
  monthly?: boolean;
  stages: RateStage[];
  /** Alcance concreto que el documento declara. */
  includes: string[];
  /** Lo que queda fuera y conviene decir antes de firmar. */
  excludes: string[];
  /** Sumables que el cliente puede pedir después. */
  addons: { title: string; detail: string; netClp: number; monthly?: boolean }[];
};

export const rates: Record<ServiceSlug, ServiceRate> = {
  "desarrollo-web": {
    slug: "desarrollo-web",
    baseNetClp: 890_000,
    weeks: [3, 5],
    stages: [
      {
        title: "Definición y estructura",
        detail: "Objetivos, contenido y recorrido, con el mapa de secciones aprobado.",
        share: 0.35,
      },
      {
        title: "Diseño y desarrollo",
        detail: "Diseño con personalidad de marca y desarrollo adaptable a escritorio y móvil.",
        share: 0.45,
      },
      {
        title: "Publicación y medición",
        detail: "Puesta en marcha, revisión de rendimiento, accesibilidad y acciones clave medidas.",
        share: 0.2,
      },
    ],
    includes: [
      "Hasta 6 secciones con estructura, diseño y desarrollo",
      "Adaptación a escritorio, tablet y móvil",
      "Formulario de contacto con aviso por correo",
      "Buenas bases de rendimiento, accesibilidad y posicionamiento",
      "Una ronda de ajustes por etapa",
    ],
    excludes: [
      "Redacción completa de textos (se puede sumar)",
      "Sesión de fotografía o producción de video",
      "Inversión publicitaria",
      "Licencias de terceros y dominios",
    ],
    addons: [
      { title: "Redacción de textos", detail: "Contenido redactado y ordenado por sección.", netClp: 180_000 },
      { title: "Mantención y acompañamiento", detail: "Actualizaciones y cambios menores cada mes.", netClp: 95_000, monthly: true },
    ],
  },
  ecommerce: {
    slug: "ecommerce",
    baseNetClp: 1_450_000,
    weeks: [5, 8],
    stages: [
      {
        title: "Revisión de catálogo y operación",
        detail: "Productos, precios, disponibilidad, despacho y flujo de pedidos.",
        share: 0.3,
      },
      {
        title: "Tienda y recorrido de compra",
        detail: "Configuración de la plataforma, pagos, envíos y experiencia de compra.",
        share: 0.45,
      },
      {
        title: "Pruebas y lanzamiento",
        detail: "Compra de prueba de punta a punta y acompañamiento en la apertura.",
        share: 0.25,
      },
    ],
    includes: [
      "Hasta 50 productos cargados y organizados por categorías",
      "Configuración de medios de pago y opciones de despacho",
      "Carrito y recorrido de compra revisados en móvil",
      "Capacitación para administrar la tienda",
      "Una ronda de ajustes por etapa",
    ],
    excludes: [
      "Carga de catálogos de más de 50 productos (se cotiza aparte)",
      "Fotografía de productos",
      "Comisiones de la plataforma y de las pasarelas de pago",
      "Inversión publicitaria",
    ],
    addons: [
      { title: "Carga adicional de productos", detail: "Bloque de 25 productos extra sobre el alcance base.", netClp: 120_000 },
      { title: "Mantención y acompañamiento", detail: "Actualizaciones y cambios menores cada mes.", netClp: 110_000, monthly: true },
    ],
  },
  "captacion-digital": {
    slug: "captacion-digital",
    baseNetClp: 690_000,
    weeks: [3, 5],
    stages: [
      {
        title: "Oferta y recorrido",
        detail: "Mensaje, público y página de destino coherentes con la consulta.",
        share: 0.35,
      },
      {
        title: "Medición conectada",
        detail: "Registro de consultas y su avance hacia la venta, con criterios claros.",
        share: 0.4,
      },
      {
        title: "Lectura y ajuste",
        detail: "Revisión de resultados y decisiones sobre qué mejorar primero.",
        share: 0.25,
      },
    ],
    includes: [
      "Revisión de la oferta y del recorrido desde el anuncio hasta la consulta",
      "Configuración de medición de consultas y oportunidades",
      "Página de destino alineada con la campaña",
      "Panel de lectura con las métricas que importan al negocio",
      "Una ronda de ajustes por etapa",
    ],
    excludes: [
      "Inversión publicitaria",
      "Gestión mensual de campañas (corresponde a Paid Media)",
      "Plataformas o licencias de terceros",
      "Atención de las consultas, que ocurre en el negocio",
    ],
    addons: [
      { title: "Seguimiento mensual", detail: "Lectura de resultados y ajustes cada mes.", netClp: 220_000, monthly: true },
      { title: "Página de destino adicional", detail: "Una landing extra para otra campaña o servicio.", netClp: 190_000 },
    ],
  },
  "paid-media": {
    slug: "paid-media",
    baseNetClp: 350_000,
    weeks: [1, 1],
    monthly: true,
    stages: [
      {
        title: "Estrategia de medios",
        detail: "Objetivos, públicos, mensajes y distribución de la inversión.",
        share: 0.3,
      },
      {
        title: "Activación",
        detail: "Anuncios y medición preparados y publicados.",
        share: 0.4,
      },
      {
        title: "Optimización",
        detail: "Ajuste de inversión, audiencias y mensajes según desempeño.",
        share: 0.3,
      },
    ],
    includes: [
      "Plan de medios con objetivos y presupuesto acordado",
      "Preparación y publicación de anuncios",
      "Configuración de medición y seguimiento",
      "Optimización con criterios explícitos",
      "Informe mensual de lectura",
    ],
    excludes: [
      "Presupuesto de anuncios, que se paga directo a la plataforma",
      "Producción audiovisual o fotográfica",
      "Creación o rediseño del sitio",
      "Garantía de ventas o de un retorno específico",
    ],
    addons: [
      { title: "Producción de piezas", detail: "Juego de piezas gráficas para campaña.", netClp: 150_000 },
      { title: "Canal adicional", detail: "Segunda plataforma publicitaria gestionada.", netClp: 140_000, monthly: true },
    ],
  },
};

export function isRateReviewed(): boolean {
  return ratesReviewed;
}

/** Reparte el total base entre las etapas, en pesos redondos. */
export function stageAmounts(rate: ServiceRate): { title: string; detail: string; amountClp: number }[] {
  const amounts = rate.stages.map(stage => ({
    title: stage.title,
    detail: stage.detail,
    amountClp: Math.round((rate.baseNetClp * stage.share) / 1000) * 1000,
  }));
  // El redondeo puede dejar unos pesos fuera: se los lleva la última etapa para
  // que la suma de las líneas sea exactamente el total declarado.
  const sum = amounts.reduce((total, item) => total + item.amountClp, 0);
  const last = amounts[amounts.length - 1];
  if (last) last.amountClp += rate.baseNetClp - sum;
  return amounts;
}

export function taxOf(netClp: number): number {
  return Math.round(netClp * TAX_RATE);
}

export function formatClp(amount: number): string {
  return `$${amount.toLocaleString("es-CL")}`;
}
