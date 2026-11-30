import { flightDistance } from './ai.js';
import { ERASER, H, TABLE, W } from './constants.js';
import { ctx } from './dom.js';
import { S } from './state.js';
import { random } from './utils.js';
import { drawChargeAura, drawFloatTexts, drawLandingFlash, drawMotes, drawParticles, drawShockwaves, drawSpeedLines, drawTrails, drawVignette } from './vfx.js';

export function drawTable() {
  ctx.fillStyle = "#b77b47";
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 13; i++) {
    ctx.fillStyle = i % 2 === 0
      ? "rgba(85,45,18,0.10)"
      : "rgba(255,210,140,0.09)";
    ctx.fillRect(0, i * 45, W, 22);
  }

  // Outer wooden rail base
  ctx.fillStyle = "#5c351e";
  ctx.fillRect(
    TABLE.left - 18, TABLE.top - 18,
    TABLE.right - TABLE.left + 36,
    TABLE.bottom - TABLE.top + 36
  );

  // Rail bevel highlight
  ctx.strokeStyle = "#8f5938";
  ctx.lineWidth = 4;
  ctx.strokeRect(
    TABLE.left - 16, TABLE.top - 16,
    TABLE.right - TABLE.left + 32,
    TABLE.bottom - TABLE.top + 32
  );

  // Table surface
  ctx.fillStyle = "#d7a16b";
  ctx.fillRect(
    TABLE.left, TABLE.top,
    TABLE.right - TABLE.left,
    TABLE.bottom - TABLE.top
  );

  // Inner rail shadow for depth
  ctx.strokeStyle = "rgba(45, 22, 10, 0.45)";
  ctx.lineWidth = 5;
  ctx.strokeRect(
    TABLE.left + 2, TABLE.top + 2,
    TABLE.right - TABLE.left - 4,
    TABLE.bottom - TABLE.top - 4
  );
}

// Faces of the eraser box in local coordinates: [corner indices], normal
// Corner index bits: 1 = +x(length), 2 = +y(width), 4 = +z(thickness)
const FACES = [
  { c: [4, 5, 7, 6], n: [0, 0, 1], kind: "top" },      // top (coloured)
  { c: [0, 2, 3, 1], n: [0, 0, -1], kind: "bottom" },  // underside
  { c: [1, 3, 7, 5], n: [1, 0, 0], kind: "side" },     // +x end
  { c: [0, 4, 6, 2], n: [-1, 0, 0], kind: "side" },    // -x end
  { c: [2, 6, 7, 3], n: [0, 1, 0], kind: "side" },     // +y side
  { c: [0, 1, 5, 4], n: [0, -1, 0], kind: "side" }     // -y side
];

