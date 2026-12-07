import { CHARACTER_LIST, getDeathMessage } from '../core/constants';
import type { CharacterId, GameState, SaveDataV1 } from '../core/types';

export interface HudCallbacks {
  onStartOrHop: () => void;
  onRestart: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onOpenCharSelect: () => void;
  onCloseCharSelect: () => void;
  onSelectOrUnlockCharacter: (id: CharacterId) => void;
}

export class HudController {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private readonly topScoreEl: HTMLElement;
  private readonly bestScoreEl: HTMLElement;
  private readonly coinPillEl: HTMLElement;
  private readonly coinValueEl: HTMLElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly titleLayer: HTMLElement;
  private readonly charCountBtn: HTMLButtonElement;

  private readonly pauseLayer: HTMLElement;
  private readonly pauseMuteBtn: HTMLButtonElement;

  private readonly gameOverLayer: HTMLElement;
  private readonly newBestBadge: HTMLElement;
  private readonly deathMsgEl: HTMLElement;
  private readonly finalScoreEl: HTMLElement;
  private readonly finalBestEl: HTMLElement;
  private readonly sessionCoinsEl: HTMLElement;

  private readonly charLayer: HTMLElement;
  private readonly charCoinsEl: HTMLElement;
  private readonly charGridEl: HTMLElement;

  private lastSignature = '';
  private lastScore = 0;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.root.innerHTML = this.buildTemplate();

    this.topScoreEl = this.q('#hud-score');
    this.bestScoreEl = this.q('#hud-best');
    this.coinPillEl = this.q('#hud-coin-pill');
    this.coinValueEl = this.q('#hud-coin-value');
    this.pauseBtn = this.q('#btn-pause');
    this.muteBtn = this.q('#btn-mute');

    this.titleLayer = this.q('#layer-title');
    this.charCountBtn = this.q('#btn-open-chars-title');

    this.pauseLayer = this.q('#layer-pause');
    this.pauseMuteBtn = this.q('#btn-pause-mute');

    this.gameOverLayer = this.q('#layer-gameover');
    this.newBestBadge = this.q('#badge-new-best');
    this.deathMsgEl = this.q('#go-death-msg');
    this.finalScoreEl = this.q('#go-score');
    this.finalBestEl = this.q('#go-best');
    this.sessionCoinsEl = this.q('#go-session-coins');

    this.charLayer = this.q('#layer-chars');
    this.charCoinsEl = this.q('#char-modal-coins');
    this.charGridEl = this.q('#char-grid');

