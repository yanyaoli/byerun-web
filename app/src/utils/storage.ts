export const SETTINGS_STORAGE_KEY = 'byerun.settings';
export const DB_STORAGE_KEY = 'byerun.db';

function getLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readJsonObject(storage: Storage, key: string): Record<string, any> {
  try {
    const raw = storage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeJsonObject(storage: Storage, key: string, value: Record<string, any>): void {
  try {
    if (!isPlainObject(value) || Object.keys(value).length === 0) {
      storage.removeItem(key);
      return;
    }
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式或配额异常时静默跳过
  }
}

export function readSettings<T extends Record<string, any> = Record<string, any>>(): T {
  const storage = getLocalStorage();
  if (!storage) return {} as T;
  return readJsonObject(storage, SETTINGS_STORAGE_KEY) as T;
}

export function patchSettings(patch: Record<string, any>): void {
  const storage = getLocalStorage();
  if (!storage) return;

  const current = readJsonObject(storage, SETTINGS_STORAGE_KEY);
  const next = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete next[key];
    } else {
      next[key] = value;
    }
  }
  writeJsonObject(storage, SETTINGS_STORAGE_KEY, next);
}

export function readDbNamespace<T extends Record<string, any> = Record<string, any>>(
  namespace: string,
): T | null {
  const storage = getLocalStorage();
  if (!storage) return null;

  const db = readJsonObject(storage, DB_STORAGE_KEY);
  const section = db[namespace];
  return isPlainObject(section) ? (section as T) : null;
}

export function writeDbNamespace(namespace: string, value: Record<string, any> | null): void {
  const storage = getLocalStorage();
  if (!storage) return;

  const db = readJsonObject(storage, DB_STORAGE_KEY);
  if (!value || !isPlainObject(value) || Object.keys(value).length === 0) {
    delete db[namespace];
  } else {
    db[namespace] = value;
  }
  writeJsonObject(storage, DB_STORAGE_KEY, db);
}

export function patchDbNamespace(namespace: string, patch: Record<string, any>): void {
  const storage = getLocalStorage();
  if (!storage) return;

  const db = readJsonObject(storage, DB_STORAGE_KEY);
  const current = isPlainObject(db[namespace]) ? db[namespace] : {};
  const next = { ...current };

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete next[key];
    } else {
      next[key] = value;
    }
  }

  if (Object.keys(next).length === 0) {
    delete db[namespace];
  } else {
    db[namespace] = next;
  }
  writeJsonObject(storage, DB_STORAGE_KEY, db);
}

/**
 * 为 pinia-plugin-persistedstate 提供按命名空间隔离的同步 Storage 适配器，
 * 将多个 store 统一持久化到 byerun.db[namespace] 下。
 */
export function createDbNamespaceStorage(namespace: string) {
  return {
    getItem(_key: string): string | null {
      const data = readDbNamespace(namespace);
      if (!data) return null;
      try {
        return JSON.stringify(data);
      } catch {
        return null;
      }
    },
    setItem(_key: string, value: string): void {
      try {
        const parsed = JSON.parse(value);
        writeDbNamespace(namespace, isPlainObject(parsed) ? parsed : null);
      } catch {
        // 序列化异常时跳过写入
      }
    },
  };
}
