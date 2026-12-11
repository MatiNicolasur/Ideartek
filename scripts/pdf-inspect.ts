/**
 * Lectura del PDF generado, para comprobarlo sin depender de visores externos.
 *
 * El sandbox de este entorno bloquea Quick Look, así que el documento se
 * audita leyendo su propia estructura: cada texto se mide con los anchos de
 * Helvetica y se comprueba que quede dentro de los márgenes.
 */
import { textWidth } from "../lib/cotizacion/pdf";

function latin1(bytes: Uint8Array): string {
  let out = "";
  const chunk = 8192;
  for (let index = 0; index < bytes.length; index += chunk) {
    out += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return out;
}

export type PlacedText = { text: string; x: number; y: number; size: number; bold: boolean; width: number };

export type PdfInspection = {
  objects: Map<number, string>;
  pages: { objectNumber: number; width: number; height: number; texts: PlacedText[] }[];
};

const TEXT_OPERATOR =
  /BT [\d.]+ [\d.]+ [\d.]+ rg \/(F\d) ([\d.]+) Tf 1 0 0 1 ([\d.]+) ([\d.]+) Tm \(((?:[^()\\]|\\.)*)\) Tj ET/g;

export function inspectPdf(bytes: Uint8Array): PdfInspection {
  const raw = latin1(bytes);
  const objects = new Map<number, string>();
  const objectPattern = /(\d+) 0 obj\n([\s\S]*?)\nendobj\n/g;
  let match: RegExpExecArray | null;
  while ((match = objectPattern.exec(raw)) !== null) objects.set(Number(match[1]), match[2]);

  const pageObjects = [...objects.entries()]
    .filter(([, body]) => /\/Type \/Page[^s]/.test(body))
    .sort((a, b) => a[0] - b[0]);

  const pages = pageObjects.map(([objectNumber, body]) => {
    const box = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(body);
    const contentRef = /\/Contents (\d+) 0 R/.exec(body);
    const content = contentRef ? objects.get(Number(contentRef[1])) ?? "" : "";
    const stream = /\nstream\n([\s\S]*)\nendstream/.exec(content)?.[1] ?? "";
    const texts: PlacedText[] = [];
    TEXT_OPERATOR.lastIndex = 0;
    let textMatch: RegExpExecArray | null;
    while ((textMatch = TEXT_OPERATOR.exec(stream)) !== null) {
      const bold = textMatch[1] === "F2";
      const size = Number(textMatch[2]);
      const value = textMatch[5].replace(/\\([()\\])/g, "$1");
      texts.push({
        text: value,
        x: Number(textMatch[3]),
        y: Number(textMatch[4]),
        size,
        bold,
        width: textWidth(value, size, bold ? "F2" : "F1"),
      });
    }
    return {
      objectNumber,
      width: Number(box?.[1] ?? 595.28),
      height: Number(box?.[2] ?? 841.89),
      texts,
    };
  });

  return { objects, pages };
}

function encodeLatin1(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) bytes[index] = text.charCodeAt(index) & 0xff;
  return bytes;
}

/**
 * Devuelve un PDF con una sola página del original.
 *
 * Se conservan el catálogo y las fuentes y se reescribe la tabla de referencias
 * con huecos libres, para poder revisar a ojo páginas que no son la primera.
 */
export function extractPdfPage(bytes: Uint8Array, pageIndex: number): Uint8Array {
  const { objects, pages } = inspectPdf(bytes);
  const target = pages[pageIndex];
  if (!target) throw new Error(`El PDF no tiene una página en la posición ${pageIndex}`);

  const contentRef = /\/Contents (\d+) 0 R/.exec(objects.get(target.objectNumber) ?? "");
  const contentNumber = contentRef ? Number(contentRef[1]) : -1;
  const maxObject = Math.max(...objects.keys());

  const kept = new Map<number, string>();
  kept.set(1, objects.get(1) ?? "");
  kept.set(2, `<< /Type /Pages /Kids [${target.objectNumber} 0 R] /Count 1 >>`);
  for (const number of [3, 4, 5]) kept.set(number, objects.get(number) ?? "");
  kept.set(target.objectNumber, objects.get(target.objectNumber) ?? "");
  kept.set(contentNumber, objects.get(contentNumber) ?? "");

  let file = "%PDF-1.4\n";
  const offsets = new Map<number, number>();
  for (const number of [...kept.keys()].sort((a, b) => a - b)) {
    offsets.set(number, file.length);
    file += `${number} 0 obj\n${kept.get(number)}\nendobj\n`;
  }

  const xrefOffset = file.length;
  file += `xref\n0 ${maxObject + 1}\n0000000000 65535 f \n`;
  for (let number = 1; number <= maxObject; number += 1) {
    const offset = offsets.get(number);
    file += offset === undefined
      ? "0000000000 65535 f \n"
      : `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  file += `trailer\n<< /Size ${maxObject + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return encodeLatin1(file);
}
