// Menus: main menu, mode select, level select, how-to-play, settings, result buttons
import { setSoundEnabled, sfx } from './audio.js';
import { FEEDBACK_URL } from './constants.js';
import { describeObjective } from './daily.js';
import { getLeague } from './economy.js';
import { startBattle, stopBattle } from './game.js';
import { getNextLevel, LEVELS_PER_MODE, MODES } from './levels.js';
import { initShop, openShop } from './shop.js';
import { applySkinVars } from './skins.js';
import { S } from './state.js';
import {
  claimDailyBonus, claimDailyObjective, getCompleted, getDaily, getDailyClaimableCount, getDailyResetMs, getEquippedSkin, getGold, getTrophies, getUnlockedLevel, isHardModeUnlocked,
  isLevelCompleted, isLevelUnlocked, isModeUnlocked, resetProgress, resetTutorial, setSetting
} from './storage.js';

const $ = id => document.getElementById(id);

const SCREENS = ["menu", "modes", "levels", "how", "shop", "daily", "settings", "battle"];
let dailyTimer = null;

let levelsMode = "easy";      // mode shown on the level screen
let levelsFrom = "modes";     // where the level screen's Back button goes
let resetArmed = false;
let resetTimer = null;

// Trophies, league, Gold and equipped eraser on the main menu
function renderHome() {
  const trophies = getTrophies();
  const league = getLeague(trophies);
  const skin = getEquippedSkin();

  $("homeTrophies").textContent = trophies;
  $("homeLeague").textContent = league.name;
  $("homeLeagueIcon").textContent = league.icon;
  $("homeLeagueCard").dataset.league = league.name;
  $("homeLeagueBar").style.width = Math.round(league.progress * 100) + "%";
  $("homeLeagueText").textContent = league.nextName
    ? `${trophies} / ${league.nextMin} to ${league.nextName}`
    : "Top league reached!";

  $("homeGold").textContent = getGold();

  const claimable = getDailyClaimableCount();
  $("dailyBadge").textContent = claimable;
  $("dailyBadge").classList.toggle("hidden", claimable === 0);
  $("homeEraserName").textContent = skin.name;
  applySkinVars($("homeEraser"), skin);
}

export function showScreen(name) {
  if (name === "menu") renderHome();
  if (name !== "daily" && dailyTimer) {
    clearInterval(dailyTimer);
    dailyTimer = null;
  }
  SCREENS.forEach(id => {
    const el = $(id === "battle" ? "battle" : "screen-" + id);
    el.classList.toggle("hidden", id !== name);
  });
}

function nudge(el) {
  el.classList.remove("shake");
  void el.offsetWidth; // restart animation
  el.classList.add("shake");
}

// ---------- daily objectives ----------

function formatCountdown(ms) {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(totalMinutes / 60);
  const min = totalMinutes % 60;
  return `${h}h ${String(min).padStart(2, "0")}m`;
}

function renderDaily() {
  const daily = getDaily();
  const list = $("dailyList");
  list.textContent = "";

  daily.objectives.forEach((o, index) => {
    const done = o.progress >= o.target;
    const row = document.createElement("div");
    row.className = "daily-item" + (o.claimed ? " claimed" : done ? " ready" : "");

    const text = document.createElement("div");
    text.className = "daily-text";
    text.textContent = describeObjective(o);

    const sub = document.createElement("div");
    sub.className = "daily-sub";
    const bar = document.createElement("span");
    bar.className = "bar";
    const fill = document.createElement("span");
    fill.className = "bar-fill";
    fill.style.width = (o.progress / o.target * 100) + "%";
    bar.appendChild(fill);
    const count = document.createElement("span");
    count.textContent = `${o.progress} / ${o.target}`;
    const reward = document.createElement("span");
    reward.className = "daily-reward";
    reward.textContent = `+${o.reward} 🪙`;
    sub.append(bar, count, reward);

    const btn = document.createElement("button");
    btn.className = "btn btn-small " + (done && !o.claimed ? "btn-gold" : "btn-dark");
    btn.dataset.claim = index;
    btn.disabled = !done || o.claimed;
    btn.textContent = o.claimed ? "CLAIMED ✓" : done ? "CLAIM" : "IN PROGRESS";

    row.append(text, sub, btn);
    list.appendChild(row);
  });

  const bonus = $("claimBonus");
  bonus.disabled = !daily.bonusReady;
  bonus.textContent = daily.bonusClaimed ? "CLAIMED ✓" : `+${daily.bonusGold} 🪙`;
  bonus.classList.toggle("btn-gold", daily.bonusReady);

  $("dailyReset").textContent = `New objectives in ${formatCountdown(getDailyResetMs())}`;
}

