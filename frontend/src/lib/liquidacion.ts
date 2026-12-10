export interface AdicionalPrecio {
  nombre: string;
  valor: string | number;
  aplica_comision?: boolean;
}

export interface ItemSugerido {
  descripcion: string;
  precio: string;
  cant_pax: number;
  aplica_comision: boolean;
}

export function ajustarItemsAlTotal(items: ItemSugerido[], total: number): ItemSugerido[] {
  const sugerido = items.reduce((sum, item) => sum + Number(item.precio) * item.cant_pax, 0);
  return items.length && Math.abs(sugerido - total) < 0.01
    ? items
    : [{ descripcion: "Precio total de la reserva", precio: String(total), cant_pax: 1, aplica_comision: true }];
}

/** Divide el total pactado sin perder centavos. Los gastos se suman aparte. */
export function itemsPorPasajero(total: number, cantidad: number, gastoUnitario: number): ItemSugerido[] {
  const pax = Math.max(1, Math.trunc(cantidad) || 1);
  const centavos = Math.round((Number(total) || 0) * 100);
  const unitario = Math.floor(centavos / pax);
  const resto = centavos - unitario * pax;
  const items: ItemSugerido[] = [{
    descripcion: "Precio de la reserva",
    precio: (unitario / 100).toFixed(2),
    cant_pax: pax,
    aplica_comision: true,
  }];
  if (resto) items.push({ descripcion: "Ajuste de redondeo", precio: (resto / 100).toFixed(2), cant_pax: 1, aplica_comision: true });
  if (Number(gastoUnitario) > 0) items.push({ descripcion: "Gastos de reserva", precio: Number(gastoUnitario).toFixed(2), cant_pax: pax, aplica_comision: false });
  return items;
}

export function adicionalesLiquidacion(
  adicionales: AdicionalPrecio[] | undefined,
  precioAdicional: number,
  adultos: number,
) {
  if (adicionales?.length) {
    return adicionales.map((adicional) => ({
      descripcion: adicional.nombre || "Adicional",
      precio: String(Number(adicional.valor) || 0),
      cant_pax: adultos,
      aplica_comision: adicional.aplica_comision ?? true,
    }));
  }
  return Number(precioAdicional) > 0
    ? [{ descripcion: "Adicional", precio: String(precioAdicional), cant_pax: adultos, aplica_comision: true }]
    : [];
}

export function previewComision(input: string, persisted: number, base: number, subtotal: number, pagos: number) {
  const parsed = Number(input);
  const porcentaje = input.trim() && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : persisted;
  const comision = Math.round(Number(base) * porcentaje) / 100;
  return { comision, saldo: Number(subtotal) - comision - Number(pagos) };
}
