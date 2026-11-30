// Daily objectives: 3 per day, chosen from the date so everyone gets the same set.
// Pure functions (no DOM, no storage).

export const DAILY_BONUS_GOLD = 100;   // extra Gold for finishing all three

export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Milliseconds until the next local midnight
export function msUntilReset(date = new Date()) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return next - date;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// group "basic" = everyday goals, "skill" = trickier goals
export const TEMPLATES = [
  { id: "win", event: "win", group: "basic",
    pick: r => 2 + Math.floor(r() * 3),
    text: n => `Win ${n} matches`, reward: n => 40 + 20 * n },
  { id: "play", event: "match", group: "basic",
    pick: r => 3 + Math.floor(r() * 3),
    text: n => `Play ${n} matches`, reward: n => 25 + 10 * n },
  { id: "shots", event: "shot", group: "basic",
    pick: r => [12, 16, 20][Math.floor(r() * 3)],
    text: n => `Take ${n} shots`, reward: n => 40 + (n - 12) * 5 },
  { id: "ability", event: "ability", group: "skill",
    pick: r => 1 + Math.floor(r() * 3),
    text: n => (n === 1 ? "Use your ability in a match" : `Use your ability in ${n} matches`),
    reward: n => 40 + 20 * n },
  { id: "sticker", event: "sticker", group: "skill",
    requires: c => c.easyCompleted >= 3,            // stickers appear from Easy level 4
    pick: r => 2 + Math.floor(r() * 3),
    text: n => `Land on ${n} stickers`, reward: n => 50 + 15 * n },
  { id: "bank", event: "bank", group: "skill",
    pick: () => 1,
    text: () => "Win a match with a bank shot (bounce off a wall or book)", reward: () => 120 },
  { id: "oneshot", event: "oneShot", group: "skill",
    pick: () => 1,
    text: () => "Win a match with your very first shot", reward: () => 100 },
  { id: "hardwin", event: "hardWin", group: "skill",
    requires: c => c.hardModeUnlocked,
    pick: r => 1 + Math.floor(r() * 2),
    text: n => `Win ${n} Hard Mode match${n > 1 ? "es" : ""}`, reward: n => 100 * n }
];

export function getTemplate(id) {
  return TEMPLATES.find(t => t.id === id) || null;
}

export function describeObjective(o) {
  const t = getTemplate(o.id);
  return t ? t.text(o.target) : "Objective";
}

function shuffle(list, r) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ctx = { easyCompleted, hardModeUnlocked }
export function generateObjectives(key, ctx) {
  const r = mulberry32(hashString(key));
  const eligible = shuffle(TEMPLATES.filter(t => !t.requires || t.requires(ctx)), r);

  const basic = eligible.filter(t => t.group === "basic");
  const skill = eligible.filter(t => t.group === "skill");

  // One everyday goal + two tricky goals (topped up from the rest if needed)
  const chosen = [basic[0], ...skill.slice(0, 2)];
  for (const t of eligible) {
    if (chosen.length >= 3) break;
    if (!chosen.includes(t)) chosen.push(t);
  }

  return chosen.filter(Boolean).slice(0, 3).map(t => {
    const target = t.pick(r);
    return { id: t.id, event: t.event, target, progress: 0, reward: t.reward(target), claimed: false };
  });
}