    this.bindEvents();
  }

  pulseCoin(): void {
    this.coinPillEl.classList.remove('is-pop');
    void this.coinPillEl.offsetWidth;
    this.coinPillEl.classList.add('is-pop');
  }

  sync(state: Readonly<GameState>, save: Readonly<SaveDataV1>, isNewBest: boolean): void {
    const signature = [
      state.status,
      state.score,
      state.sessionCoins,
      state.deathReason ?? '',
      state.deathEntityKind ?? '',
      save.highScore,
      save.coins,
      save.muted ? '1' : '0',
      save.selectedCharacter,
      save.unlockedCharacters.join(','),
      isNewBest ? '1' : '0',
    ].join('|');

    if (signature === this.lastSignature) return;
    this.lastSignature = signature;

    const showPlayingHud =
      state.status === 'PLAYING' || state.status === 'PAUSED' || state.status === 'DYING';
    this.topScoreEl.textContent = String(state.score);
    this.topScoreEl.hidden = !showPlayingHud;

    if (state.status === 'PLAYING' && state.score > this.lastScore) {
      this.topScoreEl.classList.remove('is-bump');
      void this.topScoreEl.offsetWidth;
      this.topScoreEl.classList.add('is-bump');
    }
    this.lastScore = state.score;

    this.bestScoreEl.textContent = `BEST ${save.highScore}`;
    this.coinValueEl.textContent = String(save.coins);

    const canPause = state.status === 'PLAYING' || state.status === 'PAUSED';
    this.pauseBtn.hidden = !canPause;
    this.pauseBtn.textContent = state.status === 'PAUSED' ? '▶' : '❚❚';
    this.pauseBtn.setAttribute('aria-label', state.status === 'PAUSED' ? 'Lanjutkan' : 'Jeda');
    this.pauseBtn.setAttribute('aria-pressed', state.status === 'PAUSED' ? 'true' : 'false');

    this.muteBtn.textContent = save.muted ? '🔇' : '🔊';
    this.muteBtn.setAttribute('aria-label', save.muted ? 'Nyalakan Suara' : 'Matikan Suara');
    this.muteBtn.setAttribute('aria-pressed', save.muted ? 'true' : 'false');
    this.pauseMuteBtn.textContent = save.muted ? 'Suara: Mati (M)' : 'Suara: Nyala (M)';

    this.titleLayer.hidden = state.status !== 'READY';
    this.charCountBtn.textContent = `Pilih Karakter (${save.unlockedCharacters.length}/${CHARACTER_LIST.length})`;

    this.pauseLayer.hidden = state.status !== 'PAUSED';
    this.gameOverLayer.hidden = state.status !== 'GAME_OVER';
    this.charLayer.hidden = state.status !== 'CHAR_SELECT';

    if (state.status === 'GAME_OVER') {
      this.newBestBadge.hidden = !isNewBest;
      this.deathMsgEl.textContent = `"${getDeathMessage(state.deathReason, state.deathEntityKind)}"`;
      this.finalScoreEl.textContent = String(state.score);
      this.finalBestEl.textContent = String(save.highScore);
      this.sessionCoinsEl.textContent = `+${state.sessionCoins}`;
    }

    if (state.status === 'CHAR_SELECT') {
      this.charCoinsEl.textContent = String(save.coins);
      this.renderCharacterCards(save);
    }
  }

  private renderCharacterCards(save: Readonly<SaveDataV1>): void {
    this.charGridEl.innerHTML = CHARACTER_LIST.map((spec) => {
      const unlocked = save.unlockedCharacters.includes(spec.id);
      const selected = save.selectedCharacter === spec.id;
      const affordable = save.coins >= spec.price;
      const actionLabel = selected
        ? 'DIPAKAI'
        : unlocked
          ? 'PILIH'
          : `BUKA (${spec.price})`;
      const btnClass = selected
        ? 'btn-voxel btn-selected btn-card-action'
        : unlocked
          ? 'btn-voxel btn-primary btn-card-action'
          : affordable
            ? 'btn-voxel btn-gold btn-card-action'
            : 'btn-voxel btn-locked btn-card-action';

      return `
        <article class="char-card ${selected ? 'is-selected' : ''}" data-ui-interactive>
          <div class="voxel-avatar" aria-hidden="true">
            <span class="vox-head" style="background:${spec.primaryHex}"></span>
            <span class="vox-accent" style="background:${spec.accentHex}"></span>
            <span class="vox-detail" style="background:${spec.detailHex}"></span>
          </div>
          <div class="char-name">${spec.name}</div>
          <button
            type="button"
            class="${btnClass}"
            data-char-id="${spec.id}"
            data-ui-interactive
            aria-pressed="${selected ? 'true' : 'false'}"
            ${!unlocked && !affordable ? 'disabled' : ''}
          >${actionLabel}</button>
        </article>
      `;
    }).join('');
  }

  private bindEvents(): void {
    const stopAndRun = (el: HTMLElement, fn: () => void) => {
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (e.detail > 0) {
          el.blur();
        }
        fn();
      });
    };

    const stopBackdropLeak = (el: HTMLElement) => {
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => e.stopPropagation());
    };

    stopBackdropLeak(this.pauseLayer);
    stopBackdropLeak(this.gameOverLayer);
    stopBackdropLeak(this.charLayer);

    stopAndRun(this.pauseBtn, () => this.callbacks.onTogglePause());
    stopAndRun(this.muteBtn, () => this.callbacks.onToggleMute());
    stopAndRun(this.q('#btn-start-title'), () => this.callbacks.onStartOrHop());
    stopAndRun(this.charCountBtn, () => this.callbacks.onOpenCharSelect());
    stopAndRun(this.q('#btn-resume'), () => this.callbacks.onTogglePause());
    stopAndRun(this.q('#btn-pause-restart'), () => this.callbacks.onRestart());
    stopAndRun(this.pauseMuteBtn, () => this.callbacks.onToggleMute());
    stopAndRun(this.q('#btn-replay'), () => this.callbacks.onRestart());
    stopAndRun(this.q('#btn-open-chars-go'), () => this.callbacks.onOpenCharSelect());
    stopAndRun(this.q('#btn-close-chars'), () => this.callbacks.onCloseCharSelect());

    this.charGridEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.charGridEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-char-id]');
      if (!btn || btn.disabled) return;
      if (e.detail > 0) {
        btn.blur();
      }
      const id = btn.dataset.charId as CharacterId;
      this.callbacks.onSelectOrUnlockCharacter(id);
    });
  }

  private q<T extends HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) throw new Error(`Missing HUD element: ${selector}`);
    return el;
  }

  private buildTemplate(): string {
    return `
      <header class="hud-top">
        <div class="hud-left">
          <div id="hud-score" class="score-display" aria-live="polite" hidden>0</div>
          <div id="hud-best" class="best-pill">BEST 0</div>
        </div>
        <div class="hud-right">
          <div id="hud-coin-pill" class="coin-pill" aria-label="Saldo Koin">
            <span class="coin-dot" aria-hidden="true"></span>
            <span id="hud-coin-value">0</span>
          </div>
          <button id="btn-pause" class="btn-icon" type="button" aria-label="Jeda" aria-pressed="false" data-ui-interactive hidden>❚❚</button>
          <button id="btn-mute" class="btn-icon" type="button" aria-label="Matikan Suara" aria-pressed="false" data-ui-interactive>🔊</button>
        </div>
      </header>

      <section id="layer-title" class="overlay overlay-title">
        <div class="title-header">
          <h1 class="game-logo">NYEBRANG!</h1>
          <p class="game-subtitle">Jalanan Kota Nusantara 3D</p>
        </div>
        <div class="title-actions">
          <button id="btn-start-title" class="btn-voxel btn-primary btn-cta" type="button" data-ui-interactive>
            TAP / SPASI UNTUK MULAI
          </button>
          <button id="btn-open-chars-title" class="btn-voxel btn-cream" type="button" data-ui-interactive>
            Pilih Karakter (1/5)
          </button>
        </div>
      </section>

      <section id="layer-pause" class="overlay overlay-dim" data-ui-interactive hidden>
        <div class="arcade-card" role="dialog" aria-modal="true" aria-labelledby="pause-title" data-ui-interactive>
          <h2 id="pause-title" class="card-title">JEDA</h2>
          <div class="card-stack">
            <button id="btn-resume" class="btn-voxel btn-primary" type="button" data-ui-interactive>Lanjutkan (P / Esc)</button>
            <button id="btn-pause-restart" class="btn-voxel btn-cream" type="button" data-ui-interactive>Ulangi Sesi</button>
            <button id="btn-pause-mute" class="btn-voxel btn-cream" type="button" data-ui-interactive>Suara: Nyala (M)</button>
          </div>
        </div>
      </section>

      <section id="layer-gameover" class="overlay overlay-dim" data-ui-interactive hidden>
        <div class="arcade-card" role="dialog" aria-modal="true" aria-labelledby="gameover-title" data-ui-interactive>
          <div id="badge-new-best" class="ribbon-best" hidden>★ REKOR BARU! ★</div>
          <h2 id="gameover-title" class="card-title">GAME OVER</h2>
          <p id="go-death-msg" class="death-quote">"Kena seruduk Angkot!"</p>
          <div class="stat-grid">
            <div class="stat-box">
              <span class="stat-label">SKOR</span>
              <strong id="go-score" class="stat-val">0</strong>
            </div>
            <div class="stat-box">
              <span class="stat-label">BEST</span>
              <strong id="go-best" class="stat-val">0</strong>
            </div>
            <div class="stat-box stat-coin">
              <span class="stat-label">KOIN SESI</span>
              <strong id="go-session-coins" class="stat-val">+0</strong>
            </div>
          </div>
          <div class="card-stack">
            <button id="btn-replay" class="btn-voxel btn-primary" type="button" data-ui-interactive>MAIN LAGI (Spasi)</button>
            <button id="btn-open-chars-go" class="btn-voxel btn-gold" type="button" data-ui-interactive>PILIH KARAKTER</button>
          </div>
        </div>
      </section>

      <section id="layer-chars" class="overlay overlay-dim" data-ui-interactive hidden>
        <div class="arcade-card arcade-card-wide" role="dialog" aria-modal="true" aria-labelledby="chars-title" data-ui-interactive>
          <div class="modal-head">
            <h2 id="chars-title" class="card-title">KARAKTER VOXEL</h2>
            <div class="coin-pill" aria-label="Saldo Koin">
              <span class="coin-dot" aria-hidden="true"></span>
              <span id="char-modal-coins">0</span>
            </div>
          </div>
          <div id="char-grid" class="char-grid"></div>
          <button id="btn-close-chars" class="btn-voxel btn-cream" type="button" data-ui-interactive>Tutup</button>
        </div>
      </section>
    `;
  }
}
