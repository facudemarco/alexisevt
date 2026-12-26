const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync(require.resolve('../src/lib/liquidacion.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const helper = { exports: {} };
new Function('exports', compiled.outputText)(helper.exports);
const { desglosarReserva } = helper.exports;

test('separa los adicionales nombrados sin duplicar el total ni su comisión', () => {
  const paquete = { precio_base: 345000, precio_adicional: 15000, adicionales_json: { adicionales_precio: [{ nombre: 'Gastos de reserva', valor: 15000, aplica_comision: false }] } };
  const result = desglosarReserva(360000, 1, 0, paquete);
  assert.equal(result.requiereRevision, false);
  assert.deepEqual(result.items.map(i => [i.descripcion, Number(i.precio), i.cant_pax, i.aplica_comision]), [
    ['Precio de la reserva', 345000, 1, true], ['Gastos de reserva', 15000, 1, false],
  ]);
});

test('calcula adicional solo en adultos y respeta el hotel seleccionado', () => {
  const paquete = { precio_base: 100, precio_adicional: 10, hotel_detalles: [{ hotel_id: 9, precio: 150 }], adicionales_json: { adicionales_precio: [{ nombre: 'Gastos', valor: 10, aplica_comision: false }] } };
  const { items, requiereRevision } = desglosarReserva(470, 2, 1, paquete, 9);
  assert.equal(requiereRevision, false);
  assert.equal(items.reduce((n, item) => n + Number(item.precio) * item.cant_pax, 0), 470);
  assert.equal(items[1].cant_pax, 2);
});

test('preserva un precio personalizado o adicional inconsistente y pide revisión', () => {
  const paquete = { precio_base: 100, precio_adicional: 10, adicionales_json: { adicionales_precio: [{ nombre: 'Gastos', valor: 10, aplica_comision: false }] } };
  for (const [precio, datos] of [[500, paquete], [220, { ...paquete, precio_adicional: 15 }]]) {
    const result = desglosarReserva(precio, 2, 0, datos);
    assert.equal(result.requiereRevision, true);
    assert.equal(result.items.reduce((n, item) => n + Number(item.precio) * item.cant_pax, 0), precio);
    assert.equal(result.items.length, 1);
  }
});

test('una reserva sin paquete conserva su importe sin inventar adicionales', () => {
  const result = desglosarReserva(100, 1, 2, null);
  assert.equal(result.requiereRevision, false);
  assert.equal(Math.round(result.items.reduce((n, item) => n + Number(item.precio) * item.cant_pax, 0) * 100), 10000);
});
