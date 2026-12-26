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

/** Divide el total pactado sin perder centavos. Los gastos se cargan manualmente. */
export function itemsPorPasajero(total: number, cantidad: number): ItemSugerido[] {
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

/** Desglosa solo si el precio guardado coincide con el cálculo vigente del paquete. */
export function desglosarReserva(
  total: number,
  adultos: number,
  menores: number,
  paquete?: { precio_base: number; precio_adicional?: number; adicionales_json?: { adicionales_precio?: AdicionalPrecio[] } | null; hotel_detalles?: { hotel_id: number; precio?: number | null }[] } | null,
  hotelId?: number | null,
): { items: ItemSugerido[]; requiereRevision: boolean } {
  const pax = Math.max(1, (adultos || 0) + (menores || 0));
  const fallback = () => ({ items: itemsPorPasajero(total, pax), requiereRevision: !!paquete });
  if (!paquete) return { items: itemsPorPasajero(total, pax), requiereRevision: false };
  const adicionales = adicionalesLiquidacion(paquete.adicionales_json?.adicionales_precio, Number(paquete.precio_adicional || 0), adultos);
  const sumaUnitarios = adicionales.reduce((n, item) => n + Math.round(Number(item.precio) * 100), 0);
  if (sumaUnitarios !== Math.round(Number(paquete.precio_adicional || 0) * 100) || adicionales.some((item) => Number(item.precio) < 0)) return fallback();
  const adicionalCentavos = sumaUnitarios * adultos;
  const totalCentavos = Math.round(Number(total) * 100);
  const baseCentavos = totalCentavos - adicionalCentavos;
  const hotel = paquete.hotel_detalles?.find((h) => h.hotel_id === hotelId);
  const bases = [Number(paquete.precio_base), Number(hotel?.precio || 0)].filter((value) => value > 0);
  if (baseCentavos < 0 || !bases.some((value) => Math.round(value * 100) * pax === baseCentavos)) return fallback();
  return { items: [...itemsPorPasajero(baseCentavos / 100, pax), ...adicionales.filter((item) => Number(item.precio) > 0 && item.cant_pax > 0)], requiereRevision: false };
}

export function previewComision(input: string, persisted: number, base: number, subtotal: number, pagos: number) {
  const parsed = Number(input);
  const porcentaje = input.trim() && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : persisted;
  const comision = Math.round(Number(base) * porcentaje) / 100;
  return { comision, saldo: Number(subtotal) - comision - Number(pagos) };
}
