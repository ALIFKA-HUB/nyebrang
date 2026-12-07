import { CHARACTER_MAP, SAVE_KEY, VALID_CHARACTER_IDS } from './constants';
import type { CharacterId, SaveDataV1, StorageLike } from './types';

function isValidCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && (VALID_CHARACTER_IDS as readonly string[]).includes(value);
}

function getDefaultStorage(): StorageLike | undefined {
  try {
    const candidate = (globalThis as { localStorage?: StorageLike }).localStorage;
    return candidate && typeof candidate.getItem === 'function' ? candidate : undefined;
  } catch {
    return undefined;
  }
}

export function createDefaultSave(): SaveDataV1 {
  return {
    version: 1,
    highScore: 0,
    coins: 0,
    unlockedCharacters: ['ayam'],
    selectedCharacter: 'ayam',
    muted: false,
  };
}

export function normalizeSave(raw: unknown): SaveDataV1 {
  if (!raw || typeof raw !== 'object') {
    return createDefaultSave();
  }
  const obj = raw as Record<string, unknown>;
  const highScore =
    typeof obj.highScore === 'number' && Number.isFinite(obj.highScore) && obj.highScore >= 0
      ? Math.floor(obj.highScore)
      : 0;
  const coins =
    typeof obj.coins === 'number' && Number.isFinite(obj.coins) && obj.coins >= 0
      ? Math.floor(obj.coins)
      : 0;

  const unlockedSet = new Set<CharacterId>(['ayam']);
  if (Array.isArray(obj.unlockedCharacters)) {
    for (const item of obj.unlockedCharacters) {
      if (isValidCharacterId(item)) {
        unlockedSet.add(item);
      }
    }
  }
  const unlockedCharacters = VALID_CHARACTER_IDS.filter((id) => unlockedSet.has(id));
  const selectedCharacter =
    isValidCharacterId(obj.selectedCharacter) && unlockedSet.has(obj.selectedCharacter)
      ? obj.selectedCharacter
      : 'ayam';
  const muted = typeof obj.muted === 'boolean' ? obj.muted : false;

  return {
    version: 1,
    highScore,
    coins,
    unlockedCharacters,
    selectedCharacter,
    muted,
  };
}

export function loadSave(storage: StorageLike | undefined = getDefaultStorage()): SaveDataV1 {
  if (!storage) return createDefaultSave();
  try {
    const text = storage.getItem(SAVE_KEY);
    if (!text) return createDefaultSave();
    const parsed: unknown = JSON.parse(text);
    return normalizeSave(parsed);
  } catch {
    return createDefaultSave();
  }
}

export function saveProgress(
  data: SaveDataV1,
  storage: StorageLike | undefined = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const normalized = normalizeSave(data);
    storage.setItem(SAVE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function unlockCharacter(
  save: SaveDataV1,
  id: CharacterId,
): { save: SaveDataV1; unlocked: boolean } {
  if (save.unlockedCharacters.includes(id)) {
    return {
      save: { ...save, selectedCharacter: id },
      unlocked: false,
    };
  }
  const spec = CHARACTER_MAP[id];
  if (save.coins < spec.price) {
    return { save, unlocked: false };
  }
  const unlockedSet = new Set<CharacterId>([...save.unlockedCharacters, id]);
  const unlockedCharacters = VALID_CHARACTER_IDS.filter((cid) => unlockedSet.has(cid));
  return {
    save: {
      ...save,
      coins: save.coins - spec.price,
      unlockedCharacters,
      selectedCharacter: id,
    },
    unlocked: true,
  };
}

export function selectCharacter(save: SaveDataV1, id: CharacterId): SaveDataV1 {
  if (!save.unlockedCharacters.includes(id)) return save;
  return { ...save, selectedCharacter: id };
}

export function toggleMute(save: SaveDataV1): SaveDataV1 {
  return { ...save, muted: !save.muted };
}
