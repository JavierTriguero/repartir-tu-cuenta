// Lógica de reparto: todo en céntimos para que la suma cuadre siempre.

export type Person = { id: string; name: string };
export type Item = { id: string; name: string; price: string; who: string[] };
export type Mode = 'items' | 'equal';

export type Bill = {
  title: string;
  people: Person[];
  payer: string;
  mode: Mode;
  total: string; // total para el modo "a partes iguales"
  tip: string; // porcentaje
  items: Item[];
  ticketTotal: string; // total impreso en el ticket escaneado (para comprobar)
  sample: boolean;
};

export type Row = { id: string; base: number; tip: number; total: number };
export type Result = { sub: number; tipC: number; total: number; rows: Row[] };

export const uid = () => Math.random().toString(36).slice(2, 10);

/** "12,50" | "12.50" | "1.234,50" -> 12.5 */
export function num(v: string | number | null | undefined): number {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v ?? '').replace(/\s|€/g, '');
  if (!s) return 0;
  const lastSep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (lastSep >= 0) {
    const dec = s.slice(lastSep + 1);
    const int = s.slice(0, lastSep).replace(/[.,]/g, '');
    // "1.234" sin decimales: el punto es de miles
    s = dec.length === 3 && s[lastSep] === '.' && !s.includes(',') ? int + dec : `${int}.${dec}`;
  }
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

/** Céntimos con signo (los descuentos pueden ser negativos). */
export const sc = (v: string | number) => Math.round(num(v) * 100);
/** Céntimos, nunca negativos. */
export const cents = (v: string | number) => Math.max(0, sc(v));

/** 123456 -> "1.234,56 €" (sin depender de Intl) */
export function eur(c: number): string {
  const neg = c < 0;
  const a = Math.abs(Math.round(c));
  const int = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${int},${String(a % 100).padStart(2, '0')} €`;
}

/** 12.5 -> "12,50" para los campos de texto */
export const toField = (n: number) => n.toFixed(2).replace('.', ',');

export function personName(bill: Bill, id: string): string {
  const i = bill.people.findIndex((p) => p.id === id);
  if (i < 0) return '—';
  return bill.people[i].name.trim() || `Persona ${i + 1}`;
}

function share(acc: Record<string, number>, c: number, ids: string[], off: number) {
  const n = ids.length;
  if (!n) return;
  const q = Math.floor(c / n);
  const r = c - q * n;
  ids.forEach((id, j) => {
    acc[id] += q + ((((j - off) % n) + n) % n < r ? 1 : 0);
  });
}

/** Quién comparte un concepto: si no hay nadie marcado, todos. */
export function consumers(bill: Bill, item: Item): string[] {
  const ids = bill.people.map((p) => p.id);
  const w = item.who.filter((i) => ids.includes(i));
  return w.length ? w : ids;
}

export function calc(bill: Bill): Result {
  const ids = bill.people.map((p) => p.id);
  const base: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
  let sub = 0;
  if (bill.mode === 'equal') {
    sub = cents(bill.total);
    share(base, sub, ids, 0);
  } else {
    bill.items.forEach((it, k) => {
      const c = sc(it.price);
      if (!c) return;
      sub += c;
      share(base, c, consumers(bill, it), k);
    });
  }
  sub = Math.max(0, sub);
  const tipC = Math.round((sub * Math.max(0, num(bill.tip))) / 100);
  const tip: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
  if (tipC && sub) {
    let rest = tipC;
    const fr = ids
      .map((i): [string, number] => {
        const x = (tipC * Math.max(0, base[i])) / sub;
        tip[i] = Math.floor(x);
        rest -= tip[i];
        return [i, x - tip[i]];
      })
      .sort((a, b) => b[1] - a[1]);
    for (let j = 0; j < rest && fr.length; j++) tip[fr[j % fr.length][0]]++;
  }
  return {
    sub,
    tipC,
    total: sub + tipC,
    rows: ids.map((i) => ({ id: i, base: base[i], tip: tip[i], total: base[i] + tip[i] })),
  };
}

/** Texto para mandar al grupo. */
export function summary(bill: Bill): string {
  const r = calc(bill);
  const payer = personName(bill, bill.payer);
  const out = [
    `${bill.title || 'La cuenta'}: total ${eur(r.total)}${r.tipC ? ' (propina incluida)' : ''}`,
    `Pagó ${payer}.`,
    '',
  ];
  r.rows
    .filter((x) => x.id !== bill.payer && x.total)
    .forEach((x) => out.push(`${personName(bill, x.id)} le debe ${eur(x.total)} a ${payer}`));
  const own = r.rows.find((x) => x.id === bill.payer)?.total ?? 0;
  out.push('', `${payer} pone ${eur(own)} de lo suyo.`);
  return out.join('\n');
}

export function sampleBill(): Bill {
  const p = ['Javier', 'Lucía', 'Marcos', 'Ana'].map((name) => ({ id: uid(), name }));
  return {
    title: 'Cena del viernes',
    people: p,
    payer: p[0].id,
    mode: 'items',
    total: '',
    tip: '5',
    ticketTotal: '',
    sample: true,
    items: [
      { id: uid(), name: 'Croquetas caseras', price: '9,50', who: [] },
      { id: uid(), name: 'Pizza margarita', price: '12,90', who: [p[0].id, p[2].id] },
      { id: uid(), name: 'Ensalada de burrata', price: '11,00', who: [p[1].id, p[3].id] },
      { id: uid(), name: 'Entrecot', price: '21,50', who: [p[2].id] },
      { id: uid(), name: 'Botella de vino', price: '18,00', who: [p[0].id, p[1].id, p[3].id] },
      { id: uid(), name: 'Postres y cafés', price: '14,40', who: [] },
    ],
  };
}

export function blankBill(): Bill {
  const p = [
    { id: uid(), name: '' },
    { id: uid(), name: '' },
  ];
  return {
    title: '',
    people: p,
    payer: p[0].id,
    mode: 'items',
    total: '',
    tip: '0',
    ticketTotal: '',
    sample: false,
    items: [],
  };
}