// Mid-air somersault: the box turns end over end about a horizontal axis at right
// angles to its direction of travel. Purely visual.
function drawFlippingEraser(e) {
  const hl = ERASER.length / 2;
  const hw = ERASER.width / 2;
  const ht = ERASER.height / 2;

  const speed = Math.hypot(e.vx, e.vy);
  const dir = speed > 0.05 ? Math.atan2(e.vy, e.vx) : e.angle;
  const ux = -Math.sin(dir);          // flip axis (horizontal, perpendicular to travel)
  const uy = Math.cos(dir);
  const c = Math.cos(e.flip);
  const s = Math.sin(e.flip);
  const ca = Math.cos(e.angle);
  const sa = Math.sin(e.angle);

  // Turn the eraser to its heading, then flip it about the axis (Rodrigues rotation)
  const rotate = (x, y, z) => {
    const px = x * ca - y * sa;
    const py = x * sa + y * ca;
    const d = ux * px + uy * py;
    return [
      px * c + uy * z * s + ux * d * (1 - c),
      py * c - ux * z * s + uy * d * (1 - c),
      z * c + (ux * py - uy * px) * s
    ];
  };

  const corners = [];
  for (let i = 0; i < 8; i++) {
    const v = rotate(i & 1 ? hl : -hl, i & 2 ? hw : -hw, i & 4 ? ht : -ht);
    corners.push({ x: e.x + v[0], y: e.y - e.z + v[1] - v[2] });
  }

  // Keep faces that point toward the camera (it looks from above and slightly in front)
  const visible = [];
  for (const f of FACES) {
    const n = rotate(f.n[0], f.n[1], f.n[2]);
    if (n[1] + n[2] > 0.001) visible.push({ f, n });
  }
  visible.sort((a, b) => a.n[2] - b.n[2]);

  ctx.save();
  ctx.lineJoin = "round";

  for (const { f, n } of visible) {
    const pts = f.c.map(i => corners[i]);

    if (f.kind === "top") {
      const g = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[3].x, pts[3].y);
      g.addColorStop(0, e.light || "#a9dcff");
      g.addColorStop(1, e.dark || "#348bd2");
      ctx.fillStyle = g;
    } else if (f.kind === "bottom") {
      ctx.fillStyle = "#b9b4aa";
    } else {
      const shade = Math.round(86 + 70 * Math.max(0, n[2]));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Gloss on the coloured face
    if (f.kind === "top") {
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.moveTo(pts[0].x + (pts[1].x - pts[0].x) * 0.08 + (pts[3].x - pts[0].x) * 0.1, pts[0].y + (pts[1].y - pts[0].y) * 0.08 + (pts[3].y - pts[0].y) * 0.1);
      ctx.lineTo(pts[0].x + (pts[1].x - pts[0].x) * 0.92 + (pts[3].x - pts[0].x) * 0.1, pts[0].y + (pts[1].y - pts[0].y) * 0.92 + (pts[3].y - pts[0].y) * 0.1);
      ctx.lineTo(pts[0].x + (pts[1].x - pts[0].x) * 0.92 + (pts[3].x - pts[0].x) * 0.24, pts[0].y + (pts[1].y - pts[0].y) * 0.92 + (pts[3].y - pts[0].y) * 0.24);
      ctx.lineTo(pts[0].x + (pts[1].x - pts[0].x) * 0.08 + (pts[3].x - pts[0].x) * 0.24, pts[0].y + (pts[1].y - pts[0].y) * 0.08 + (pts[3].y - pts[0].y) * 0.24);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawEraser(e) {
  ctx.save();

  const visualY = e.y - e.z;
  const base = Math.max(0, e.z - (e.stacked ? ERASER.height : 0));

  // Shadow: fainter and larger with height
  ctx.save();
  ctx.translate(e.x + 5 + base * 0.12, e.y + 7 + base * 0.12);
  ctx.rotate(e.angle);
  ctx.globalAlpha = Math.max(0.08, 0.25 - base * 0.0015);
  ctx.fillStyle = "#000";
  const sc = 1 + base * 0.004;
  ctx.scale(sc, sc);
  ctx.fillRect(-ERASER.length / 2, -ERASER.width / 2, ERASER.length, ERASER.width);
  ctx.restore();

  // In the air: somersault (3D box). Otherwise the normal flat eraser below.
  if (e.airborne && e.flip > 0.02) {
    ctx.restore();
    drawFlippingEraser(e);
    return;
  }

  ctx.translate(e.x, visualY);
  ctx.rotate(e.angle);

  // Wind-up: the player's eraser squashes down like a spring while the button is held
  const charge = S.charging && e === S.player ? S.power / 100 : 0;
  if (charge > 0) {
    ctx.translate(charge >= 0.95 ? random(-1.2, 1.2) : 0, charge * 3);
  }

  // Squash and stretch
  const sx = 1 + e.stretch * 0.5 + e.squash * 0.25 + charge * 0.12;
  const sy = 1 - e.stretch * 0.1 - e.squash * 0.35 - charge * 0.2;
  ctx.scale(sx, sy);

  // Side thickness
  ctx.fillStyle = "#686868";
  ctx.fillRect(
    -ERASER.length / 2, -ERASER.width / 2 + ERASER.height,
    ERASER.length, ERASER.width
  );

  // Top body
  const gradient = ctx.createLinearGradient(0, -ERASER.width / 2, 0, ERASER.width / 2);
  // Cosmetic skin colours (default: classic blue)
  gradient.addColorStop(0, e.light || "#a9dcff");
  gradient.addColorStop(1, e.dark || "#348bd2");

  ctx.fillStyle = gradient;

  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(-ERASER.length / 2, -ERASER.width / 2, ERASER.length, ERASER.width, 5);
  } else {
    ctx.rect(-ERASER.length / 2, -ERASER.width / 2, ERASER.length, ERASER.width);
  }
  ctx.fill();

  // Highlight
  ctx.fillStyle = "rgba(255,255,255,0.32)";
  ctx.fillRect(-ERASER.length / 2 + 8, -ERASER.width / 2 + 4, ERASER.length - 16, 3);

  // Winner glow
  if (e.stacked && e.side === S.winner) {
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(255,213,79,${0.5 + Math.sin(performance.now() / 150) * 0.3})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(-ERASER.length / 2, -ERASER.width / 2, ERASER.length, ERASER.width);
  }

  ctx.restore();
}

// Player direction arrow (lengthens and changes color while charging)
export function drawArrow() {
  if (S.turn !== "player" || S.moving || S.gameOver) return;

  const x = S.player.x;
  const y = S.player.y;
  const length = 85 + S.power * 0.9;

  const endX = x + Math.cos(S.direction) * length;
  const endY = y + Math.sin(S.direction) * length;

  const color = S.power > 80 ? "#ff8a65" : S.power > 40 ? "#ffd54f" : "#ffffff";

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 4;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -performance.now() / 40;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.translate(endX, endY);
  ctx.rotate(S.direction);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-14, -9);
  ctx.lineTo(-14, 9);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// Target indicator ring (pulsing animation)
export function drawTarget() {
  if (S.gameOver || S.moving) return;

  const target = S.turn === "player" ? S.ai : S.player;
  const pulse = Math.sin(performance.now() / 250) * 4;

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.setLineDash([5, 5]);
  ctx.lineDashOffset = performance.now() / 60;
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(target.x, target.y, 55 + pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ---------- obstacles ----------

function drawBook(o) {
  const x = o.x - o.w / 2;
  const y = o.y - o.h / 2;

  ctx.save();

  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x + 7, y + 9, o.w, o.h);

  // Thickness (side)
  ctx.fillStyle = "#f4efe2";
  ctx.fillRect(x, y + 8, o.w, o.h);
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 8 + o.h - i * 2);
    ctx.lineTo(x + o.w - 3, y + 8 + o.h - i * 2);
    ctx.stroke();
  }

  // Cover
  const g = ctx.createLinearGradient(x, y, x + o.w, y + o.h);
  g.addColorStop(0, o.c1);
  g.addColorStop(1, o.c2);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, o.w, o.h);

  // Spine and label
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(x, y, 9, o.h);
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.fillRect(x + o.w * 0.28, y + o.h * 0.3, o.w * 0.5, 7);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillRect(x + o.w * 0.28, y + o.h * 0.3 + 14, o.w * 0.32, 5);

  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, o.w, o.h);

  ctx.restore();
}

