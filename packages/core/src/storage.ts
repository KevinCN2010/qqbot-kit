import { FileKVStore, MemoryKVStore, kvSessionPersistence } from "@tencent-connect/qqbot-nodejs";
import type { KVStore } from "@tencent-connect/qqbot-nodejs";
import { resolve } from "node:path";
import type { StorageConfig } from "./types.js";

export interface ScopedStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set<T = unknown>(key: string, value: T, ttlMs?: number): Promise<void>;
  delete(key: string): Promise<boolean>;
  has(key: string): Promise<boolean>;
  keys(prefix?: string): Promise<string[]>;
}

export interface StorageService {
  readonly store: KVStore;
  scope(name: string): ScopedStorage;
  sessionPersistence(accountId: string): ReturnType<typeof kvSessionPersistence>;
  flush(): Promise<void>;
}

class ScopedKV implements ScopedStorage {
  constructor(
    private readonly store: KVStore,
    private readonly prefix: string,
  ) {}

  private key(key: string): string {
    return `${this.prefix}:${key}`;
  }

  async get<T = unknown>(key: string): Promise<T | undefined> {
    return this.store.get<T>(this.key(key));
  }

  async set<T = unknown>(key: string, value: T, ttlMs?: number): Promise<void> {
    await this.store.set(this.key(key), value, ttlMs);
  }

  async delete(key: string): Promise<boolean> {
    return this.store.delete(this.key(key));
  }

  async has(key: string): Promise<boolean> {
    if (this.store.has) return this.store.has(this.key(key));
    return (await this.store.get(this.key(key))) !== undefined;
  }

  async keys(prefix?: string): Promise<string[]> {
    if (!this.store.keys) return [];
    const keys = await this.store.keys(this.key(prefix ?? ""));
    const base = `${this.prefix}:`;
    return keys.map((key) => (key.startsWith(base) ? key.slice(base.length) : key));
  }
}

export function createStorage(config: StorageConfig = {}, cwd = process.cwd()): StorageService {
  const driver = config.driver ?? "file";
  let store: KVStore;
  let fileStore: FileKVStore | undefined;

  if (driver === "memory") {
    store = new MemoryKVStore();
  } else {
    fileStore = new FileKVStore({
      dir: resolve(cwd, config.dir ?? ".qqbot"),
      fileName: config.fileName ?? "kv.json",
    });
    store = fileStore;
  }

  return {
    store,
    scope: (name) => new ScopedKV(store, `plugin:${name}`),
    sessionPersistence: (accountId) =>
      kvSessionPersistence({ store, accountId, prefix: "qqbot:session:" }),
    flush: async () => {
      fileStore?.flush();
    },
  };
}
