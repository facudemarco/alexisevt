const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync(require.resolve('../src/lib/reserva-export.ts'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText;
const helper = {};
new Function('exports', js)(helper);

function mockCanvas() {
  const texts = [], logos = [];
  const ctx = { font: '', fillStyle: '', fillRect() {}, beginPath() {}, roundRect() {}, fill() {}, save() {}, restore() {}, arc() {}, clip() {},
    fillText(value, x, y) { texts.push({value, x, y}); },
    measureText(value) { const size = Number(/(\d+)px/.exec(this.font)?.[1] || 23); return {width: value.length * size * 0.55}; },
    drawImage(...args) { logos.push(args); },
  };
  return { canvas: {width: 0, height: 0, getContext: () => ctx}, texts, logos };
}

const passenger = (i) => ({ nombre: `Pasajero ${i}`, documento: '12345678', nacimiento: '01/01/2000', telefono: '1234', ascenso: 'Lanús', habitacion: 'Doble' });
const reserva = (count) => ({ id: 125, estado: 'Aprobada', titular: 'Persona titular', destino: 'Mar del Plata', salida: '07/01/2027', regreso: '12/01/2027', duracion: '6 días, 5 noches', hotel: 'Hotel', regimen: 'Media pensión', transporte: '', moneda: '$', total: '360.000', conceptos: ['Gastos: $ 15.000'], pasajeros: Array.from({length:count}, (_, i) => passenger(i+1)) });

test('muestra el diseño solicitado, pagos y logo sin comisión ni vendedor', () => {
  const m = mockCanvas();
  global.document = {createElement: () => m.canvas, querySelector: () => ({complete:true,naturalWidth:213})};
  const data = { ...reserva(2), fechaReserva: '23/12/2026', adultos: 2, noches: '5', abonado: '$ 100.000', saldo: '$ 275.000', conceptos: ['Reserva: $ 360.000', 'Gastos: $ 15.000'] };
  const canvas = helper.dibujarReserva(data);
  const content = m.texts.map(x => x.value).join(' ');
  for (const esperado of ['CONFIRMACIÓN DE RESERVA', 'Persona titular', 'Mar del Plata', 'Servicios incluidos', 'Resumen de pagos', 'Gastos', '$ 15.000', 'Total abonado', '$ 100.000', 'SALDO PENDIENTE', '$ 275.000']) assert.ok(content.includes(esperado), esperado);
  assert.doesNotMatch(content, /comisi[oó]n|vendedor/i);
  assert.equal(m.logos.length, 1); assert.equal(canvas.width, 1240);
});

test('los conceptos extensos pasan de página sin perderse', () => {
  const m = mockCanvas();
  global.document = {createElement: () => m.canvas, querySelector: () => null};
  const data = { ...reserva(1), conceptos: Array.from({length:40}, (_, i) => `Concepto ${i+1}: $ 1.000`) };
  const canvas = helper.dibujarReserva(data);
  const pageHeight = Math.floor(canvas.width * 842 / 595);
  assert.ok(canvas.height > pageHeight);
  for (let i = 1; i <= 40; i++) assert.ok(m.texts.some(x => x.value === `Concepto ${i}`));
  assert.ok(m.texts.some(x => x.value.includes('Continuación')));
  assert.ok(m.texts.every(x => x.y % pageHeight >= 20 && x.y % pageHeight <= pageHeight - 15));
});

test('el saldo de pasajeros descuenta pagos, nunca la comisión', () => {
  const liq = { subtotal: '375000.00', total_pagos: '100000.00', comision_monto: 54000, items: [{descripcion: 'Reserva', precio: 360000, cant_pax: 1}, {descripcion: 'Gastos', precio: 15000, cant_pax: 1}] };
  const r = helper.resumenComprobante(360000, '$', liq, []);
  assert.equal(r.saldo, '$ 275.000');
  assert.equal(r.abonado, '$ 100.000');
  assert.deepEqual(r.conceptos, ['Reserva: $ 360.000', 'Gastos: $ 15.000']);
  assert.equal(helper.resumenComprobante(0, '$', null, []).saldo, 'A confirmar');
  const favor = helper.resumenComprobante(0, '$', {...liq, total_pagos: 400000}, []);
  assert.equal(favor.saldoAFavor, true); assert.equal(favor.saldo, '$ 25.000');
});

test('reservas sin aprobar no se presentan como confirmadas', () => {
  const m = mockCanvas();
  global.document = {createElement: () => m.canvas, querySelector: () => null};
  helper.dibujarReserva({ ...reserva(1), estado: 'Pendiente' });
  assert.ok(m.texts.some(x => x.value === 'DETALLE DE RESERVA'));
  assert.ok(m.texts.some(x => x.value.includes('Pendiente')));
});
