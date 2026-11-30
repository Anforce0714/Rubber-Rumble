// Eraser shop: preview, buy, equip
import { ABILITIES, isAbilityUnlocked } from './abilities.js';
import { sfx } from './audio.js';
import { LEAGUES } from './economy.js';
import { applySkinVars, getSkin, SKINS } from './skins.js';
import {
  buySkin, equipAbility, equipSkin, getEquippedAbilityId, getEquippedSkinId, getGold, getTrophies, isSkinOwned
} from './storage.js';

const $ = id => document.getElementById(id);

let previewId = null;   // skin currently shown in the large preview

function message(text, kind = "") {
  const el = $("shopMessage");
  el.textContent = text;
  el.className = "hint " + kind;
}

function nudge(el) {
  el.classList.remove("shake");
  void el.offsetWidth;
  el.classList.add("shake");
}

function makeCard(skin, equippedId, gold) {
  const owned = isSkinOwned(skin.id);
  const equipped = skin.id === equippedId;

  const card = document.createElement("button");
  card.className = "skin-card";
  card.dataset.skin = skin.id;
  if (equipped) card.classList.add("equipped");
  else if (owned) card.classList.add("owned");
  else card.classList.add("locked");
  if (skin.id === previewId) card.classList.add("selected");
  if (!owned && gold >= skin.price) card.classList.add("affordable");

  const swatch = document.createElement("span");
  swatch.className = "eraser-mini";
  applySkinVars(swatch, skin);

  const name = document.createElement("span");
  name.className = "skin-name";
  name.textContent = skin.name;

  const status = document.createElement("span");
  status.className = "skin-status";
  if (equipped) status.textContent = "✓ EQUIPPED";
  else if (owned) status.textContent = "OWNED";
  else status.textContent = `🔒 🪙 ${skin.price}`;

  card.append(swatch, name, status);
  return card;
}

// Abilities: equip one to bring into battles (unlocked by trophies)
function renderAbilities() {
  const grid = $("abilityGrid");
  const trophies = getTrophies();
  const equipped = getEquippedAbilityId();
  grid.textContent = "";

  ABILITIES.forEach(a => {
    const unlocked = isAbilityUnlocked(a.id, trophies);
    const card = document.createElement("button");
    card.className = "ability-card " + (a.id === equipped && unlocked ? "equipped" : unlocked ? "owned" : "locked");
    card.dataset.ability = a.id;

    const icon = document.createElement("span");
    icon.className = "a-icon";
    icon.textContent = a.icon;
    const name = document.createElement("span");
    name.className = "a-name";
    name.textContent = a.name;
    const desc = document.createElement("span");
    desc.className = "a-desc";
    desc.textContent = a.desc;
    const status = document.createElement("span");
    status.className = "a-status";

    if (!unlocked) {
      const league = LEAGUES.slice().reverse().find(l => l.min <= a.trophies);
      status.textContent = `🔒 ${league.name} · ${a.trophies} 🏆`;
    } else {
      status.textContent = a.id === equipped ? "✓ EQUIPPED" : "TAP TO EQUIP";
    }

    card.append(icon, name, desc, status);
    grid.appendChild(card);
  });
}

export function renderShop() {
  renderAbilities();
  const equippedId = getEquippedSkinId();
  const gold = getGold();
  if (!previewId) previewId = equippedId;

  $("shopGold").textContent = gold;

  // grid
  const grid = $("skinGrid");
  grid.textContent = "";
  SKINS.forEach(skin => grid.appendChild(makeCard(skin, equippedId, gold)));

  // large preview + action button
  const skin = getSkin(previewId);
  const owned = isSkinOwned(skin.id);
  const equipped = skin.id === equippedId;
  const action = $("shopAction");

  applySkinVars($("shopPreviewEraser"), skin);
  $("shopPreviewName").textContent = skin.name;
  action.classList.remove("btn-gold", "btn-dark", "btn-disabled");

  if (equipped) {
    $("shopPreviewStatus").textContent = "Currently equipped";
    action.textContent = "EQUIPPED ✓";
    action.disabled = true;
    action.classList.add("btn-dark");
  } else if (owned) {
    $("shopPreviewStatus").textContent = "You own this colour";
    action.textContent = "EQUIP";
    action.disabled = false;
  } else if (gold >= skin.price) {
    $("shopPreviewStatus").textContent = `Locked · costs ${skin.price} Gold`;
    action.textContent = `BUY · 🪙 ${skin.price}`;
    action.disabled = false;
    action.classList.add("btn-gold");
  } else {
    $("shopPreviewStatus").textContent = `Locked · costs ${skin.price} Gold`;
    action.textContent = `NEED ${skin.price - gold} MORE 🪙`;
    action.disabled = false;               // clickable so we can explain why it fails
    action.classList.add("btn-dark", "btn-disabled");
  }
}

function onAction() {
  const skin = getSkin(previewId);

  if (isSkinOwned(skin.id)) {
    const r = equipSkin(skin.id);
    if (r.ok) message(`${skin.name} equipped!`, "good");
  } else {
    const r = buySkin(skin.id);
    if (r.ok) {
      equipSkin(skin.id);                  // equip right after buying
      sfx.coin();
      message(`Purchased ${skin.name}! It is now equipped.`, "good");
    } else if (r.reason === "insufficient") {
      message(`Not enough Gold: you need ${r.missing} more. Win battles to earn Gold!`, "bad");
      sfx.error();
      nudge($("shopAction"));
    }
  }

  renderShop();
}

export function initShop() {
  $("skinGrid").addEventListener("click", event => {
    const card = event.target.closest(".skin-card");
    if (!card) return;
    previewId = card.dataset.skin;
    message("");
    renderShop();
  });

  $("shopAction").addEventListener("click", onAction);

  $("abilityGrid").addEventListener("click", event => {
    const card = event.target.closest(".ability-card");
    if (!card) return;

    const ability = ABILITIES.find(a => a.id === card.dataset.ability);
    const r = equipAbility(ability.id);

    if (r.ok) {
      sfx.click();
      message(`${ability.name} equipped for your next match.`, "good");
    } else {
      const league = LEAGUES.slice().reverse().find(l => l.min <= ability.trophies);
      sfx.error();
      message(`${ability.name} unlocks in ${league.name} (${ability.trophies} trophies).`, "bad");
    }
    renderShop();
  });
}

// Called when the shop screen opens
export function openShop() {
  previewId = getEquippedSkinId();
  message("");
  renderShop();
}
