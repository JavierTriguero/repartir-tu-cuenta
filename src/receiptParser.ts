// Convierte el texto reconocido en un ticket en conceptos con su importe.
// Funciona en dos pasos:
//  1) rowsFromBoxes: junta los trozos de texto que están a la misma altura
//     (en los tickets el nombre y el precio suelen venir por separado).
//  2) parseReceipt: decide qué filas son productos, cuál es el total y qué se ignora.

export type TextBox = { text: string; x: number; y: number; w: number; h: number }; // 0..1, y desde arriba
export type ParsedItem = { name: string; qty: number; amount: number };
export type ParsedReceipt = { items: ParsedItem[]; total: number | null; merchant: string | null };

/** Agrupa cajas de texto en filas según su altura en la imagen. */
export function rowsFromBoxes(boxes: TextBox[]): string[] {
  const bs = boxes.filter((b) => b.text.trim()).map((b) => ({ ...b, cy: b.y + b.h / 2 }));
  if (!bs.length) return [];
  const hs = bs.map((b) => b.h).sort((a, b) => a - b);
  const medH = hs[Math.floor(hs.length / 2)] || 0.01;
  bs.sort((a, b) => a.cy - b.cy);
  const rows: { cy: number; items: typeof bs }[] = [];
  for (const b of bs) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(b.cy - row.cy) < medH * 0.55) {
      row.items.push(b);
      row.cy = row.items.reduce((s, x) => s + x.cy, 0) / row.items.length;
    } else rows.push({ cy: b.cy, items: [b] });
  }
  return rows.map((r) =>
    r.items
      .sort((a, b) => a.x - b.x)
      .map((b) => b.text.trim())
      .join('  '),
  );
}

// Importe al final de la fila: 7,50 | 7.50 | 1.234,50 | -2,00 | 7,50€ | 7,50 A (letra de IVA)
const PRICE_END = /(?:^|\s)(-?\d{1,4}(?:[.,]\d{3})*[.,]\d{2})\s*(?:€|EUR|EUROS?)?\s*[A-Z*]?\s*$/i;
const PRICE_ANY = /(?:^|\s)-?\d{1,4}(?:[.,]\d{3})*[.,]\d{2}(?=\s|€|$)/g;

const TOTAL_RE = /\bTOTAL\b(?!\s*(?:SIN|S\/|BASE|IVA|I\.V\.A|UNIDADES|UDS|ART))/i;
const SKIP_RE = new RegExp(
  [
    'SUB\\s*-?\\s*TOTAL',
    '\\bI\\.?\\s?V\\.?\\s?A\\b',
    'IMPUESTOS? INCLUIDOS?',
    '\\bBASE\\b',
    'IMPONIBLE',
    '\\bCUOTA\\b',
    'ENTREGAD',
    '\\bCAMBIO\\b',
    '\\bEFECTIVO\\b',
    '\\bTARJETA\\b',
    '\\bVISA\\b',
    'MASTERCARD',
    '\\bMAESTRO\\b',
    'CONTACTLESS',
    '\\bBIZUM\\b',
    '\\bCOBRAD',
    '\\bPENDIENTE\\b',
    '\\bA PAGAR\\b',
    'PROPINA',
    '\\b[NC]\\.?I\\.?F\\b',
    '\\bTEL[EÉ]?F?\\b',
    '\\bTLF\\b',
    'FACTURA',
    '\\bTICKET\\b',
    '\\bMESA\\b',
    'CAMARER',
    '\\bFECHA\\b',
    '\\bHORA\\b',
    '\\bOPERACI[OÓ]N\\b',
    '\\bAUT(?:ORIZACI[OÓ]N)?\\b',
    '\\bSALDO\\b',
    'GRACIAS',
    '\\bPRECIO\\b',
    '\\bIMPORTE\\b',
    'REDONDEO',
  ].join('|'),
  'i',
);
const DISCOUNT_RE = /\b(DTO|DESC(?:UENTO)?|PROMO(?:CI[OÓ]N)?|AHORRO|REBAJA|BONIFICACI[OÓ]N)\b/i;
const DATE_RE = /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{1,2}:\d{2}\b/;

const ABBR: Record<string, string> = {
  CERV: 'Cerveza',
  CERVE: 'Cerveza',
  CAÑ: 'Caña',
  REFR: 'Refresco',
  AGUA: 'Agua',
  MIN: 'mineral',
  CAF: 'Café',
  CORT: 'Cortado',
  BOT: 'Botella',
  BOTE: 'Botella',
  RAC: 'Ración',
  MEDIA: 'Media',
  MED: 'Media',
  BOC: 'Bocadillo',
  BOCAD: 'Bocadillo',
  ENS: 'Ensalada',
  ENSAL: 'Ensalada',
  HAMB: 'Hamburguesa',
  POST: 'Postre',
  TINTO: 'Tinto',
  BCO: 'Blanco',
  VNO: 'Vino',
  ZUMO: 'Zumo',
};

