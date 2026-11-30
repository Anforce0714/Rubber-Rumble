// Runtime handling of the equipped eraser ability during a battle
import { DEFAULT_ABILITY, getAbility, isAbilityUnlocked } from './abilities.js';
import { sfx } from './audio.js';
import { abilityButton } from './dom.js';
import { S } from './state.js';
import { dailyEvent, getEquippedAbilityId, getTrophies } from './storage.js';
import { addFloatText } from './vfx.js';

// The equipped ability, or the free one if it is no longer unlocked (trophies dropped)
function resolveAbilityId() {
  const id = getEquippedAbilityId();
  return isAbilityUnlocked(id, getTrophies()) ? id : DEFAULT_ABILITY;
}

function canArm() {
  return S.inBattle && !S.gameOver && S.turn === "player" && !S.moving && !S.ability.used;
}

export function updateAbilityButton() {
  if (!abilityButton) return;

  const ability = getAbility(S.ability.id);
  let label = `${ability.icon} ${ability.name}`;
  if (S.ability.used) label += " · used";
  else if (S.ability.armed) label += " · ARMED";

  abilityButton.textContent = label;
  abilityButton.title = ability.desc;
  abilityButton.classList.toggle("armed", S.ability.armed);
  abilityButton.disabled = !canArm();
}

// New match: fresh, unused ability
export function resetAbility() {
  S.ability = { id: resolveAbilityId(), armed: false, used: false };
  S.freezeAI = false;
  updateAbilityButton();
}

// Click on the ability button: arm it for the next shot (click again to cancel)
export function toggleAbility() {
  if (!canArm()) return;
  S.ability.armed = !S.ability.armed;
  updateAbilityButton();
}

// Called by launch(): applies the armed ability to the player's shot (once per match)
export function applyAbilityOnLaunch(eraser) {
  if (eraser.side !== "player" || !S.ability.armed || S.ability.used) return null;

  const id = S.ability.id;
  const ability = getAbility(id);

  S.ability.armed = false;
  S.ability.used = true;

  if (id === "skylob") {
    // Higher arc, slower sideways speed: same landing spot, flies over books
    eraser.vx /= 1.5;
    eraser.vy /= 1.5;
    eraser.vz *= 1.5;
    eraser.ignoreObstacles = true;
  } else if (id === "magnet") {
    eraser.homing = true;
  } else if (id === "freeze") {
    S.freezeAI = true;
  }
  // "laser" only shows the landing marker while armed; nothing changes in flight

  addFloatText(eraser.x, eraser.y - 70, `${ability.icon} ${ability.name}!`, "#8ce5ff", 22);
  sfx.ability();
  dailyEvent("ability");
  updateAbilityButton();

  return id;
}

// Time Freeze: true (once) if the AI should skip its turn
export function consumeFreeze() {
  if (!S.freezeAI) return false;
  S.freezeAI = false;
  return true;
}
