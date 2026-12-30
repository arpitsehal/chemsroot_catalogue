/* Certificate of appreciation: fill in the doctor's details, download as JPG. */
import { $ } from "./dom.js";
import { showToast } from "./utils.js";

/* To offer another company, add a line here. */
const COMPANIES = [{ name: "Chemsroot Pharmaceutical", logo: "assets/logo.jpg" }];

// Part of the logo picture that holds the logo itself, without its frame.
const LOGO_CROP = { x: 150, y: 150, w: 725, h: 440 };

const MESSAGE = [
  "for your unwavering support, trust, and invaluable contribution towards",
  "the continued success and growth of our company.",
  "We are honored to have your consistent guidance and encouragement",
  "on our journey.",
];

// Colours of chemsroot.com.
const TEAL = "#00A59B", DARK = "#034F47", MINT = "#C9FBF0", INK = "#161922", GREY = "#4B5563";

// A4 landscape. Everything is placed on this size, then drawn at SCALE for print.
const WIDTH = 1754, HEIGHT = 1240, SCALE = 2;
const SERIF = '"Playfair Display", Georgia, serif';
const SANS = "Poppins, Arial, sans-serif";
const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;1,700&family=Poppins:wght@400;500;600&display=swap";

const canvas = $("#certificate-canvas");
const companySelect = $("#certificate-company");
const doctorInput = $("#certificate-doctor");
const qualificationInput = $("#certificate-qualification");
const downloadBtn = $("#certificate-download");

const clean = (input) => input.value.trim().replace(/\s+/g, " ");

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

function loadAssets() {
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

// ── Template ───────────────────────────────────────────────
function hexagon(ctx, x, y, r, { fill, stroke, width = 2 }) {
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

// Hexagons for the top right corner; the bottom left has the same ones, turned round.
function drawCorner(ctx) {
  const r = 118;
  const stepX = r * Math.sqrt(3), stepY = r * 1.5;
  const at = (col, row) => [WIDTH - 40 - col * stepX - (row % 2 ? stepX / 2 : 0), 30 + row * stepY];
  const cell = (col, row, style, size = r - 7) => hexagon(ctx, ...at(col, row), size, style);

  cell(2, 0, { fill: MINT });
  cell(1, 0, { fill: TEAL });
  cell(0, 0, { fill: DARK });
  cell(0, 1, { fill: TEAL });
  cell(-1, 1, { fill: DARK });
  cell(0, 2, { fill: MINT });
  cell(0, 3, { stroke: TEAL }, 60);
  cell(0, 3, { fill: INK }, 26);
}

function drawBackground(ctx) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Faint honeycomb, as on the website banner.
  const r = 74, stepX = r * Math.sqrt(3), stepY = r * 1.5;
  for (let row = 0; row * stepY < HEIGHT + r; row++) {
    for (let x = row % 2 ? stepX / 2 : 0; x < WIDTH + r; x += stepX) {
      hexagon(ctx, x, row * stepY, r, { stroke: "rgba(0, 165, 155, 0.09)" });
    }
  }
  // Fade it behind the text.
  const fade = ctx.createRadialGradient(0, 0, 200, 0, 0, 700);
  fade.addColorStop(0, "rgba(255, 255, 255, 1)");
  fade.addColorStop(0.75, "rgba(255, 255, 255, 1)");
  fade.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.save();
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  ctx.scale(1.15, 1);
  ctx.fillStyle = fade;
  ctx.fillRect(-WIDTH, -HEIGHT, WIDTH * 2, HEIGHT * 2);
  ctx.restore();

  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 3;
  ctx.strokeRect(44, 44, WIDTH - 88, HEIGHT - 88);

  drawCorner(ctx);
  ctx.save();
  ctx.translate(WIDTH, HEIGHT);
  ctx.rotate(Math.PI);
  drawCorner(ctx);
  ctx.restore();
}

/* Writes one centred line, made smaller if it is wider than `maxWidth`. */
function writeLine(ctx, text, x, y, { size, font, style = "", color, maxWidth = 1160, spacing = 0 }) {
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillStyle = color;
  ctx.font = `${style} ${size}px ${font}`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth) ctx.font = `${style} ${Math.floor((size * maxWidth) / width)}px ${font}`;
  ctx.fillText(text, x, y);
  ctx.letterSpacing = "0px";
}

function draw() {
  const company = companySelect.value;
  const doctor = clean(doctorInput);
  const qualification = clean(qualificationInput);
  const middle = WIDTH / 2;

  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  drawBackground(ctx);

  const logo = logos[company];
  if (logo) {
    const { x, y, w, h } = LOGO_CROP;
    const height = 172, width = (height * w) / h;
    ctx.globalCompositeOperation = "multiply"; // hides the logo's own white box
    ctx.drawImage(logo, x, y, w, h, middle - width / 2, 84, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  const small = { size: 27, font: SANS, style: "400", color: GREY };
  writeLine(ctx, "CERTIFICATE", middle, 388, { size: 104, font: SERIF, style: "700", color: INK, spacing: 6 });
  writeLine(ctx, "OF APPRECIATION", middle, 450, { size: 36, font: SANS, style: "600", color: TEAL, spacing: 12 });
  writeLine(ctx, "Presented with gratitude by", middle, 528, small);
  writeLine(ctx, company, middle, 584, { size: 42, font: SERIF, style: "700", color: TEAL });
  writeLine(ctx, "This is to acknowledge and appreciate", middle, 644, small);

  writeLine(ctx, doctor || "Doctor's Name", middle, 748, {
    size: 82, font: SERIF, style: "italic 700", color: doctor ? DARK : "#B6C2C0", maxWidth: 1080,
  });
  ctx.fillStyle = TEAL;
  ctx.fillRect(middle - 330, 784, 660, 3);
  hexagon(ctx, middle, 785.5, 11, { fill: TEAL });
  if (qualification) {
    writeLine(ctx, qualification, middle, 838, { size: 31, font: SANS, style: "500", color: INK, maxWidth: 1080 });
  }

  // Without a qualification the message moves up to close the gap.
  const message = qualification ? 908 : 866;
  MESSAGE.forEach((line, i) => writeLine(ctx, line, middle, message + i * 43, small));

  canvas.setAttribute("aria-label", `Certificate preview${doctor ? ` for ${doctor}` : ""}`);
}

/* Call when the page opens. */
export async function openCertificate() {
  await loadAssets();
  draw();
}

async function downloadCertificate(e) {
  e.preventDefault();
  const doctor = clean(doctorInput);
  if (!doctor) {
    doctorInput.focus();
    return;
  }
  downloadBtn.disabled = true;
  try {
    await openCertificate();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.93));
    if (!blob) throw new Error("Could not create the image");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `Certificate - ${doctor.replace(/[\\/:*?"<>|]+/g, "-")}.jpg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    showToast("success", "Certificate downloaded");
  } catch (error) {
    console.error("Certificate download failed:", error);
    showToast("error", "Download failed", "Please try again.");
  } finally {
    downloadBtn.disabled = !clean(doctorInput);
  }
}

export function initCertificate() {
  companySelect.innerHTML = COMPANIES.map(({ name }) => `<option>${name}</option>`).join("");
  $("#certificate-form").addEventListener("input", () => {
    downloadBtn.disabled = !clean(doctorInput);
    openCertificate();
  });
  $("#certificate-form").addEventListener("submit", downloadCertificate);
}
