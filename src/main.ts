import './style.css';
import { SoundEngine } from './audio/soundEngine';
import { CAM_X_CLAMP } from './core/constants';
import { GameEngine } from './core/gameEngine';
import type { GameEvent } from './core/types';
import { EffectsRenderer } from './render/effectsRenderer';
import { SceneManager } from './render/sceneManager';
import { WorldRenderer } from './render/worldRenderer';
import { HudController } from './ui/hudController';
import { InputController } from './ui/inputController';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const canvasRoot = document.getElementById('canvas-root');
const hudRoot = document.getElementById('hud-root');
if (!canvasRoot || !hudRoot) {
  throw new Error('Missing #canvas-root or #hud-root in index.html');
}

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const engine = new GameEngine();
const sceneManager = new SceneManager(canvasRoot);
const worldRenderer = new WorldRenderer(sceneManager.scene, engine.getSave().selectedCharacter);
const effectsRenderer = new EffectsRenderer(sceneManager.scene, reducedMotion);
const soundEngine = new SoundEngine(engine.getSave().muted);

const dispatchEvents = (events: readonly GameEvent[]): void => {
  if (events.length === 0) return;
  const state = engine.getState();
  for (const ev of events) {
    if (ev.type === 'HOP_BLOCKED') {
      worldRenderer.triggerBlockedNudge(ev.direction);
    } else if (ev.type === 'COIN_COLLECTED') {
      hudController.pulseCoin();
    }
  }
  effectsRenderer.handleEvents(events, state, engine.getSave().selectedCharacter);
  soundEngine.handleEvents(events);
};

const handleRestart = (): void => {
  engine.restart();
  worldRenderer.reset();
  effectsRenderer.reset();
  worldRenderer.setCharacter(engine.getSave().selectedCharacter);
};

const handleCloseCharSelect = (): void => {
  const wasGameOver = engine.getState().deathReason !== null;
  engine.closeCharSelect();
  if (wasGameOver) {
    worldRenderer.reset();
    effectsRenderer.reset();
  }
  worldRenderer.setCharacter(engine.getSave().selectedCharacter);
};

const hudController = new HudController(hudRoot, {
  onStartOrHop: () => {
    soundEngine.unlock();
    dispatchEvents(engine.queueInput('UP'));
  },
  onRestart: () => {
    soundEngine.unlock();
    handleRestart();
  },
  onTogglePause: () => {
    soundEngine.unlock();
    engine.togglePause();
  },
  onToggleMute: () => {
    soundEngine.unlock();
    const muted = engine.toggleMute();
    soundEngine.setMuted(muted);
  },
  onOpenCharSelect: () => {
    soundEngine.unlock();
    engine.openCharSelect();
  },
  onCloseCharSelect: () => {
    soundEngine.unlock();
    handleCloseCharSelect();
  },
  onSelectOrUnlockCharacter: (id) => {
    soundEngine.unlock();
    const events = engine.tryUnlockOrSelectCharacter(id);
    worldRenderer.setCharacter(engine.getSave().selectedCharacter);
    dispatchEvents(events);
  },
});

const inputController = new InputController(canvasRoot, {
  onUnlockAudio: () => soundEngine.unlock(),
  onDirection: (dir) => {
    const status = engine.getState().status;
    if (status === 'READY' || status === 'PLAYING') {
      dispatchEvents(engine.queueInput(dir));
    }
  },
  onConfirm: () => {
    const status = engine.getState().status;
    if (status === 'READY' || status === 'PLAYING') {
      dispatchEvents(engine.queueInput('UP'));
    } else if (status === 'GAME_OVER') {
      handleRestart();
    } else if (status === 'PAUSED') {
      engine.togglePause();
    }
  },
  onPauseToggle: () => {
    const status = engine.getState().status;
    if (status === 'PLAYING' || status === 'PAUSED') {
      engine.togglePause();
    } else if (status === 'CHAR_SELECT') {
      handleCloseCharSelect();
    }
  },
  onMuteToggle: () => {
    const muted = engine.toggleMute();
    soundEngine.setMuted(muted);
  },
});

let lastTime = performance.now();
let elapsedTime = 0;
let rafId = 0;

const handleResize = (): void => {
  sceneManager.resize(window.innerWidth, window.innerHeight);
};

const handleVisibilityChange = (): void => {
  if (document.hidden) {
    engine.pauseIfPlaying();
  } else {
    lastTime = performance.now();
  }
};

const handleBeforeUnload = (): void => {
  cancelAnimationFrame(rafId);
  window.removeEventListener('resize', handleResize);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  inputController.destroy();
  sceneManager.dispose();
};

window.addEventListener('resize', handleResize);
document.addEventListener('visibilitychange', handleVisibilityChange);
window.addEventListener('beforeunload', handleBeforeUnload);

function frame(now: number): void {
  const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
  lastTime = now;
  elapsedTime += dt;

  const fx = effectsRenderer.update(dt);
  if (!fx.hitstopActive) {
    const events = engine.step(dt);
    dispatchEvents(events);
  }

  const state = engine.getState();
  worldRenderer.sync(state, dt, elapsedTime);

  const camX = clamp(state.player.x * 0.4, -CAM_X_CLAMP, CAM_X_CLAMP);
  sceneManager.updateCamera(camX, state.cameraRow, fx.shakeX, fx.shakeY, fx.shakeZ);
  sceneManager.render();

  hudController.sync(state, engine.getSave(), engine.isNewBest());
  rafId = requestAnimationFrame(frame);
}

// Initial render before first RAF tick for <1.5s Time to First Hop
worldRenderer.sync(engine.getState(), 0, 0);
sceneManager.updateCamera(0, 0);
sceneManager.render();
hudController.sync(engine.getState(), engine.getSave(), false);
rafId = requestAnimationFrame(frame);