function openDaily() {
  $("dailyMessage").textContent = "";
  renderDaily();
  showScreen("daily");
  dailyTimer = setInterval(renderDaily, 30000);
}

// ---------- mode selection ----------

function renderModes() {
  ["easy", "hard"].forEach(mode => {
    const done = getCompleted(mode);
    const cap = mode === "easy" ? "Easy" : "Hard";
    $(mode + "Progress").textContent = `${done} / ${LEVELS_PER_MODE} cleared`;
    $(mode + "Bar").style.width = (done / LEVELS_PER_MODE * 100) + "%";
    $("mode" + cap).classList.toggle("locked", !isModeUnlocked(mode));
  });

  const hardOpen = isHardModeUnlocked();
  $("hardIcon").textContent = hardOpen ? "🔥" : "🔒";
  $("modeHint").textContent = hardOpen ? "" : "🔒 Hard Mode unlocks after you complete Easy Level 20.";
}

function openModes() {
  renderModes();
  showScreen("modes");
}

// ---------- level selection ----------

function renderLevels() {
  const mode = levelsMode;
  const done = getCompleted(mode);
  const unlocked = getUnlockedLevel(mode);

  $("levelsTitle").textContent = MODES[mode].name;
  $("tabEasy").classList.toggle("active", mode === "easy");
  $("tabHard").classList.toggle("active", mode === "hard");
  $("tabHard").classList.toggle("locked", !isHardModeUnlocked());
  $("tabHard").textContent = isHardModeUnlocked() ? "Hard" : "🔒 Hard";

  $("levelsProgress").textContent = `${done} / ${LEVELS_PER_MODE} cleared`;
  $("levelsBar").style.width = (done / LEVELS_PER_MODE * 100) + "%";

  const grid = $("levelGrid");
  grid.textContent = "";

  for (let lv = 1; lv <= LEVELS_PER_MODE; lv++) {
    const btn = document.createElement("button");
    btn.className = "level-btn";
    btn.dataset.level = lv;

    if (!isLevelUnlocked(mode, lv)) {
      btn.classList.add("locked");
      btn.disabled = true;
      btn.textContent = "🔒";
      btn.setAttribute("aria-label", `Level ${lv} locked`);
    } else {
      btn.textContent = lv;
      btn.setAttribute("aria-label", `Level ${lv}`);

      if (isLevelCompleted(mode, lv)) {
        btn.classList.add("completed");
        const tick = document.createElement("span");
        tick.className = "tick";
        tick.textContent = "✓";
        btn.appendChild(tick);
      } else if (lv === unlocked) {
        btn.classList.add("current");
      }
    }

    grid.appendChild(btn);
  }

  $("levelsHint").textContent =
    done >= LEVELS_PER_MODE ? "All levels in this mode cleared!" : "Win a level to unlock the next one.";
}

function openLevels(mode, from) {
  levelsMode = mode;
  levelsFrom = from;
  renderLevels();
  showScreen("levels");
}

// ---------- battle ----------

function startLevel(mode, level) {
  if (!isLevelUnlocked(mode, level)) return;
  showScreen("battle");
  startBattle(mode, level);
}

function backToMenu() {
  stopBattle();
  // Feedback form opens in a new tab
  const feedbackLink = $("feedbackLink");
  if (feedbackLink) feedbackLink.href = FEEDBACK_URL;

  initShop();
  showScreen("menu");
}

// ---------- settings ----------

function renderSettings() {
  $("toggleShake").setAttribute("aria-checked", String(S.settings.screenShake));
  $("toggleSound").setAttribute("aria-checked", String(S.settings.sound));
  $("replayTutorial").textContent = "REPLAY";
  disarmReset();
}

