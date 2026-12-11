/**
 * Generador de PDF sin dependencias.
 *
 * El registro de npm no está disponible en este entorno y una cotización que el
 * cliente pueda reenviar a su contador vale un adjunto de verdad. Se escribe el
 * PDF a mano: una página por cada bloque de contenido, texto con Helvetica y
 * anchos reales del AFM para que el corte de línea no quede a ojo.
 */

/** Anchos de Helvetica por carácter imprimible, en milésimas de em. */
const HELVETICA_WIDTHS =
  "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584";

const HELVETICA_BOLD_WIDTHS =
  "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584";

const widthsCache = new Map<string, number[]>([
  ["F1", HELVETICA_WIDTHS.split(" ").map(Number)],
  ["F2", HELVETICA_BOLD_WIDTHS.split(" ").map(Number)],
]);

/** WinAnsi comparte con Latin-1 casi todo; estos son los signos que no. */
const WIN_ANSI_EXTRAS: Record<string, number> = {
  "\u20ac": 0x80,
  "\u201a": 0x82,
  "\u0192": 0x83,
  "\u201e": 0x84,
  "\u2026": 0x85,
  "\u2020": 0x86,
  "\u2021": 0x87,
  "\u02c6": 0x88,
  "\u2030": 0x89,
  "\u0160": 0x8a,
  "\u2039": 0x8b,
  "\u0152": 0x8c,
  "\u017d": 0x8e,
  "\u2018": 0x91,
  "\u2019": 0x92,
  "\u201c": 0x93,
  "\u201d": 0x94,
  "\u2022": 0x95,
  "\u2013": 0x96,
  "\u2014": 0x97,
  "\u02dc": 0x98,
  "\u2122": 0x99,
  "\u0161": 0x9a,
  "\u203a": 0x9b,
  "\u0153": 0x9c,
  "\u017e": 0x9e,
  "\u0178": 0x9f,
  "\u00a0": 0x20,
};

/** Convierte a bytes WinAnsi; lo que no existe en la codificación se sustituye. */
export function toWinAnsi(input: string): string {
  let out = "";
  for (const char of input) {
    const extra = WIN_ANSI_EXTRAS[char];
    if (extra !== undefined) {
      out += String.fromCharCode(extra);
      continue;
    }
    const code = char.codePointAt(0) ?? 63;
    if (code === 10 || code === 13) out += " ";
    else if (code >= 32 && code <= 126) out += char;
    else if (code >= 160 && code <= 255) out += char;
    else out += "?";
  }
  return out;
}

/**
 * Caracteres que la fuente estándar de PDF no sabe dibujar.
 *
 * `toWinAnsi` los convierte en «?» en silencio, y en un documento de cliente un
 * «?» perdido se lee como un error. Con esto se detectan antes de enviar.
 */
export function unmappableChars(input: string): string[] {
  const found = new Set<string>();
  for (const char of input) {
    if (char === "?" || char === "\n" || char === "\r") continue;
    if (WIN_ANSI_EXTRAS[char] !== undefined) continue;
    const code = char.codePointAt(0) ?? 0;
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) continue;
    found.add(char);
  }
  return [...found];
}

export function textWidth(text: string, size: number, font: "F1" | "F2" = "F1"): number {
  const widths = widthsCache.get(font)!;
  let total = 0;
  for (const char of toWinAnsi(text)) {
    const code = char.charCodeAt(0);
    if (code >= 32 && code <= 126) total += widths[code - 32];
    else total += font === "F2" ? 611 : 556;
  }
  return (total / 1000) * size;
}

/** Corta en líneas que quepan en `maxWidth`, sin partir palabras. */
export function wrapText(text: string, maxWidth: number, size: number, font: "F1" | "F2" = "F1"): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, size, font) <= maxWidth || !line) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function escapePdf(text: string): string {
  return toWinAnsi(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export type Rgb = [number, number, number];

export const palette = {
  ink: [0.075, 0.071, 0.078] as Rgb,
  paper: [0.965, 0.929, 0.969] as Rgb,
  violet: [0.541, 0.192, 0.855] as Rgb,
  lilac: [0.773, 0.6, 0.937] as Rgb,
  tangerine: [0.918, 0.376, 0.141] as Rgb,
  muted: [0.42, 0.38, 0.45] as Rgb,
  hairline: [0.78, 0.74, 0.8] as Rgb,
};

export class PdfPage {
  readonly commands: string[] = [];
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  private color(kind: "rg" | "RG", rgb: Rgb) {
    return `${rgb.map(value => value.toFixed(3)).join(" ")} ${kind}`;
  }

  rect(x: number, y: number, w: number, h: number, rgb: Rgb) {
    this.commands.push(
      `q ${this.color("rg", rgb)} ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`,
    );
  }

  line(x1: number, y1: number, x2: number, y2: number, rgb: Rgb, thickness = 0.7) {
    this.commands.push(
      `q ${this.color("RG", rgb)} ${thickness} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`,
    );
  }

  text(value: string, x: number, y: number, options: { size?: number; bold?: boolean; rgb?: Rgb } = {}) {
    const size = options.size ?? 10;
    const font = options.bold ? "F2" : "F1";
    this.commands.push(
      `BT ${this.color("rg", options.rgb ?? palette.ink)} /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdf(value)}) Tj ET`,
    );
  }

  /** Dibuja un párrafo y devuelve el `y` siguiente. */
  paragraph(
    value: string,
    x: number,
    y: number,
    options: { size?: number; bold?: boolean; rgb?: Rgb; width: number; leading?: number },
  ): number {
    const size = options.size ?? 10;
    const leading = options.leading ?? size * 1.45;
    const lines = wrapText(value, options.width, size, options.bold ? "F2" : "F1");
    let cursor = y;
    for (const line of lines) {
      if (line) this.text(line, x, cursor, options);
      cursor -= leading;
    }
    return cursor;
  }

  get stream(): string {
    return this.commands.join("\n");
  }
}

/** Ensambla el archivo con su tabla de referencias cruzadas. */
export function buildPdf(pages: PdfPage[]): Uint8Array {
  const objects: string[] = [];
  const pageCount = pages.length;
  // 1 catálogo, 2 páginas, 3..5 fuentes, luego cada página y su contenido.
  const firstPageObject = 6;
  const kids = pages.map((_, index) => `${firstPageObject + index * 2} 0 R`).join(" ");

  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");

  pages.forEach((page, index) => {
    const contentObject = firstPageObject + index * 2 + 1;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width.toFixed(2)} ${page.height.toFixed(2)}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObject} 0 R >>`,
    );
    objects.push(`<< /Length ${page.stream.length} >>\nstream\n${page.stream}\nendstream`);
  });

  let file = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(file.length);
    file += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) file += `${String(offset).padStart(10, "0")} 00000 n \n`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  // El archivo es Latin-1 puro: cada unidad de código ya es un byte.
  const bytes = new Uint8Array(file.length);
  for (let index = 0; index < file.length; index += 1) bytes[index] = file.charCodeAt(index) & 0xff;
  return bytes;
}
