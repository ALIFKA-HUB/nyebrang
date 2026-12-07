import { describe, expect, it } from 'vitest';
import {
  createDefaultSave,
  loadSave,
  saveProgress,
  selectCharacter,
  toggleMute,
  unlockCharacter,
} from '../core/saveStore';
import { SAVE_KEY } from '../core/constants';
import type { StorageLike } from '../core/types';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe('saveStore', () => {
  it('saves and loads valid SaveDataV1 cleanly', () => {
    const storage = createMemoryStorage();
    const initial = {
      ...createDefaultSave(),
      highScore: 42,
      coins: 80,
      unlockedCharacters: ['ayam', 'bebek'] as const,
      selectedCharacter: 'bebek' as const,
      muted: true,
    };

    expect(saveProgress({ ...initial, unlockedCharacters: [...initial.unlockedCharacters] }, storage)).toBe(true);
    expect(loadSave(storage)).toEqual({
      version: 1,
      highScore: 42,
      coins: 80,
      unlockedCharacters: ['ayam', 'bebek'],
      selectedCharacter: 'bebek',
      muted: true,
    });
  });

  it('recovers smoothly from malformed JSON and tampered field types', () => {
    const brokenJson = createMemoryStorage({ [SAVE_KEY]: '{not-valid-json' });
    expect(loadSave(brokenJson)).toEqual(createDefaultSave());

    const tampered = createMemoryStorage({
      [SAVE_KEY]: JSON.stringify({
        version: 99,
        highScore: -10,
        coins: 'abc',
        unlockedCharacters: ['bebek', 'hack'],
        selectedCharacter: 'hack',
        muted: 'yes',
      }),
    });
    expect(loadSave(tampered)).toEqual({
      version: 1,
      highScore: 0,
      coins: 0,
      unlockedCharacters: ['ayam', 'bebek'],
      selectedCharacter: 'ayam',
      muted: false,
    });
  });

  it('does not throw when storage throws QuotaExceededError or SecurityError', () => {
    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError: storage blocked');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };

    expect(loadSave(throwingStorage)).toEqual(createDefaultSave());
    expect(saveProgress(createDefaultSave(), throwingStorage)).toBe(false);
  });

  it('makes unlockCharacter idempotent on double-click and blocks insufficient coins', () => {
    const poor = { ...createDefaultSave(), coins: 10 };
    const denied = unlockCharacter(poor, 'bebek');
    expect(denied.unlocked).toBe(false);
    expect(denied.save.coins).toBe(10);

    const rich = { ...createDefaultSave(), coins: 60 };
    const first = unlockCharacter(rich, 'bebek');
    expect(first.unlocked).toBe(true);
    expect(first.save.coins).toBe(35);
    expect(first.save.unlockedCharacters).toContain('bebek');
    expect(first.save.selectedCharacter).toBe('bebek');

    const second = unlockCharacter(first.save, 'bebek');
    expect(second.unlocked).toBe(false);
    expect(second.save.coins).toBe(35);
  });

  it('selectCharacter only selects unlocked characters and toggleMute flips muted', () => {
    const base = createDefaultSave();
    expect(selectCharacter(base, 'robot').selectedCharacter).toBe('ayam');
    const toggled = toggleMute(base);
    expect(toggled.muted).toBe(true);
  });
});