function disarmReset() {
  resetArmed = false;
  clearTimeout(resetTimer);
  $("resetProgress").textContent = "RESET";
}

// ---------- wiring ----------

export function initMenu() {
  // Buttons with data-action
  document.addEventListener("click", event => {
    const el = event.target.closest("[data-action]");
    if (!el) return;

    switch (el.dataset.action) {
      case "play": openModes(); break;
      case "levels": openLevels("easy", "menu"); break;
      case "shop": openShop(); showScreen("shop"); break;
      case "daily": openDaily(); break;
      case "how": showScreen("how"); break;
      case "settings": renderSettings(); showScreen("settings"); break;
      case "back-menu": showScreen("menu"); break;
      case "back-levels": levelsFrom === "modes" ? openModes() : showScreen("menu"); break;
    }
  });

  // Mode cards
  document.querySelectorAll(".mode-card").forEach(card => {
    card.addEventListener("click", () => {
      const mode = card.dataset.mode;
      if (!isModeUnlocked(mode)) {
        nudge(card);
        return;
      }
      openLevels(mode, "modes");
    });
  });

  // Level tabs
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.tab;
      if (!isModeUnlocked(mode)) {
        nudge(tab);
        $("levelsHint").textContent = "🔒 Complete Easy Level 20 to unlock Hard Mode.";
        return;
      }
      levelsMode = mode;
      renderLevels();
    });
  });

  // Level buttons (event delegation)
  $("levelGrid").addEventListener("click", event => {
    const btn = event.target.closest(".level-btn");
    if (!btn || btn.disabled) return;
    startLevel(levelsMode, Number(btn.dataset.level));
  });

  // Battle header + result overlay buttons
  $("menuBtn").addEventListener("click", backToMenu);
  $("resultMenu").addEventListener("click", backToMenu);
  $("retryBtn").addEventListener("click", () => startLevel(S.mode, S.level));
  $("nextLevel").addEventListener("click", () => {
    const next = getNextLevel(S.mode, S.level);
    if (next) startLevel(next.mode, next.level);
  });

  // Daily objectives: claim buttons
  $("dailyList").addEventListener("click", event => {
    const btn = event.target.closest("[data-claim]");
    if (!btn || btn.disabled) return;

    const r = claimDailyObjective(Number(btn.dataset.claim));
    if (r.ok) {
      sfx.coin();
      $("dailyMessage").textContent = `+${r.gold} Gold claimed!`;
    }
    renderDaily();
  });

  $("claimBonus").addEventListener("click", () => {
    const r = claimDailyBonus();
    if (r.ok) {
      sfx.coin();
      $("dailyMessage").textContent = `Daily bonus: +${r.gold} Gold!`;
    }
    renderDaily();
  });

  // Button click sound (not the shoot button: it fires on release)
  document.addEventListener("click", event => {
    const el = event.target.closest("button, a.btn");
    if (el && el.id !== "launch" && !el.disabled) sfx.click();
  });

  // Settings
  $("toggleSound").addEventListener("click", () => {
    S.settings.sound = !S.settings.sound;
    setSetting("sound", S.settings.sound);
    setSoundEnabled(S.settings.sound);
    $("toggleSound").setAttribute("aria-checked", String(S.settings.sound));
    sfx.click();
  });

  $("replayTutorial").addEventListener("click", () => {
    resetTutorial();
    $("replayTutorial").textContent = "DONE ✓";
  });

  $("toggleShake").addEventListener("click", () => {
    S.settings.screenShake = !S.settings.screenShake;
    setSetting("screenShake", S.settings.screenShake);
    $("toggleShake").setAttribute("aria-checked", String(S.settings.screenShake));
  });

  $("resetProgress").addEventListener("click", () => {
    if (!resetArmed) {
      resetArmed = true;
      $("resetProgress").textContent = "TAP AGAIN";
      resetTimer = setTimeout(disarmReset, 3000);
      return;
    }
    resetProgress();
    disarmReset();
    $("resetProgress").textContent = "DONE ✓";
    resetTimer = setTimeout(disarmReset, 1500);
  });

  // Feedback form opens in a new tab
  const feedbackLink = $("feedbackLink");
  if (feedbackLink) feedbackLink.href = FEEDBACK_URL;

  initShop();
  showScreen("menu");
}
