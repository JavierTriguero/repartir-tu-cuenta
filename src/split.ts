// Lógica de reparto: todo en céntimos para que la suma cuadre siempre.

export type Person = { id: string; name: string };
export type Item = { id: string; name: string; price: string; who: string[] };
export type Mode = 'items' | 'equal';
/** Redondeo de lo que pone cada uno, en céntimos: 0 = exacto, 50 = a 0,50 €, 100 = a 1 €. */
export type Round = 0 | 50 | 100;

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
  round: Round; // redondeo amable para pedir Bizums sin céntimos
  guests: string[]; // invitados: su parte la reparte el resto
  paid: string[]; // quién ya ha pagado su parte
};

/** base + tip es lo suyo; gift = invitaciones (negativo si le invitan, positivo si invita); adj = redondeo. */
export type Row = { id: string; base: number; tip: number; gift: number; adj: number; total: number };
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
  const total = sub + tipC;

  // Invitar: la parte de cada invitado la reparte el resto a partes iguales.
  const gift: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
  const guests = bill.guests.filter((g) => ids.includes(g));
  const hosts = ids.filter((i) => !guests.includes(i));
  if (guests.length && hosts.length) {
    let pool = 0;
    guests.forEach((g) => {
      const own = base[g] + tip[g];
      gift[g] = -own;
      pool += own;
    });
    share(gift, pool, hosts, 0);
  }

  // Redondeo: lo redondean todos menos quien pagó, que absorbe la diferencia para que la suma cuadre.
  const adj: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
  if (bill.round && ids.includes(bill.payer)) {
    let diff = 0;
    ids.forEach((i) => {
      const t = base[i] + tip[i] + gift[i];
      if (i === bill.payer || t <= 0) return;
      adj[i] = roundTo(t, bill.round) - t;
      diff += adj[i];
    });
    const payerTotal = base[bill.payer] + tip[bill.payer] + gift[bill.payer] - diff;
    if (payerTotal >= 0) adj[bill.payer] = -diff;
    else ids.forEach((i) => (adj[i] = 0)); // sin margen: mejor exacto que descuadrado
  }

  return {
    sub,
    tipC,
    total,
    rows: ids.map((i) => ({ id: i, base: base[i], tip: tip[i], gift: gift[i], adj: adj[i], total: base[i] + tip[i] + gift[i] + adj[i] })),
  };
}

/** Redondea al múltiplo más cercano (50 → a 0,50 €; 100 → a 1 €). */
export const roundTo = (c: number, step: number) => (step > 0 ? Math.round(c / step) * step : c);

/** Texto para mandar al grupo. Tono de grupo, no de factura. */
export function summary(bill: Bill): string {
  const r = calc(bill);
  const payer = personName(bill, bill.payer);
  const out = [
    `${bill.title || 'La cuenta'}: total ${eur(r.total)}${r.tipC ? ' (propina incluida)' : ''}`,
    `Pagó ${payer}.`,
    '',
  ];
  const owing = r.rows.filter((x) => x.id !== bill.payer && x.total && !bill.paid.includes(x.id));
  owing.forEach((x) => out.push(`${personName(bill, x.id)} le debe ${eur(x.total)} a ${payer}`));
  const done = r.rows.filter((x) => x.id !== bill.payer && x.total && bill.paid.includes(x.id));
  if (done.length) out.push('', `Ya han pagado: ${done.map((x) => personName(bill, x.id)).join(', ')} ✓`);
  const guests = bill.guests.filter((g) => bill.people.some((p) => p.id === g));
  if (guests.length) out.push('', `Invitado${guests.length > 1 ? 's' : ''}: ${guests.map((g) => personName(bill, g)).join(', ')} 🎉`);
  const own = r.rows.find((x) => x.id === bill.payer)?.total ?? 0;
  out.push('', `${payer} pone ${eur(own)} de lo suyo.`);
  if (owing.length) out.push(`Cada uno, un Bizum a ${payer} y listo 🙌`);
  return out.join('\n');
}

/** Mensaje individual para pedirle a una persona su parte (se manda por WhatsApp/Mensajes; no mueve dinero). */
export function personRequest(bill: Bill, id: string): string {
  const r = calc(bill);
  const row = r.rows.find((x) => x.id === id);
  const payer = personName(bill, bill.payer);
  const amount = eur(row?.total ?? 0);
  return `Hola ${personName(bill, id)}, lo tuyo de «${bill.title || 'la cuenta'}» son ${amount}. ¿Me haces un Bizum? 🙏 ${payer}`;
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
    round: 0,
    guests: [],
    paid: [],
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
    round: 0,
    guests: [],
    paid: [],
    items: [],
  };
}
