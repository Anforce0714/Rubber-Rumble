// Eraser abilities: one use per match, armed before a shot.
// Unlocked by trophies (leagues), never bought, so they can't be pay-to-win.

export const DEFAULT_ABILITY = "skylob";

export const ABILITIES = [
  { id: "skylob", name: "Sky Lob",     icon: "🪂", trophies: 0,
    desc: "Your next shot flies high over books (they can't stop it) and lands in the same spot." },
  { id: "laser",  name: "Laser Sight", icon: "🎯", trophies: 500,
    desc: "Shows where your next shot will land while you charge it." },
  { id: "magnet", name: "Magnet Shot", icon: "🧲", trophies: 1000,
    desc: "Your next shot curves toward the rival eraser." },
  { id: "freeze", name: "Time Freeze", icon: "❄️", trophies: 2000,
    desc: "The AI skips its next turn, so you shoot twice in a row." }
];

export function getAbility(id) {
  return ABILITIES.find(a => a.id === id) || ABILITIES[0];
}

export function isValidAbility(id) {
  return ABILITIES.some(a => a.id === id);
}

export function isAbilityUnlocked(id, trophies) {
  return isValidAbility(id) && trophies >= getAbility(id).trophies;
}