function drawSticker(o) {
  const pulse = 1 + Math.sin(performance.now() / 300 + o.x) * 0.04;
  const bounce = o.type === "bounce";

  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(pulse, pulse);

  // Sticker disc with a white border
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.arc(3, 4, o.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, 0, o.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = bounce ? "#ffd54f" : "#8ce5ff";
  ctx.beginPath();
  ctx.arc(0, 0, o.radius - 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = bounce ? "#e0a100" : "#2b9ed1";
  ctx.fillStyle = bounce ? "#e0a100" : "#ffffff";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";

  if (bounce) {
    // Star
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 === 0 ? 20 : 8.5;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    // Snowflake
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
      ctx.lineTo(-Math.cos(a) * 20, -Math.sin(a) * 20);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawObstacles() {
  // Stickers lie flat under everything, books sit on top of them
  S.obstacles.filter(o => o.type !== "book").forEach(drawSticker);
  S.obstacles.filter(o => o.type === "book").forEach(drawBook);
}

// Laser Sight: predicted landing spot while charging (ignores walls and obstacles)
function drawLaserSight() {
  if (S.ability.id !== "laser" || !S.ability.armed) return;
  if (S.turn !== "player" || S.moving || S.gameOver || !S.charging) return;

  const distance = flightDistance(Math.max(10, S.power));
  const x = S.player.x + Math.cos(S.direction) * distance;
  const y = S.player.y + Math.sin(S.direction) * distance;

  ctx.save();
  ctx.strokeStyle = "rgba(255,80,80,0.9)";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -performance.now() / 40;

  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x - 34, y); ctx.lineTo(x + 34, y);
  ctx.moveTo(x, y - 34); ctx.lineTo(x, y + 34);
  ctx.stroke();
  ctx.restore();
}

export function draw() {
  ctx.clearRect(0, 0, W, H);

  ctx.save();

  // Camera: shake + zoom
  if (S.screenShakeTime > 0) {
    const k = S.screenShakePower * (S.screenShakeTime / S.screenShakeTotal);
    ctx.translate(random(-k, k), random(-k, k));
  }
  if (S.zoom !== 1) {
    ctx.translate(S.zoomCenter.x, S.zoomCenter.y);
    ctx.scale(S.zoom, S.zoom);
    ctx.translate(-S.zoomCenter.x, -S.zoomCenter.y);
  }

  drawTable();
  drawObstacles();
  drawMotes();
  drawTarget();
  drawTrails();
  drawChargeAura();

  // Layering: higher z on top; winner on top if equal z
  const order = [S.player, S.ai].sort((a, b) =>
    a.z - b.z || (a.side === S.winner ? 1 : 0) - (b.side === S.winner ? 1 : 0)
  );
  order.forEach(drawEraser);

  drawSpeedLines(S.player);
  drawSpeedLines(S.ai);
  drawArrow();
  drawLaserSight();
  drawShockwaves();
  drawParticles();
  drawFloatTexts();

  ctx.restore();

  drawVignette();
  drawLandingFlash();
}