const toAmount = (s: string): number => {
  const t = s.replace(/[^\d.,-]/g, '');
  const last = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
  const n = parseFloat(`${t.slice(0, last).replace(/[.,]/g, '')}.${t.slice(last + 1)}`);
  return isFinite(n) ? n : 0;
};

/** Limpia el nombre: quita símbolos sueltos, deshace abreviaturas y pasa de MAYÚSCULAS a frase. */
export function cleanName(raw: string): string {
  let s = raw
    .replace(/[|_*#=~]+/g, ' ')
    .replace(/\s+[.:,-]+\s*$/, '')
    .replace(/^[\s.:,-]+|[\s.:,-]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const wasUpper = s === s.toUpperCase();
  s = s
    .split(' ')
    .map((w) => {
      const exp = ABBR[w.replace(/\.$/, '').toUpperCase()];
      if (exp) return exp.toLowerCase();
      return wasUpper ? w.toLowerCase() : w;
    })
    .join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function looksLikeMerchant(line: string): boolean {
  const letters = line.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
  return letters.length >= 3 && !/\d{3,}/.test(line) && !SKIP_RE.test(line) && !PRICE_END.test(line);
}

export function parseReceipt(lines: string[]): ParsedReceipt {
  const items: ParsedItem[] = [];
  let total: number | null = null;
  let merchant: string | null = null;
  let pendingName = '';
  let started = false;
  let afterTotal = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\s+/g, ' ').trim();
    if (!line) continue;
    if (!merchant && !started && i < 4 && looksLikeMerchant(line)) merchant = cleanName(line).slice(0, 60);

    const m = line.match(PRICE_END);

    // TOTAL: nos quedamos con el primero que tenga importe; lo que va detrás (pago, cambio) se ignora
    if (TOTAL_RE.test(line) && !/SUB\s*-?\s*TOTAL/i.test(line)) {
      const amt = m ? toAmount(m[1]) : (() => {
        const next = lines[i + 1]?.trim() ?? '';
        const nm = next.match(/^\s*(-?\d{1,4}(?:[.,]\d{3})*[.,]\d{2})\s*(?:€|EUR)?\s*$/i);
        return nm ? toAmount(nm[1]) : 0;
      })();
      if (amt > 0 && total === null) total = amt;
      if (started) afterTotal = true;
      pendingName = '';
      continue;
    }
    if (afterTotal) continue;
    if (SKIP_RE.test(line) || DATE_RE.test(line)) {
      pendingName = '';
      continue;
    }

    if (!m) {
      // Fila sin precio: puede ser el nombre de un producto cuyo precio viene en la fila siguiente
      const letters = line.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
      pendingName = letters.length >= 2 && line.length <= 40 ? line : '';
      continue;
    }

    let amount = toAmount(m[1]);
    let rest = line.slice(0, m.index! + (m[0].startsWith(' ') ? 1 : 0)).trim();

    // Cantidad delante: "3 CAÑA", "3x CAÑA", "3 X CAÑA"
    let qty = 1;
    const q = rest.match(/^(\d{1,2})\s*(?:[xX×*]\s*)?(?=[A-Za-zÁÉÍÓÚÑáéíóúñ])/) ?? rest.match(/^(\d{1,2})\s*[xX×*]?\s+/);
    if (q && +q[1] > 0) {
      qty = +q[1];
      rest = rest.slice(q[0].length).trim();
    }
    // Precio unitario en medio: "CAÑA 2,50 7,50" o "CAÑA 3 x 2,50 7,50"
    const mids = [...rest.matchAll(PRICE_ANY)].map((x) => x[0]);
    if (mids.length) {
      const unit = toAmount(mids[mids.length - 1]);
      const qMid = rest.match(/(\d{1,2})\s*[xX×*]\s*-?\d{1,4}[.,]\d{2}/);
      if (qMid) qty = +qMid[1];
      else if (qty === 1 && unit > 0 && Math.abs(amount / unit - Math.round(amount / unit)) < 0.01) qty = Math.round(amount / unit) || 1;
      rest = rest.replace(PRICE_ANY, ' ').replace(/\b\d{1,2}\s*[xX×*]\s*$/, ' ').trim();
    }
    // Cantidad detrás del nombre: "CAÑA x3"
    const qEnd = rest.match(/\s[xX×*]\s?(\d{1,2})$/);
    if (qEnd) {
      qty = +qEnd[1];
      rest = rest.slice(0, qEnd.index).trim();
    }

    let name = rest.replace(/^\d+\s+/, '').trim();
    const letters = name.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
    if (letters.length < 2) {
      if (pendingName) name = pendingName;
      else continue; // un número suelto sin nombre: no sabemos qué es
    }
    pendingName = '';

    if (DISCOUNT_RE.test(name) && amount > 0) amount = -amount;
    if (amount === 0) continue;
    if (Math.abs(amount) > 5000) continue; // probablemente un código, no un precio

    started = true;
    items.push({ name: cleanName(name), qty, amount: Math.round(amount * 100) / 100 });
  }

  return { items, total, merchant };
}
