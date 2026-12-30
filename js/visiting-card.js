/* Visiting card: fill in a name and mobile number, download as JPG. */
import { $ } from "./dom.js";
import { COMPANIES, TEAL, DARK, MINT, INK, SERIF, SANS, clean, fillCompanies, loadAssets, hexagon, drawLogo, writeLine, saveCanvas } from "./brand.js";

// 3.5 x 2 inches. Everything is placed on this size, then drawn at SCALE for print.
const WIDTH = 1050, HEIGHT = 600, SCALE = 2;

const canvas = $("#visiting-canvas");
const companySelect = $("#visiting-company");
const nameInput = $("#visiting-name");
const mobileInput = $("#visiting-mobile");
const downloadBtn = $("#visiting-download");

const isReady = () => clean(nameInput) !== "" && mobileInput.value.length === 10;

// Icons on a 24 x 24 grid.
const PHONE = new Path2D(
  "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"
);
const GLOBE = new Path2D("M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2c5.5 6 5.5 14 0 20M12 2c-5.5 6-5.5 14 0 20");

function drawContact(ctx, icon, y, text, color) {
  hexagon(ctx, 540, y, 27, { fill: TEAL });
  ctx.save();
  ctx.translate(540 - 12, y - 12);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.stroke(icon);
  ctx.restore();
  writeLine(ctx, text, 584, y + 10, { size: 29, font: SANS, style: "500", color, maxWidth: 400 });
}

function drawBackground(ctx) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Faint honeycomb on the left, fading out before the text.
  const small = 44, stepX = small * Math.sqrt(3), stepY = small * 1.5;
  for (let row = 0; row * stepY < HEIGHT + small; row++) {
    for (let x = row % 2 ? stepX / 2 : 0; x < 520; x += stepX) {
      hexagon(ctx, x, row * stepY, small, { stroke: `rgba(0, 165, 155, ${0.16 * (1 - x / 520)})` });
    }
  }

  // Corner hexagons, the same in both corners.
  const corner = () => {
    const r = 62, w = r * Math.sqrt(3), h = r * 1.5;
    const cell = (col, row, style, size = r - 4) =>
      hexagon(ctx, WIDTH - 10 - col * w - (row % 2 ? w / 2 : 0), 6 + row * h, size, style);
    cell(0, 0, { fill: DARK });
    cell(1, 0, { fill: TEAL });
    cell(2, 0, { fill: MINT });
    cell(0, 1, { fill: TEAL });
    cell(-1, 1, { fill: MINT });
  };
  corner();
  ctx.save();
  ctx.translate(WIDTH, HEIGHT);
  ctx.rotate(Math.PI);
  corner();
  ctx.restore();

  // Band and big hexagon that hold the logo.
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 212, 250, 176);
  hexagon(ctx, 262, 300, 214, { fill: TEAL });
  hexagon(ctx, 262, 300, 196, { fill: "#fff" });
}

function draw() {
  const company = COMPANIES.find(({ name }) => name === companySelect.value);
  const name = clean(nameInput);
  const mobile = mobileInput.value;

  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  drawBackground(ctx);
  drawLogo(ctx, company.name, 262, 300, 174);

  writeLine(ctx, name || "Your Name", 514, 262, {
    size: 56, font: SERIF, style: "700", color: name ? INK : "#B6C2C0", maxWidth: 480,
  });
  ctx.fillStyle = TEAL;
  ctx.fillRect(514, 286, 120, 6);
  drawContact(ctx, PHONE, 346, `+91-${mobile || "0000000000"}`, mobile ? INK : "#B6C2C0");
  drawContact(ctx, GLOBE, 416, company.website, INK);

  ctx.textAlign = "right";
  writeLine(ctx, company.name, WIDTH - 44, HEIGHT - 44, { size: 25, font: SANS, style: "600", color: DARK, maxWidth: 480 });

  canvas.setAttribute("aria-label", `Visiting card preview${name ? ` for ${name}` : ""}`);
}

/* Call when the page opens. */
export async function openVisitingCard() {
  await loadAssets();
  draw();
}

async function downloadCard(e) {
  e.preventDefault();
  if (!isReady()) return;
  downloadBtn.disabled = true;
  await openVisitingCard();
  await saveCanvas(canvas, `Visiting card - ${clean(nameInput)}.jpg`, "Visiting card downloaded");
  downloadBtn.disabled = !isReady();
}

export function initVisitingCard() {
  fillCompanies(companySelect);
  mobileInput.addEventListener("input", () => {
    // Pasted numbers may have spaces, a leading 0 or the country code.
    let digits = mobileInput.value.replace(/\D/g, "");
    if (digits.length > 10) digits = digits.replace(/^(0|91)+/, "");
    digits = digits.slice(0, 10);
    if (digits !== mobileInput.value) mobileInput.value = digits;
  });
  $("#visiting-form").addEventListener("input", () => {
    downloadBtn.disabled = !isReady();
    openVisitingCard();
  });
  $("#visiting-form").addEventListener("submit", downloadCard);
}
