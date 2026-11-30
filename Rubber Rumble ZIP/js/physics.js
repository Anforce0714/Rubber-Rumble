import { COVER_TOLERANCE, ERASER, TABLE } from './constants.js';
import { sfx } from './audio.js';
import { collideBooks, pushOutOfBooks, stickerAt } from './obstacles.js';
import { S } from './state.js';
import { angleDifference, random } from './utils.js';
import { addFloatText, addParticle, createDust, createShockwave, createSparks, createTrail, flash, screenShake } from './vfx.js';

export function createEraser(x, y, color, side) {
  return {
    x, y, z: 0,
    vx: 0, vy: 0, vz: 0,
    angle: 0,
    color, side,
    airborne: false,
    stacked: false,
    squash: 0,
    stretch: 0
  };
}

// Get four corners
export function getCorners(e) {
  const halfL = ERASER.length / 2;
  const halfW = ERASER.width / 2;

  const local = [
    [-halfL, -halfW],
    [halfL, -halfW],
    [halfL, halfW],
    [-halfL, halfW]
  ];

  const cos = Math.cos(e.angle);
  const sin = Math.sin(e.angle);

  return local.map(([x, y]) => ({
    x: e.x + x * cos - y * sin,
    y: e.y + x * sin + y * cos
  }));
}

// Cover check
export function fullyCovers(top, bottom) {
  const distance = Math.hypot(top.x - bottom.x, top.y - bottom.y);

  if (distance > COVER_TOLERANCE.position) return false;

  if (angleDifference(top.angle, bottom.angle) > COVER_TOLERANCE.angle) {
    return false;
  }

  const corners = getCorners(bottom);
  const cos = Math.cos(top.angle);
  const sin = Math.sin(top.angle);

  return corners.every(point => {
    const px = point.x - top.x;
    const py = point.y - top.y;

    const localX = px * cos + py * sin;
    const localY = -px * sin + py * cos;

    return (
      Math.abs(localX) <= ERASER.length / 2 + COVER_TOLERANCE.corner &&
      Math.abs(localY) <= ERASER.width / 2 + COVER_TOLERANCE.corner
    );
  });
}

// Landing check
export function checkLanding(eraser) {
  const target = eraser.side === "player" ? S.ai : S.player;

  if (target.stacked) return false;

  if (fullyCovers(eraser, target)) {
    eraser.stacked = true;
    target.stacked = true;

    // Top eraser rises, bottom stays on table
    target.z = 0;
    eraser.z = ERASER.height;

    S.winner = eraser.side;
    return true;
  }

  return false;
}

// Table boundary collision & bounce (used in flight and while sliding)
function bounceOffWalls(e) {
  const marginX = ERASER.length / 2;
  const marginY = ERASER.width / 2;
  const bounceDamping = 0.72;
  let hitWall = false;

  if (e.x < TABLE.left + marginX) {
    e.x = TABLE.left + marginX;
    e.vx = Math.abs(e.vx) * bounceDamping;
    hitWall = true;
  } else if (e.x > TABLE.right - marginX) {
    e.x = TABLE.right - marginX;
    e.vx = -Math.abs(e.vx) * bounceDamping;
    hitWall = true;
  }

  if (e.y < TABLE.top + marginY) {
    e.y = TABLE.top + marginY;
    e.vy = Math.abs(e.vy) * bounceDamping;
    hitWall = true;
  } else if (e.y > TABLE.bottom - marginY) {
    e.y = TABLE.bottom - marginY;
    e.vy = -Math.abs(e.vy) * bounceDamping;
    hitWall = true;
  }

  if (hitWall) {
    e.bounces = (e.bounces || 0) + 1;   // counts bank shots
    e.angle = Math.atan2(e.vy, e.vx);
    e.squash = 0.25;
    createSparks(e.x, e.y - e.z, "#ffe082", 8);
    createShockwave(e.x, e.y - e.z, "rgba(255,255,255,0.6)", 45);
    screenShake(3, 100);
    sfx.bounce();
  }
}

// Books are solid like the walls: bounce off them (unless the eraser is on a Sky Lob)
function bounceOffBooks(e) {
  if (!collideBooks(e, S.obstacles)) return;

  e.bounces = (e.bounces || 0) + 1;
  e.angle = Math.atan2(e.vy, e.vx);
  e.squash = 0.25;
  createSparks(e.x, e.y - e.z, "#ffcc80", 8);
  createShockwave(e.x, e.y - e.z, "rgba(255,204,128,0.6)", 45);
  screenShake(3, 100);
  sfx.bounce();
}

