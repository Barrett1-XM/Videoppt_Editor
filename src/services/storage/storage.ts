/**
 * 存储适配器。现在用浏览器本地存储；以后换成云端、桌面端文件系统，只需要再实现一个 adapter。
 */
export interface StorageAdapter {
  read(key: string): string | null;
  write(key: string, value: string): void;
}

export const localStorageAdapter: StorageAdapter = {
  read(key) { try { return localStorage.getItem(key); } catch { return null; } },
  write(key, value) { try { localStorage.setItem(key, value); } catch { /* 空间满或被禁用：不影响编辑 */ } },
};

export const memoryAdapter = (): StorageAdapter => {
  const m = new Map<string, string>();
  return { read: (k) => m.get(k) ?? null, write: (k, v) => { m.set(k, v); } };
};
