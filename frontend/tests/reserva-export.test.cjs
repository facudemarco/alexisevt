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

test('presenta pasajeros y datos del viaje sin exponer comisión ni vendedor', () => {
  const m = mockCanvas();
  global.document = {createElement: () => m.canvas, querySelector: () => ({complete:true,naturalWidth:213})};
  const canvas = helper.dibujarReserva(reserva(2));
  const content = m.texts.map(x => x.value).join(' ');
  assert.match(content, /Pasajero 1/); assert.match(content, /Pasajero 2/);
  assert.match(content, /Gastos: \$ 15.000/); assert.doesNotMatch(content, /comisi[oó]n|vendedor/i);
  assert.equal(m.logos.length, 1); assert.equal(canvas.width, 1240);
});

test('conserva cada pasajero y evita cortar texto al pasar de página', () => {
  const m = mockCanvas();
  global.document = {createElement: () => m.canvas, querySelector: () => null};
  const canvas = helper.dibujarReserva(reserva(40));
  const pageHeight = Math.floor(canvas.width * 842 / 595);
  assert.ok(canvas.height > pageHeight * 2);
  for (let i = 1; i <= 40; i++) assert.ok(m.texts.some(x => x.value === `${i}. Pasajero ${i}`));
  assert.ok(m.texts.some(x => x.value.includes('CONTINUACIÓN')));
  assert.ok(m.texts.every(x => x.y % pageHeight >= 20 && x.y % pageHeight <= pageHeight - 15));
});
