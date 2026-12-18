import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt, rowsFromBoxes, cleanName } from '../src/receiptParser';
import { calc, sampleBill, num, eur, summary, blankBill, uid, personRequest, roundTo } from '../src/split';

const sum = (xs: { amount: number }[]) => Math.round(xs.reduce((a, x) => a + x.amount, 0) * 100) / 100;

test('ticket de bar típico español', () => {
  const r = parseReceipt([
    'BAR LA TERRAZA',
    'C/ Mayor 12, Elche',
    'CIF B12345678  Tel 965 123 456',
    'Mesa 4   Camarero: Pepe',
    '11/12/2026  21:43',
    'UDS DESCRIPCION   PRECIO IMPORTE',
    '3 CAÑA   2,50   7,50',
    '2 CERV ALHAMBRA  3,00  6,00',
    '1 RAC CALAMARES   12,00',
    '1 ENSAL MIXTA  9,50',
    '2 AGUA MIN  1,80  3,60',
    'SUBTOTAL  38,60',
    'IVA 10% INCLUIDO  3,51',
    'TOTAL  38,60 €',
    'EFECTIVO  50,00',
    'CAMBIO  11,40',
    'GRACIAS POR SU VISITA',
  ]);
  assert.equal(r.merchant, 'Bar la terraza');
  assert.equal(r.total, 38.6);
  assert.deepEqual(
    r.items.map((i) => [i.name, i.qty, i.amount]),
    [
      ['Caña', 3, 7.5],
      ['Cerveza alhambra', 2, 6],
      ['Ración calamares', 1, 12],
      ['Ensalada mixta', 1, 9.5],
      ['Agua mineral', 2, 3.6],
    ],
  );
  assert.equal(sum(r.items), 38.6);
});

test('formatos con x, euros, letra de IVA y descuento', () => {
  const r = parseReceipt([
    'Pizzeria Napoli',
    '2 x Pizza Margarita  12,90  25,80€',
    'Lasaña 11,50 A',
    'Tiramisu x2  9,00',
    'Dto. 10%  3,63',
    'Total (IVA incl.)  42,67 EUR',
    'Visa ****1234',
  ]);
  assert.equal(r.total, 42.67);
  assert.deepEqual(
    r.items.map((i) => [i.name, i.qty, i.amount]),
    [
      ['Pizza Margarita', 2, 25.8],
      ['Lasaña', 1, 11.5],
      ['Tiramisu', 2, 9],
      ['Dto. 10%', 1, -3.63],
    ],
  );
  assert.equal(sum(r.items), 42.67);
});

test('nombre y precio en filas separadas y TOTAL con importe debajo', () => {
  const r = parseReceipt(['RESTAURANTE EL PUERTO', 'Arroz a banda', '28,00', 'Vino blanco botella  16,00', 'TOTAL', '44,00']);
  assert.equal(r.total, 44);
  assert.deepEqual(r.items.map((i) => [i.name, i.amount]), [['Arroz a banda', 28], ['Vino blanco botella', 16]]);
});

test('miles y fechas no se confunden con precios', () => {
  const r = parseReceipt(['Fecha 11.12.26', 'Menu grupo 20 pax  1.250,00', 'TOTAL 1.250,00']);
  assert.equal(r.total, 1250);
  assert.deepEqual(r.items.map((i) => i.amount), [1250]);
});

test('rowsFromBoxes junta nombre y precio aunque vengan por separado', () => {
  const rows = rowsFromBoxes([
    { text: '7,50', x: 0.8, y: 0.301, w: 0.1, h: 0.02 },
    { text: '3 CAÑA', x: 0.1, y: 0.3, w: 0.3, h: 0.02 },
    { text: 'TOTAL', x: 0.1, y: 0.5, w: 0.2, h: 0.02 },
    { text: '1 RAC CALAMARES', x: 0.1, y: 0.33, w: 0.4, h: 0.02 },
    { text: '12,00', x: 0.8, y: 0.335, w: 0.1, h: 0.02 },
    { text: '19,50', x: 0.8, y: 0.502, w: 0.1, h: 0.02 },
  ]);
  assert.deepEqual(rows, ['3 CAÑA  7,50', '1 RAC CALAMARES  12,00', 'TOTAL  19,50']);
  const r = parseReceipt(rows);
  assert.equal(sum(r.items), r.total);
});

test('cleanName', () => {
  assert.equal(cleanName('CAF CORT'), 'Café cortado');
  assert.equal(cleanName('Coca-Cola Zero'), 'Coca-Cola Zero');
});

test('el reparto cuadra al céntimo', () => {
  const b = sampleBill();
  const r = calc(b);
  assert.equal(r.rows.reduce((a, x) => a + x.total, 0), r.total);
  assert.equal(r.sub, 8730);
  assert.equal(r.tipC, 437);
  // 10 € entre 3 → 3,34 / 3,33 / 3,33
  const e = blankBill();
  e.people.push({ id: uid(), name: 'C' });
  e.mode = 'equal';
  e.total = '10';
  const r2 = calc(e);
  assert.deepEqual(r2.rows.map((x) => x.total).sort(), [333, 333, 334]);
  assert.match(summary(b), /le debe .* a Javier/);
});

test('num y eur', () => {
  assert.equal(num('1.234,50'), 1234.5);
  assert.equal(num('12.5'), 12.5);
  assert.equal(num('12,50 €'), 12.5);
  assert.equal(eur(123456), '1.234,56 €');
  assert.equal(eur(-363), '-3,63 €');
});


test('redondeo: cada uno a 0,50 € y quien pagó absorbe la diferencia', () => {
  const b = sampleBill();
  const exact = calc(b);
  b.round = 50;
  const r = calc(b);
  assert.equal(r.total, exact.total);
  assert.equal(r.rows.reduce((a, x) => a + x.total, 0), r.total); // la suma sigue cuadrando
  r.rows.filter((x) => x.id !== b.payer).forEach((x) => assert.equal(x.total % 50, 0));
  assert.equal(roundTo(1234, 100), 1200);
  assert.equal(roundTo(1250, 100), 1300);
});

test('invitar: la parte del invitado la reparte el resto', () => {
  const b = blankBill();
  b.people = ['A', 'B', 'C', 'D'].map((name) => ({ id: uid(), name }));
  b.payer = b.people[0].id;
  b.mode = 'equal';
  b.total = '40';
  b.guests = [b.people[3].id];
  const r = calc(b);
  assert.equal(r.rows.find((x) => x.id === b.people[3].id)!.total, 0);
  assert.deepEqual(r.rows.slice(0, 3).map((x) => x.total).sort(), [1333, 1333, 1334]);
  assert.equal(r.rows.reduce((a, x) => a + x.total, 0), r.total);
  assert.equal(r.total, 4000);
});

test('quien ya pagó sale de la lista de deudas y hay mensaje por persona', () => {
  const b = sampleBill();
  const lucia = b.people[1].id;
  b.paid = [lucia];
  const txt = summary(b);
  assert.doesNotMatch(txt, /Lucía le debe/);
  assert.match(txt, /Ya han pagado: Lucía/);
  assert.match(personRequest(b, b.people[2].id), /Hola Marcos, lo tuyo de «Cena del viernes» son .* ¿Me haces un Bizum\?/);
});
