import { initGame } from './game.js';
import { initMenu } from './menu.js';

initGame();   // input handlers, effects, saved settings
initMenu();   // main menu and screen navigation

// Tells the startup banner in index.html that everything loaded
window.__rubberBooted = true;
