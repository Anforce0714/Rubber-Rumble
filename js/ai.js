import { ERASER, TABLE } from './constants.js';
import { collideBooks, pushOutOfBooks } from './obstacles.js';
import { S } from './state.js';
import { angleDifference, random } from './utils.js';

// Default parameters = the original AI exactly (no errors, original power estimate)
export const DEFAULT_AI_PARAMS = {
  aimError: 0,
  powerSkill: 0,
  powerError: 0,
  angleError: 0,
  mistakeChance: 0,
  obstacleSkill: 0     // chance to plan around books (and use bank shots)
};

// Predicted travel distance of a shot (ignores walls). Mirrors launch() speed
// formulas and the flight constants in updateFlight() (gravity 0.24, drag 0.992).
export function flightDistance(strength) {
  let speed = 2.5 + strength * 0.085;
  let vz = 2.5 + strength * 0.075;
  let z = 0;
  let dist = 0;

  for (let i = 0; i < 400; i++) {
    dist += speed;
    z += vz;
    vz -= 0.24;
    speed *= 0.992;
    if (z <= 0 && vz < 0) break;
  }

  return dist;
}

// Strength needed to land `distance` away
export function estimateStrength(distance) {
  let lo = 10;
  let hi = 100;

  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (flightDistance(mid) < distance) lo = mid;
    else hi = mid;
  }

  return (lo + hi) / 2;
}

// Where a shot comes to rest, including bounces off the table walls and books.
// Mirrors updateFlight() in physics.js (stickers are ignored).
export function predictLanding(from, angle, strength, bodyAngle, obstacles) {
  const speed = 2.5 + strength * 0.085;
  const e = {
    x: from.x, y: from.y, z: 0,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    vz: 2.5 + strength * 0.075,
    angle: bodyAngle
  };

  const marginX = ERASER.length / 2;
  const marginY = ERASER.width / 2;
  const damping = 0.72;

  for (let i = 0; i < 600; i++) {
    e.x += e.vx;
    e.y += e.vy;
    e.z += e.vz;
    e.vz -= 0.24;
    e.vx *= 0.992;
    e.vy *= 0.992;

    let bounced = false;

    if (e.x < TABLE.left + marginX) { e.x = TABLE.left + marginX; e.vx = Math.abs(e.vx) * damping; bounced = true; }
    else if (e.x > TABLE.right - marginX) { e.x = TABLE.right - marginX; e.vx = -Math.abs(e.vx) * damping; bounced = true; }

    if (e.y < TABLE.top + marginY) { e.y = TABLE.top + marginY; e.vy = Math.abs(e.vy) * damping; bounced = true; }
    else if (e.y > TABLE.bottom - marginY) { e.y = TABLE.bottom - marginY; e.vy = -Math.abs(e.vy) * damping; bounced = true; }

    if (obstacles.length && collideBooks(e, obstacles)) bounced = true;
    if (bounced) e.angle = Math.atan2(e.vy, e.vx);

    if (e.z <= 0 && e.vz < 0) break;
  }

  if (obstacles.length) pushOutOfBooks(e, obstacles);
  return { x: e.x, y: e.y, angle: e.angle };
}

// If the straight shot would be blocked by a book, search every direction and power
// (this finds bank shots too). Each candidate is scored over small aim/power wobbles, so
// the AI prefers shots that still land near the player's eraser when slightly off.
function planAroundBooks(angle, strength, bodyAngle, params) {
  const target = S.player;
  const dA = Math.max(0.02, params.aimError || 0);
  const dS = Math.max(1.5, params.powerError || 0);
  const wobble = [[0, 0], [dA, 0], [-dA, 0], [0, dS], [0, -dS]];

  // Cost of a shot: distance from the player's eraser, plus a penalty if it would end at
  // the wrong angle (a bounce turns the eraser to face its direction of travel, and
  // covering needs the angles to match)
  const gapOf = (a, s) => {
    let total = 0;
    for (const [da, ds] of wobble) {
      const p = predictLanding(S.ai, a + da, Math.max(10, Math.min(100, s + ds)), bodyAngle, S.obstacles);
      const wrongAngle = angleDifference(p.angle, target.angle) > 0.4;
      total += Math.hypot(p.x - target.x, p.y - target.y) + (wrongAngle ? 150 : 0);
    }
    return total / wobble.length;
  };

  const straightGap = gapOf(angle, strength);
  if (straightGap <= 30) return null;                       // already fine

  // Coarse search over every direction and power...
  const coarse = [];
  for (let a = -Math.PI; a < Math.PI; a += Math.PI / 60) {
    for (let s = 15; s <= 100; s += 5) coarse.push({ angle: a, strength: s, gap: gapOf(a, s) });
  }
  coarse.sort((p, q) => p.gap - q.gap);

  // ...then a fine search around the best few
  let best = coarse[0];
  for (const c of coarse.slice(0, 6)) {
    for (let da = -0.06; da <= 0.0601; da += 0.006) {
      for (let ds = -5; ds <= 5; ds += 1) {
        const s = c.strength + ds;
        if (s < 10 || s > 100) continue;
        const gap = gapOf(c.angle + da, s);
        if (gap < best.gap) best = { angle: c.angle + da, strength: s, gap };
      }
    }
  }

  return best && best.gap < straightGap - 20 ? best : null;
}

// AI attack
export function aiTurn(launch, params = DEFAULT_AI_PARAMS) {
  if (S.gameOver || S.moving) return;

  const dx = S.player.x - S.ai.x;
  const dy = S.player.y - S.ai.y;
  const distance = Math.hypot(dx, dy);

  let attackAngle = Math.atan2(dy, dx);
  let desiredAngle = S.player.angle;

  let strength = 55 + distance * 0.035;
  strength = Math.max(55, Math.min(100, strength));

  // --- difficulty adjustments (all skipped with DEFAULT_AI_PARAMS) ---

  // Power estimation: blend the original estimate toward a calibrated one
  if (params.powerSkill > 0) {
    strength += (estimateStrength(distance) - strength) * params.powerSkill;
  }

  // Books on the table: sometimes plan a shot that gets around them
  if (params.obstacleSkill > 0 && S.obstacles.some(o => o.type === "book") &&
      Math.random() < params.obstacleSkill) {
    const plan = planAroundBooks(attackAngle, strength, desiredAngle, params);
    if (plan) {
      attackAngle = plan.angle;
      strength = plan.strength;
    }
  }

  // Aiming accuracy, power noise and angle-matching accuracy
  if (params.aimError > 0) attackAngle += random(-params.aimError, params.aimError);
  if (params.powerError > 0) strength += random(-params.powerError, params.powerError);
  if (params.angleError > 0) desiredAngle += random(-params.angleError, params.angleError);

  // Decision-making: occasionally commit to a clearly bad shot
  if (params.mistakeChance > 0 && Math.random() < params.mistakeChance) {
    if (Math.random() < 0.5) {
      attackAngle += random(0.25, 0.7) * (Math.random() < 0.5 ? -1 : 1);
    } else {
      strength *= random(0.6, 1.4);
    }
  }

  if (params.powerSkill > 0 || params.powerError > 0 || params.mistakeChance > 0) {
    strength = Math.max(10, Math.min(100, strength));
  }

  launch(S.ai, attackAngle, strength, desiredAngle);
}
