/* What the card and certificate makers share: companies, colours, fonts and drawing. */
import { showToast } from "./utils.js";

/* To offer another company, add a line here. */
export const COMPANIES = [{ name: "Chemsroot Pharmaceutical", logo: "assets/logo.jpg", website: "www.chemsroot.com" }];

// Part of the logo picture that holds the logo itself, without its frame.
const LOGO_CROP = { x: 150, y: 150, w: 725, h: 440 };

// Colours of chemsroot.com.
export const TEAL = "#00A59B", DARK = "#034F47", MINT = "#C9FBF0", INK = "#161922", GREY = "#4B5563";

export const SERIF = '"Playfair Display", Georgia, serif';
export const SANS = "Poppins, Arial, sans-serif";
const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;1,700&family=Poppins:wght@400;500;600&display=swap";

export const clean = (input) => input.value.trim().replace(/\s+/g, " ");

export function fillCompanies(select) {
  select.innerHTML = COMPANIES.map(({ name }) => `<option>${name}</option>`).join("");
}

// ── Fonts and logos, loaded when the page is first opened ──
let assets = null;
const logos = {};

async function loadFonts() {
  await new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONTS_URL;
    link.onload = link.onerror = resolve;
    document.head.append(link);
  });
  const fonts = [`700 90px ${SERIF}`, `italic 700 90px ${SERIF}`, `400 26px ${SANS}`, `500 26px ${SANS}`, `600 26px ${SANS}`];
  await Promise.allSettled(fonts.map((font) => document.fonts.load(font)));
}

export function loadAssets() {
  assets ??= Promise.allSettled([
    // Without the fonts, similar ones are used, so don't wait for them forever.
    Promise.race([loadFonts(), new Promise((resolve) => setTimeout(resolve, 5000))]),
    ...COMPANIES.map(async ({ name, logo }) => {
      const img = new Image();
      img.src = logo;
      await img.decode();
      logos[name] = img;
    }),
  ]);
  return assets;
}

// ── Drawing ────────────────────────────────────────────────
export function hexagon(ctx, x, y, r, { fill, stroke, width = 2 }) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i + Math.PI / 6;
    ctx.lineTo(x + r * Math.cos(angle), y + r * Math.sin(angle));
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/* Draws the company's logo centred on a point. */
export function drawLogo(ctx, company, x, y, height) {
  const logo = logos[company];
  if (!logo) return;
  const crop = LOGO_CROP;
  const width = (height * crop.w) / crop.h;
  ctx.globalCompositeOperation = "multiply"; // hides the logo's own white box
  ctx.drawImage(logo, crop.x, crop.y, crop.w, crop.h, x - width / 2, y - height / 2, width, height);
  ctx.globalCompositeOperation = "source-over";
}

/* Writes one line, made smaller if it is wider than `maxWidth`. */
export function writeLine(ctx, text, x, y, { size, font, style = "", color, maxWidth = 1160, spacing = 0 }) {
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillStyle = color;
  ctx.font = `${style} ${size}px ${font}`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth) ctx.font = `${style} ${Math.floor((size * maxWidth) / width)}px ${font}`;
  ctx.fillText(text, x, y);
  ctx.letterSpacing = "0px";
}

/* Splits text into lines that fit `maxWidth` in the current font. */
export function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  const push = () => {
    if (line) lines.push(line);
    line = "";
  };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (ctx.measureText(joined).width <= maxWidth) {
      line = joined;
      continue;
    }
    push();
    // A single word wider than the cell is split.
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > maxWidth) push();
      line += char;
    }
  }
  push();
  return lines;
}

/* Downloads a canvas as a .png or .jpg and tells the user how it went. */
export async function saveCanvas(canvas, fileName, doneMessage) {
  try {
    const type = fileName.endsWith(".png") ? "image/png" : "image/jpeg";
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.93));
    if (!blob) throw new Error("Could not create the image");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName.replace(/[\\/:*?"<>|]+/g, "-");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    showToast("success", doneMessage);
  } catch (error) {
    console.error("Download failed:", error);
    showToast("error", "Download failed", "Please try again.");
  }
}
