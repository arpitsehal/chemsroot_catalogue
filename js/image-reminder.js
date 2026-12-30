/* Image reminder card: product photos with their MRP and name. */
import { wrapText } from "./brand.js";
import { esc, initCardMaker } from "./card-maker.js?v=1.2";

const cellHTML = (item) => `
        <div class="reminder-mrp" contenteditable="true" role="textbox" aria-label="MRP" data-field="mrp">${esc(item.mrp)}</div>
        <img class="reminder-photo" src="${esc(item.image)}" alt="" />
        <div class="reminder-name" contenteditable="true" role="textbox" aria-label="Medicine name" data-field="name">${esc(item.name)}</div>`;

// A canvas with photos from another site can only be saved if they are
// fetched first. "reload" skips the copy cached by the <img> tag, which may
// lack the headers that let us read it.
const photos = new Map();
function loadPhoto(src) {
  if (!photos.has(src)) {
    const loading = (async () => {
      const res = await fetch(src, { cache: "reload", signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${src}`);
      const img = new Image();
      img.src = URL.createObjectURL(await res.blob());
      await img.decode();
      return img;
    })();
    loading.catch(() => photos.delete(src)); // try again next time
    photos.set(src, loading);
  }
  return photos.get(src);
}

async function drawCard(list) {
  const WIDTH = 1600, MARGIN = 40, GAP = 24, PAD = 28, PHOTO = 500, BADGE = 60;
  const MRP_FONT = "700 32px Inter, sans-serif", NAME_FONT = "800 42px Inter, sans-serif", NAME_LINE = 52;
  const cellWidth = (WIDTH - MARGIN * 2 - GAP) / 2;
  const inner = cellWidth - PAD * 2;
  const [images] = await Promise.all([
    Promise.all(list.map((item) => loadPhoto(item.image))),
    ...[MRP_FONT, NAME_FONT].map((font) => document.fonts.load(font).catch(() => {})),
  ]);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = NAME_FONT;
  const cells = list.map((item, i) => ({ mrp: item.mrp, photo: images[i], name: wrapText(ctx, item.name, inner) }));
  const rows = [];
  for (let i = 0; i < cells.length; i += 2) {
    const row = cells.slice(i, i + 2);
    const lines = Math.max(...row.map((c) => c.name.length));
    rows.push({ row, height: PAD * 2 + BADGE + 20 + PHOTO + (lines ? 18 + lines * NAME_LINE : 0) });
  }

  canvas.width = WIDTH;
  canvas.height = MARGIN * 2 + GAP * (rows.length - 1) + rows.reduce((sum, r) => sum + r.height, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let top = MARGIN;
  rows.forEach(({ row, height }) => {
    row.forEach((cell, i) => {
      // A medicine alone on its row sits in the middle.
      const left = row.length === 1 ? (WIDTH - cellWidth) / 2 : MARGIN + i * (cellWidth + GAP);
      const middle = left + cellWidth / 2;
      ctx.strokeStyle = "#D7DEE7";
      ctx.lineWidth = 2;
      ctx.strokeRect(left, top, cellWidth, height);

      if (cell.mrp) {
        ctx.font = MRP_FONT;
        const width = Math.min(ctx.measureText(cell.mrp).width + 56, inner);
        ctx.fillStyle = "#008075";
        ctx.beginPath();
        ctx.roundRect(middle - width / 2, top + PAD, width, BADGE, BADGE / 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillText(cell.mrp, middle, top + PAD + BADGE / 2 + 2, width - 40);
      }

      const { photo } = cell;
      const scale = Math.min(inner / photo.naturalWidth, PHOTO / photo.naturalHeight);
      const w = photo.naturalWidth * scale, h = photo.naturalHeight * scale;
      const photoTop = top + PAD + BADGE + 20;
      ctx.drawImage(photo, middle - w / 2, photoTop + (PHOTO - h) / 2, w, h);

      ctx.font = NAME_FONT;
      ctx.fillStyle = "#0F172A";
      cell.name.forEach((line, n) => ctx.fillText(line, middle, photoTop + PHOTO + 18 + NAME_LINE * (n + 0.5)));
    });
    top += height + GAP;
  });
  return canvas;
}

export function initImageReminderCard() {
  initCardMaker({
    prefix: "image-reminder",
    sizes: [2, 4, 6, 8, 10, 12, 14, 16],
    toItem: (p) => {
      loadPhoto(p.image).catch(() => {}); // get a head start on the download
      return { image: p.image, mrp: p.price > 0 ? `MRP ₹${p.price.toFixed(2).replace(".00", "")}` : "" };
    },
    cellHTML,
    draw: drawCard,
    fileName: "Image reminder card.jpg",
  });
}
