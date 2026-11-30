// Random table obstacles: books (solid, block low shots) and stickers (flat pads)
import { ERASER, TABLE } from './constants.js';
import { getDifficulty } from './levels.js';
import { random } from './utils.js';

// Books are solid like the table walls: an eraser bounces off them at a mirrored
// angle, whatever height it flies at (only Sky Lob flies over them).
const BOOK_DAMPING = 0.72;            // same bounce strength as the table walls
const STICKER_RADIUS = 38;
const EDGE_GAP = 14;                  // keep obstacles off the table rim
const SPAWN_GAP = 75;                 // free space around each eraser's starting spot

const BOOK_COLORS = [
  ["#d9534f", "#8f2f2c"],
  ["#3d8bfd", "#1f5fa3"],
  ["#34b36b", "#1b7a43"],
  ["#9b59b6", "#62307a"],
  ["#f0903c", "#b0561a"]
];

// How many obstacles a level has: none on Easy 1-3, then stickers, then books
export function getObstacleCounts(mode, level) {
  const d = getDifficulty(mode, level);
  return {
    books: Math.min(3, Math.floor(d * 5)),
    stickers: d < 0.05 ? 0 : Math.min(3, 1 + Math.floor(d * 3))
  };
}

// Random obstacles that never overlap each other, the table rim or the erasers
export function generateObstacles(mode, level, spawn) {
  const { books, stickers } = getObstacleCounts(mode, level);
  const list = [];
  const erasers = [spawn.player, spawn.ai];

  function place(make) {
    for (let attempt = 0; attempt < 80; attempt++) {
      const o = make();
      const r = o.radius;

      const inside =
        o.x >= TABLE.left + r + EDGE_GAP && o.x <= TABLE.right - r - EDGE_GAP &&
        o.y >= TABLE.top + r + EDGE_GAP && o.y <= TABLE.bottom - r - EDGE_GAP;

      const clearOfErasers = erasers.every(p => Math.hypot(o.x - p.x, o.y - p.y) >= r + SPAWN_GAP);
      const clearOfOthers = list.every(q => Math.hypot(o.x - q.x, o.y - q.y) >= r + q.radius + 12);

      if (inside && clearOfErasers && clearOfOthers) {
        list.push(o);
        return true;
      }
    }
    return false;
  }

  for (let i = 0; i < books; i++) {
    place(() => {
      const long = random(0, 1) < 0.5;
      const w = long ? 104 : 66;
      const h = long ? 66 : 104;
      const colors = BOOK_COLORS[Math.floor(random(0, BOOK_COLORS.length))];
      return {
        type: "book", w, h,
        c1: colors[0], c2: colors[1],
        radius: Math.hypot(w / 2, h / 2),
        x: random(TABLE.left, TABLE.right),
        y: random(TABLE.top, TABLE.bottom)
      };
    });
  }

  for (let i = 0; i < stickers; i++) {
    place(() => ({
      type: i % 2 === 0 ? "bounce" : "slide",
      radius: STICKER_RADIUS,
      x: random(TABLE.left, TABLE.right),
      y: random(TABLE.top, TABLE.bottom)
    }));
  }

  return list;
}

// Half-size of the eraser's box, taking its rotation into account
function eraserExtents(e) {
  const c = Math.abs(Math.cos(e.angle));
  const s = Math.abs(Math.sin(e.angle));
  return {
    ex: c * ERASER.length / 2 + s * ERASER.width / 2,
    ey: s * ERASER.length / 2 + c * ERASER.width / 2
  };
}

// Bounce off a book like off a table wall: the eraser is pushed out of the book and
// the speed component pointing into the book is mirrored (angle of reflection = angle
// of incidence). Returns true when the eraser touched a book.
export function collideBooks(e, obstacles) {
  let hit = false;
  const { ex, ey } = eraserExtents(e);

  for (const o of obstacles) {
    if (o.type !== "book") continue;

    const hx = o.w / 2 + ex;
    const hy = o.h / 2 + ey;
    const dx = e.x - o.x;
    const dy = e.y - o.y;

    if (Math.abs(dx) < hx && Math.abs(dy) < hy) {
      const sx = dx >= 0 ? 1 : -1;
      const sy = dy >= 0 ? 1 : -1;

      if (hx - Math.abs(dx) < hy - Math.abs(dy)) {
        // Left or right face
        e.x = o.x + sx * hx;
        if (e.vx * sx < 0) e.vx = -e.vx * BOOK_DAMPING;
      } else {
        // Top or bottom face
        e.y = o.y + sy * hy;
        if (e.vy * sy < 0) e.vy = -e.vy * BOOK_DAMPING;
      }
      hit = true;
    }
  }

  return hit;
}

// An eraser can never come to rest inside a book: nudge it to the nearest edge
// (only matters after a Sky Lob lands on top of one)
export function pushOutOfBooks(e, obstacles) {
  let moved = false;
  const { ex, ey } = eraserExtents(e);

  for (const o of obstacles) {
    if (o.type !== "book") continue;

    const hx = o.w / 2 + ex;
    const hy = o.h / 2 + ey;
    const dx = e.x - o.x;
    const dy = e.y - o.y;

    if (Math.abs(dx) < hx && Math.abs(dy) < hy) {
      const sx = dx >= 0 ? 1 : -1;
      const sy = dy >= 0 ? 1 : -1;

      if (hx - Math.abs(dx) < hy - Math.abs(dy)) e.x = o.x + sx * hx;
      else e.y = o.y + sy * hy;
      moved = true;
    }
  }

  return moved;
}

// The sticker an eraser is landing on, if any
export function stickerAt(e, obstacles) {
  for (const o of obstacles) {
    if (o.type === "book") continue;
    if (Math.hypot(e.x - o.x, e.y - o.y) < o.radius) return o;
  }
  return null;
}