// Magnet Shot: gently steer toward the rival eraser while airborne
function steerHoming(e, step) {
  const target = e.side === "player" ? S.ai : S.player;
  const current = Math.atan2(e.vy, e.vx);
  const wanted = Math.atan2(target.y - e.y, target.x - e.x);

  let diff = wanted - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const turn = Math.max(-0.018 * step, Math.min(0.018 * step, diff));
  const speed = Math.hypot(e.vx, e.vy);

  e.vx = Math.cos(current + turn) * speed;
  e.vy = Math.sin(current + turn) * speed;
}

// Visual only: somersault while airborne. More flips for longer flights, and the
// total is always whole turns, so the eraser lands flat. Positions are never touched.
export function startFlip(e) {
  const frames = (2 * e.vz) / 0.24;                 // time in the air (frames)
  const turns = Math.max(1, Math.round(frames / 42));
  e.flip = 0;
  e.flipRate = (turns * Math.PI * 2) / frames;
}

// The eraser has come to rest
function finishLanding(e) {
  e.flip = 0;
  e.flipRate = 0;
  e.z = 0;
  e.vz = 0;
  e.vx = 0;
  e.vy = 0;
  e.airborne = false;
  e.sliding = false;
  S.moving = false;

  createDust(e.x, e.y, "rgba(255,255,255,0.8)");
  createSparks(e.x, e.y, "#ffe082", 10);
  createShockwave(e.x, e.y, "#ffffff", 85);
  screenShake(5, 180);
  flash("#ffffff", 0.5);
  e.squash = 0.35;

  return true; // landed: caller (game.js) resolves the landing
}

// Landing on a sticker: Bounce star = hop again, Ice pad = slide on
function applyPad(e, pad) {
  e.padUsed = true;
  e.stickerHit = true;
  e.z = 0;

  if (pad.type === "bounce") {
    e.vz = 4.6;
    e.vx *= 0.7;
    e.vy *= 0.7;
    startFlip(e);
    createSparks(e.x, e.y, "#ffd54f", 14);
    addFloatText(e.x, e.y - 50, "BOING!", "#ffd54f", 24);
    sfx.boing();
  } else {
    e.sliding = true;
    e.flip = 0;
    e.flipRate = 0;
    e.vz = 0;
    e.vx *= 0.85;
    e.vy *= 0.85;
    createSparks(e.x, e.y, "#8ce5ff", 14);
    addFloatText(e.x, e.y - 50, "SLIDE!", "#8ce5ff", 24);
  }

  createShockwave(e.x, e.y, pad.type === "bounce" ? "#ffd54f" : "#8ce5ff", 70);
}

// Sliding along the table after landing on an ice pad
function slideStep(e, step) {
  e.x += e.vx * step;
  e.y += e.vy * step;

  const friction = Math.pow(0.9, step);
  e.vx *= friction;
  e.vy *= friction;

  bounceOffWalls(e);
  if (S.obstacles.length && !e.ignoreObstacles) bounceOffBooks(e);

  if (Math.random() < 0.5) {
    addParticle(e.x, e.y, "#8ce5ff", { vx: random(-0.4, 0.4), vy: random(-0.4, 0.4), gravity: 0, size: random(1.5, 3), decay: 0.07, glow: true });
  }

  if (Math.hypot(e.vx, e.vy) < 0.35) {
    if (S.obstacles.length) pushOutOfBooks(e, S.obstacles);
    return finishLanding(e);
  }

  return false;
}

export function updateFlight(e, dt) {
  const step = dt / 16.67;

  if (e.sliding) return slideStep(e, step);

  if (e.homing) steerHoming(e, step);

  e.x += e.vx * step;
  e.y += e.vy * step;

  // Flight trail (every frame)
  createTrail(e);

  // Mid-air sparks
  if (Math.random() < 0.35) {
    addParticle(e.x, e.y - e.z, e.color, {
      vx: random(-0.5, 0.5),
      vy: random(-0.5, 0.5),
      gravity: 0,
      size: random(1.5, 3),
      decay: 0.06,
      glow: true
    });
  }

  e.z += e.vz * step;
  e.vz -= 0.24 * step;
  if (e.flipRate) e.flip += e.flipRate * step;

  e.vx *= Math.pow(0.992, step);
  e.vy *= Math.pow(0.992, step);

  bounceOffWalls(e);
  if (S.obstacles.length && !e.ignoreObstacles) bounceOffBooks(e);

  // Landing
  if (e.z <= 0 && e.vz < 0) {
    if (S.obstacles.length) {
      const pad = e.padUsed ? null : stickerAt(e, S.obstacles);
      if (pad) {
        applyPad(e, pad);
        return false;           // still moving (hopping or sliding)
      }
      pushOutOfBooks(e, S.obstacles);
    }

    return finishLanding(e);
  }

  return false;
}