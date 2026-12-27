export interface ReservaParaCompartir {
  id: number;
  estado: string;
  fechaReserva?: string;
  adultos?: number;
  menores?: number;
  noches?: string;
  abonado?: string | null;
  saldo?: string | null;
  saldoAFavor?: boolean;
  titular: string;
  destino: string;
  salida: string;
  regreso: string;
  duracion: string;
  hotel: string;
  regimen: string;
  transporte: string;
  moneda: string;
  total: string;
  conceptos: string[];
  pasajeros: { nombre: string; documento: string; nacimiento: string; telefono: string; ascenso: string; habitacion: string }[];
}

export interface LiquidacionParaComprobante {
  subtotal: number | string;
  total_pagos: number | string;
  items: { descripcion: string; precio: number | string; cant_pax: number }[];
}

/** El pasajero debe el subtotal de los conceptos menos sus pagos, sin descontar la comisión. */
export function resumenComprobante(
  totalReserva: number,
  moneda: string,
  liq: LiquidacionParaComprobante | null,
  conceptosReserva: { descripcion: string; precio: string; cant_pax: number }[],
) {
  const money = (value: number) => `${moneda} ${value.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
  const subtotal = liq ? Number(liq.subtotal) : Number(totalReserva || 0);
  const pagado = liq ? Number(liq.total_pagos) : 0;
  const saldoCentavos = Math.round(subtotal * 100) - Math.round(pagado * 100);
  const tienePrecio = !!liq || subtotal !== 0;
  const items = liq ? liq.items : conceptosReserva.length > 1 ? conceptosReserva : [];
  return {
    abonado: money(pagado),
    saldo: tienePrecio ? money(Math.abs(saldoCentavos) / 100) : "A confirmar",
    saldoAFavor: saldoCentavos < 0,
    total: tienePrecio ? subtotal.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : "A confirmar",
    conceptos: items.map((item) => `${item.descripcion}: ${money(Number(item.precio) * Number(item.cant_pax))}`),
  };
}

let logo: HTMLImageElement | undefined;

/** Precarga el logo de la propia web antes de que el usuario pulse copiar. */
export function prepararLogoReserva(): void {
  if (logo || typeof window === "undefined") return;
  logo = new Image();
  logo.src = "/resources/logo.png";
}

// Comprobante destinado al pasajero. No contiene información de comisión.
export function dibujarReserva(data: ReservaParaCompartir): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo generar la imagen de la reserva");
  const width = 1240;
  const pageHeight = Math.floor(width * 842 / 595);
  const margin = 62;
  const contentWidth = width - margin * 2;
  const blue = "#276f9d";
  const ink = "#1b2633";
  const muted = "#78838b";
  const operations: (() => void)[] = [];
  let y = 0;
  let page = 0;
  const font = (size: number, bold = false) => `${bold ? "700" : "400"} ${size}px Arial, sans-serif`;
  const rect = (x: number, top: number, w: number, h: number, color: string, radius = 0) => operations.push(() => {
    ctx.fillStyle = color;
    if (radius) { ctx.beginPath(); ctx.roundRect(x, top, w, h, radius); ctx.fill(); }
    else ctx.fillRect(x, top, w, h);
  });
  const text = (value: string, x: number, baseline: number, size: number, color = ink, bold = false, align: CanvasTextAlign = "left") => operations.push(() => {
    ctx.fillStyle = color; ctx.font = font(size, bold); ctx.textAlign = align; ctx.fillText(value, x, baseline); ctx.textAlign = "left";
  });
  const wrap = (value: string, maxWidth: number, size: number, bold = false): string[] => {
    ctx.font = font(size, bold);
    const result: string[] = [];
    let line = "";
    for (const word of String(value || "—").split(/\s+/)) {
      let part = "";
      for (const char of Array.from(word)) {
        if (part && ctx.measureText(part + char).width > maxWidth) { if (line) { result.push(line); line = ""; } result.push(part); part = char; }
        else part += char;
      }
      const next = line ? `${line} ${part}` : part;
      if (line && ctx.measureText(next).width > maxWidth) { result.push(line); line = part; }
      else line = next;
    }
    if (line) result.push(line);
    return result.length ? result : ["—"];
  };
  const header = (continuation = false) => {
    const top = page * pageHeight;
    const heading = data.estado === "Aprobada" ? "CONFIRMACIÓN DE RESERVA" : "DETALLE DE RESERVA";
    text(heading, margin, top + 86, 40, blue, true);
    text(`Reserva N.º ${data.id}${data.fechaReserva ? `  ·  ${data.fechaReserva}` : ""}${data.estado !== "Aprobada" ? `  ·  ${data.estado}` : ""}${continuation ? "  ·  Continuación" : ""}`, margin, top + 142, 25, muted, true);
    const src = logo?.complete && logo.naturalWidth ? logo : document.querySelector<HTMLImageElement>('img[alt="Logo"]');
    if (src?.complete && src.naturalWidth) operations.push(() => ctx.drawImage(src, width - margin - 130, top + 40, 125, 125));
    rect(margin, top + 195, contentWidth, 2, "#e4e9ec");
    y = top + 255;
  };
  header();
  const ensure = (height: number) => {
    if (height > pageHeight - 340) throw new Error("Un dato de la reserva es demasiado largo para el comprobante");
    if (y + height > (page + 1) * pageHeight - 70) { page++; header(true); }
  };
  const labelValue = (label: string, value: string, size = 31, color = ink) => {
    const lines = wrap(value, contentWidth, size, true);
    ensure(40 + lines.length * (size + 10));
    text(label, margin, y, 23, muted);
    y += 43;
    for (const line of lines) { text(line, margin, y, size, color, true); y += size + 10; }
    y += 16;
  };
  const separator = () => { ensure(40); rect(margin, y, contentWidth, 2, "#e4e9ec"); y += 68; };
  const section = (name: string) => { ensure(130); text(name, margin, y, 32, blue, true); y += 61; };
  const detailLine = (name: string, value: string, showValue = true, service = false) => {
    const left = wrap(name, contentWidth * .58, 27);
    const right = showValue ? wrap(value, contentWidth * .37, 27, !service) : [];
    const count = Math.max(left.length, right.length);
    ensure(count * 38 + 20);
    left.forEach((line, i) => text(line, margin, y + i * 38, 27));
    right.forEach((line, i) => text(line, width - margin, y + i * 38, 27, service ? muted : ink, !service, "right"));
    y += count * 38 + 18;
  };
  labelValue("Pasajero titular", data.titular);
  const cantidades = [data.adultos ? `${data.adultos} ${data.adultos === 1 ? "adulto" : "adultos"}` : "", data.menores ? `${data.menores} ${data.menores === 1 ? "menor" : "menores"}` : ""].filter(Boolean).join(" · ");
  labelValue(`Destino${cantidades ? ` · ${cantidades}` : ""}`, data.destino, 42, blue);
  ensure(130);
  text("Salida", margin, y, 23, muted);
  text("Regreso", margin + contentWidth / 2, y, 23, muted);
  y += 44;
  text(data.salida, margin, y, 31, ink, true);
  text(data.regreso, margin + contentWidth / 2, y, 31, ink, true);
  y += 58;
  separator();
  section("Servicios incluidos");
  const servicios: { nombre: string; detalle: string }[] = [];
  if (data.transporte) servicios.push({ nombre: data.transporte, detalle: "" });
  if (data.hotel && data.hotel !== "—") servicios.push({ nombre: data.hotel, detalle: [data.noches && data.noches !== "—" ? `${data.noches} ${data.noches === "1" ? "noche" : "noches"}` : "", data.regimen && data.regimen !== "—" ? data.regimen : ""].filter(Boolean).join(" · ") });
  if (!servicios.length) detailLine("Sin servicios informados", "", false);
  for (const servicio of servicios) detailLine(servicio.nombre, servicio.detalle, !!servicio.detalle, true);
  y += 5;
  separator();
  section("Resumen de pagos");
  if (data.conceptos.length) {
    for (const concepto of data.conceptos) {
      const idx = concepto.lastIndexOf(": ");
      detailLine(idx < 0 ? concepto : concepto.slice(0, idx), idx < 0 ? "" : concepto.slice(idx + 2), idx >= 0);
    }
  } else detailLine("Importe de la reserva", data.total === "A confirmar" ? data.total : `${data.moneda} ${data.total}`);
  detailLine("Total abonado", data.abonado ?? "A confirmar");
  const saldo = data.saldo ?? "A confirmar";
  const saldoLines = wrap(saldo, contentWidth - 50, 42, true);
  const saldoHeight = Math.max(110, 50 + saldoLines.length * 50);
  ensure(saldoHeight + 40);
  rect(margin, y, contentWidth, saldoHeight, blue, 10);
  const saldoLabel = data.saldoAFavor ? "SALDO A FAVOR" : "SALDO PENDIENTE";
  ctx.font = font(42, true);
  if (saldoLines.length === 1 && ctx.measureText(saldo).width < contentWidth - 390) {
    text(saldoLabel, margin + 27, y + saldoHeight / 2 + 10, 27, "#ffffff", true);
    text(saldo, width - margin - 27, y + saldoHeight / 2 + 14, 42, "#ffffff", true, "right");
  } else {
    text(saldoLabel, margin + 27, y + 37, 22, "#ffffff", true);
    saldoLines.forEach((line, i) => text(line, margin + 27, y + 82 + i * 50, 36, "#ffffff", true));
  }
  y += saldoHeight + 65;
  ensure(60);
  text("Este documento no reemplaza los vouchers de viaje.", width / 2, y, 22, muted, false, "center");
  y += 60;
  if (y > 30000) throw new Error("La reserva es demasiado extensa para generar una imagen");
  canvas.width = width;
  canvas.height = Math.ceil(y);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  operations.forEach((draw) => draw());
  return canvas;
}

function blobCanvas(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("No se pudo generar el archivo")), type, 0.92));
}

export function copiarReserva(canvas: HTMLCanvasElement): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("Este navegador no permite copiar imágenes. Probá con otro navegador o descargá el PDF.");
  return navigator.clipboard.write([new ClipboardItem({ "image/png": blobCanvas(canvas, "image/png") })]);
}

// Cada página A4 contiene una porción JPEG del comprobante, sin depender del diálogo de impresión.
export async function descargarReservaPDF(canvas: HTMLCanvasElement, id: number): Promise<void> {
  const pageHeight = Math.floor(canvas.width * 842 / 595);
  const pages: Uint8Array[] = [];
  for (let y = 0; y < canvas.height; y += pageHeight) {
    const fragment = document.createElement("canvas");
    fragment.width = canvas.width;
    fragment.height = Math.min(pageHeight, canvas.height - y);
    const context = fragment.getContext("2d");
    if (!context) throw new Error("No se pudo generar el PDF");
    context.drawImage(canvas, 0, y, canvas.width, fragment.height, 0, 0, canvas.width, fragment.height);
    pages.push(new Uint8Array(await (await blobCanvas(fragment, "image/jpeg")).arrayBuffer()));
  }
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [0];
  let position = 0;
  const add = (value: string | Uint8Array) => { const bytes = typeof value === "string" ? enc.encode(value) : value; parts.push(bytes); position += bytes.length; };
  const object = (n: number, content: string | Uint8Array) => { offsets[n] = position; add(`${n} 0 obj\n`); add(content); add("\nendobj\n"); };
  add("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  for (let i = 0; i < pages.length; i++) {
    const h = Math.min(pageHeight, canvas.height - i * pageHeight);
    const imageHeight = h * 595 / canvas.width;
    const stream = `q\n595 0 0 ${imageHeight.toFixed(2)} 0 ${(842 - imageHeight).toFixed(2)} cm\n/Im0 Do\nQ`;
    object(3 + i * 3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${5 + i * 3} 0 R >> >> /Contents ${4 + i * 3} 0 R >>`);
    object(4 + i * 3, `<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}\nendstream`);
    offsets[5 + i * 3] = position;
    add(`${5 + i * 3} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pages[i].length} >>\nstream\n`);
    add(pages[i]);
    add("\nendstream\nendobj\n");
  }
  const xref = position;
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) add(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const url = URL.createObjectURL(new Blob(parts as BlobPart[], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `reserva-${id}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

