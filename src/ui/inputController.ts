import type { Direction } from '../core/types';

export interface InputCallbacks {
  onUnlockAudio: () => void;
  onDirection: (dir: Direction) => void;
  onConfirm: () => void;
  onPauseToggle: () => void;
  onMuteToggle: () => void;
}

const SWIPE_THRESHOLD_PX = 24;

export class InputController {
  private readonly target: HTMLElement;
  private readonly callbacks: InputCallbacks;
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;

  constructor(target: HTMLElement, callbacks: InputCallbacks) {
    this.target = target;
    this.callbacks = callbacks;

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);
    window.addEventListener('blur', this.handlePointerCancel);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.target.addEventListener('pointerdown', this.handlePointerDown);
    this.target.addEventListener('pointerup', this.handlePointerUp);
    this.target.addEventListener('pointercancel', this.handlePointerCancel);
    this.target.addEventListener('lostpointercapture', this.handlePointerCancel);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
    window.removeEventListener('blur', this.handlePointerCancel);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.target.removeEventListener('pointerdown', this.handlePointerDown);
    this.target.removeEventListener('pointerup', this.handlePointerUp);
    this.target.removeEventListener('pointercancel', this.handlePointerCancel);
    this.target.removeEventListener('lostpointercapture', this.handlePointerCancel);
    this.pointerId = null;
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    this.callbacks.onUnlockAudio();

    if (event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key;
    const lower = key.toLowerCase();

    if (key === 'ArrowUp' || lower === 'w') {
      event.preventDefault();
      this.callbacks.onDirection('UP');
    } else if (key === 'ArrowDown' || lower === 's') {
      event.preventDefault();
      this.callbacks.onDirection('DOWN');
    } else if (key === 'ArrowLeft' || lower === 'a') {
      event.preventDefault();
      this.callbacks.onDirection('LEFT');
    } else if (key === 'ArrowRight' || lower === 'd') {
      event.preventDefault();
      this.callbacks.onDirection('RIGHT');
    } else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      this.callbacks.onConfirm();
    } else if (lower === 'p' || key === 'Escape') {
      event.preventDefault();
      this.callbacks.onPauseToggle();
    } else if (lower === 'm') {
      event.preventDefault();
      this.callbacks.onMuteToggle();
    }
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.callbacks.onUnlockAudio();
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const el = event.target as HTMLElement | null;
    if (el && el.closest('[data-ui-interactive]')) {
      return;
    }

    if (this.pointerId !== null) return;

    this.pointerId = event.pointerId;
    this.startX = event.clientX;
    this.startY = event.clientY;
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (this.pointerId !== event.pointerId) return;
    this.pointerId = null;

    const dx = event.clientX - this.startX;
    const dy = event.clientY - this.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (absX < SWIPE_THRESHOLD_PX && absY < SWIPE_THRESHOLD_PX) {
      this.callbacks.onConfirm();
      return;
    }

    if (absX > absY) {
      this.callbacks.onDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      this.callbacks.onDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  };

  private handlePointerCancel = (): void => {
    this.pointerId = null;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.pointerId = null;
    }
  };
}
