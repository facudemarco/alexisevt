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

// Una presentación específica para pasajeros evita incluir datos internos por accidente.
export function dibujarReserva(data: ReservaParaCompartir): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const width = 1240;
  const lines: { texto: string; color?: string; bold?: boolean; size?: number; gap?: number }[] = [
    { texto: `RESERVA #${data.id}`, bold: true, size: 38, color: "#1d5d8c", gap: 18 },
    { texto: `Estado: ${data.estado}` },
    { texto: `Titular: ${data.titular}` },
    { texto: `Destino: ${data.destino}`, bold: true, gap: 10 },
    { texto: `Salida: ${data.salida}   |   Regreso: ${data.regreso}` },
    { texto: `Duración: ${data.duracion}` },
    { texto: `Hotel: ${data.hotel}   |   Régimen: ${data.regimen}` },
    ...(data.transporte ? [{ texto: `Transporte: ${data.transporte}` }] : []),
    ...data.conceptos.map((texto) => ({ texto })),
    { texto: `Total: ${data.moneda} ${data.total}`, bold: true, size: 28, color: "#1d5d8c", gap: 18 },
    { texto: `PASAJEROS (${data.pasajeros.length})`, bold: true, size: 26, color: "#1d5d8c", gap: 12 },
    ...data.pasajeros.flatMap((p, i) => [
      { texto: `${i + 1}. ${p.nombre}`, bold: true },
      { texto: `Documento: ${p.documento}   |   Nacimiento: ${p.nacimiento}` },
      { texto: `Teléfono: ${p.telefono}   |   Ascenso: ${p.ascenso}` },
      ...(p.habitacion ? [{ texto: `Habitación: ${p.habitacion}` }] : []),
      { texto: "", gap: 10 },
    ]),
  ];
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo generar la imagen de la reserva");
  // Primero se mide con el mismo ancho usado para pintar, incluyendo texto largo.
  const rows: typeof lines = [];
  for (const line of lines) {
    ctx.font = `${line.bold ? "bold " : ""}${line.size || 23}px Arial`;
    let row = "";
    for (const word of line.texto.split(/\s+/)) {
      const next = row ? `${row} ${word}` : word;
      if (row && ctx.measureText(next).width > width - 120) {
        rows.push({ ...line, texto: row, gap: 0 });
        row = word;
      } else row = next;
    }
    rows.push({ ...line, texto: row });
  }
  const pageHeight = Math.floor(width * 842 / 595);
  let nextY = 70;
  const positions = rows.map((row) => {
    const size = row.size || 23;
    if (nextY % pageHeight > pageHeight - size * 1.6) nextY = Math.ceil(nextY / pageHeight) * pageHeight + 45;
    const y = nextY;
    nextY += size * 1.6 + (row.gap || 0);
    return y;
  });
  const height = nextY + 40;
  if (height > 30000) throw new Error("La reserva es demasiado extensa para generar una imagen");
  canvas.width = width;
  canvas.height = Math.ceil(height);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#1d5d8c";
  ctx.fillRect(0, 0, width, 14);
  for (const [index, row] of rows.entries()) {
    ctx.font = `${row.bold ? "bold " : ""}${row.size || 23}px Arial`;
    ctx.fillStyle = row.color || "#172334";
    ctx.fillText(row.texto, 60, positions[index]);
  }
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
