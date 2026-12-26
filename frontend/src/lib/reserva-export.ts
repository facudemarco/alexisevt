export interface ReservaParaCompartir {
  id: number;
  estado: string;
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

let logo: HTMLImageElement | undefined;

/** Precarga el logo de la propia web antes de que el usuario pulse copiar. */
export function prepararLogoReserva(): void {
  if (logo || typeof window === "undefined") return;
  logo = new Image();
  logo.src = "/resources/logo.png";
}

// Comprobante de pasajeros: deliberadamente no incluye comisión ni datos del vendedor.
export function dibujarReserva(data: ReservaParaCompartir): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo generar la imagen de la reserva");
  const width = 1240;
  const pageHeight = Math.floor(width * 842 / 595);
  const margin = 76;
  const contentWidth = width - margin * 2;
  const ink = "#12223a";
  const blue = "#1d5d8c";
  const muted = "#617287";
  const operations: (() => void)[] = [];
  let y = 0;
  let page = 0;
  let maxY = 0;

  const font = (size: number, bold = false) => `${bold ? "700" : "400"} ${size}px Arial, sans-serif`;
  const rect = (x: number, top: number, w: number, h: number, color: string, radius = 0) => {
    operations.push(() => {
      ctx.fillStyle = color;
      if (radius) { ctx.beginPath(); ctx.roundRect(x, top, w, h, radius); ctx.fill(); }
      else ctx.fillRect(x, top, w, h);
    });
  };
  const text = (value: string, x: number, baseline: number, size = 24, color = ink, bold = false) => {
    operations.push(() => { ctx.fillStyle = color; ctx.font = font(size, bold); ctx.fillText(value, x, baseline); });
  };
  const wrap = (value: string, maxWidth: number, size: number, bold = false): string[] => {
    ctx.font = font(size, bold);
    const result: string[] = [];
    let line = "";
    for (const word of String(value || "—").split(/\s+/)) {
      // Parte palabras más anchas que una línea, por ejemplo correos o códigos extensos.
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
  const pageHeader = (index: number) => {
    const top = index * pageHeight;
    rect(0, top, width, index ? 108 : 272, blue);
    rect(0, top + (index ? 108 : 272), width, 8, "#b7dff0");
    if (index) {
      text("ALEXIS EVT", margin, top + 52, 25, "#ffffff", true);
      text(`RESERVA #${data.id}  ·  CONTINUACIÓN`, margin, top + 86, 19, "#d5eaf5", true);
      return;
    }
    text("ALEXIS EVT", margin, top + 62, 28, "#ffffff", true);
    text("VIAJES Y TURISMO", margin, top + 91, 16, "#cde6f2", true);
    text("Tu reserva de viaje", margin, top + 157, 40, "#ffffff", true);
    text(`COMPROBANTE DE RESERVA  ·  #${data.id}`, margin, top + 208, 19, "#d5eaf5", true);
    const src = logo?.complete && logo.naturalWidth ? logo : document.querySelector<HTMLImageElement>('img[alt="Logo"]');
    if (src?.complete && src.naturalWidth) operations.push(() => {
      ctx.save(); ctx.beginPath(); ctx.arc(width - margin - 76, top + 133, 72, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.clip();
      ctx.drawImage(src, width - margin - 143, top + 66, 134, 134); ctx.restore();
    });
  };
  pageHeader(0);
  y = 320;
  const ensure = (height: number) => {
    if (height > pageHeight - 210) throw new Error("Un dato de la reserva es demasiado largo para el comprobante");
    if (y + height > (page + 1) * pageHeight - 55) { page++; pageHeader(page); y = page * pageHeight + 150; }
  };
  const title = (label: string) => {
    ensure(180);
    text(label.toUpperCase(), margin, y + 23, 19, blue, true);
    rect(margin, y + 38, contentWidth, 2, "#dce8ee");
    y += 62;
  };
  const field = (label: string, value: string) => {
    const rows = wrap(value, contentWidth - 44, 25, true);
    const h = 64 + rows.length * 34;
    ensure(h + 12);
    rect(margin, y, contentWidth, h, "#f3f8fb", 14);
    text(label.toUpperCase(), margin + 22, y + 28, 15, muted, true);
    rows.forEach((line, i) => text(line, margin + 22, y + 61 + i * 34, 25, ink, true));
    y += h + 12;
  };
  const simple = (label: string, value: string) => {
    const rows = wrap(label ? `${label}: ${value}` : value, contentWidth - 34, 22);
    const h = rows.length * 32 + 10;
    ensure(h);
    rows.forEach((line, i) => text(line, margin + 16, y + 24 + i * 32, 22));
    y += h;
  };
  title("Datos de la reserva");
  field("Titular", data.titular);
  field("Destino", data.destino);
  simple("Estado", data.estado);
  simple("Salida", data.salida);
  simple("Regreso", data.regreso);
  simple("Duración", data.duracion);
  simple("Hotel", data.hotel);
  simple("Régimen", data.regimen);
  if (data.transporte) simple("Transporte", data.transporte);
  y += 25;
  title("Detalle del viaje");
  for (const concepto of data.conceptos) simple("", concepto);
  const totalRows = wrap(`${data.moneda} ${data.total}`, contentWidth - 46, 32, true);
  ensure(84 + totalRows.length * 40);
  rect(margin, y, contentWidth, 72 + totalRows.length * 40, "#eaf5fa", 14);
  text("TOTAL DE LA RESERVA", margin + 22, y + 31, 17, blue, true);
  totalRows.forEach((line, i) => text(line, margin + 22, y + 72 + i * 40, 32, blue, true));
  y += 100 + totalRows.length * 40;
  title(`Pasajeros (${data.pasajeros.length})`);
  if (!data.pasajeros.length) simple("Pasajeros", "Sin datos cargados");
  for (const [index, p] of data.pasajeros.entries()) {
    const names = wrap(`${index + 1}. ${p.nombre}`, contentWidth - 44, 25, true);
    const details = [
      ...wrap(`Documento: ${p.documento}  ·  Nacimiento: ${p.nacimiento}`, contentWidth - 44, 21),
      ...wrap(`Teléfono: ${p.telefono}  ·  Ascenso: ${p.ascenso}`, contentWidth - 44, 21),
      ...(p.habitacion ? wrap(`Habitación: ${p.habitacion}`, contentWidth - 44, 21) : []),
    ];
    const h = 40 + names.length * 34 + details.length * 31;
    ensure(h + 14);
    rect(margin, y, contentWidth, h, "#f3f8fb", 14);
    names.forEach((line, i) => text(line, margin + 22, y + 36 + i * 34, 25, ink, true));
    details.forEach((line, i) => text(line, margin + 22, y + 36 + names.length * 34 + i * 31, 21, muted));
    y += h + 14;
  }
  ensure(105);
  y += 32;
  rect(margin, y, contentWidth, 2, "#dce8ee");
  text("Gracias por viajar con Alexis EVT", margin, y + 39, 22, blue, true);
  text("Comprobante de reserva", margin, y + 68, 17, muted);
  maxY = y + 100;
  if (maxY > 30000) throw new Error("La reserva es demasiado extensa para generar una imagen");
  canvas.width = width;
  canvas.height = Math.ceil(maxY);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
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

