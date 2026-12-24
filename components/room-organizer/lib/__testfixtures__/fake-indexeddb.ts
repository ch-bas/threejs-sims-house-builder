/**
 * A small IndexedDB and Web Locks for tests: databases with key-path object
 * stores, the requests the image store, the model store and the clean-up
 * make, and transactions that complete once a task passes with no request
 * waiting, as the real ones do (a request after that throws). Not a full
 * implementation: no indexes, cursors or key ranges, and an aborted
 * transaction does not take its writes back.
 */

type Handler = ((event: { oldVersion?: number; preventDefault(): void }) => void) | null;

interface FakeRequest {
  result: unknown;
  error: DOMException | null;
  transaction: { abort(): void } | null;
  onsuccess: Handler;
  onerror: Handler;
  onupgradeneeded: Handler;
  onblocked: Handler;
}

interface StoreData {
  keyPath: string;
  records: Map<string, unknown>;
}

interface DatabaseData {
  version: number;
  stores: Map<string, StoreData>;
}

export interface FakeIndexedDb {
  factory: IDBFactory;
  /** The databases that exist, by name. */
  names(): string[];
  /** Makes the database and object store if need be, and puts `records` in. */
  seed(database: string, objectStore: string, records: readonly Record<string, unknown>[], keyPath?: string): void;
  /** The keys in an object store; none when it doesn't exist. */
  keys(database: string, objectStore: string): string[];
  /** Connections opened and not closed. */
  openConnections(): number;
  /** The mode of every transaction started, in order. */
  transactions: IDBTransactionMode[];
}

const EVENT = { preventDefault: (): void => undefined };

/** A stored copy. Not `structuredClone`: under jsdom its ArrayBuffer comes from another realm and fails `instanceof`. */
function copyOf<T>(value: T): T {
  if (value instanceof ArrayBuffer) return value.slice(0) as T;
  if (Array.isArray(value)) return value.map((each: unknown) => copyOf(each)) as T;
  if (typeof value === 'object' && value !== null) return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, copyOf(each as unknown)])) as T;
  return value;
}

function newRequest(): FakeRequest {
  return { result: undefined, error: null, transaction: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
}

export function createFakeIndexedDb(): FakeIndexedDb {
  const databases = new Map<string, DatabaseData>();
  const transactions: IDBTransactionMode[] = [];
  let open = 0;

  const beginTransaction = (data: DatabaseData, name: string, mode: IDBTransactionMode): unknown => {
    const store = data.stores.get(name);
    if (!store) throw new DOMException(`No object store ${name}`, 'NotFoundError');
    transactions.push(mode);
    let waiting = 0;
    let finished = false;
    const transaction = {
      mode,
      error: null as DOMException | null,
      oncomplete: null as Handler,
      onabort: null as Handler,
      objectStore: () => objectStore,
      abort(): void {
        if (finished) return;
        finished = true;
        transaction.error = new DOMException('Aborted', 'AbortError');
        transaction.onabort?.(EVENT);
      },
    };
    // A task later: the continuations of the request just answered ran in between.
    const settle = (): void => {
      setTimeout(() => {
        if (finished || waiting > 0) return;
        finished = true;
        transaction.oncomplete?.(EVENT);
      }, 0);
    };
    const request = (run: () => unknown, writes = false): FakeRequest => {
      if (finished) throw new DOMException('The transaction has finished', 'TransactionInactiveError');
      if (writes && mode === 'readonly') throw new DOMException('Read only', 'ReadOnlyError');
      const made = newRequest();
      waiting += 1;
      setTimeout(() => {
        waiting -= 1;
        if (finished) return;
        made.result = run();
        made.onsuccess?.(EVENT);
        settle();
      }, 0);
      return made;
    };
    const objectStore = {
      get: (key: string) => request(() => copyOf(store.records.get(key))),
      getAll: () => request(() => [...store.records.values()].map((record) => copyOf(record))),
      getAllKeys: () => request(() => [...store.records.keys()]),
      put: (record: Record<string, unknown>) => {
        const copy = copyOf(record);
        return request(() => void store.records.set(String(copy[store.keyPath]), copy), true);
      },
      delete: (key: string) => request(() => void store.records.delete(key), true),
    };
    settle();
    return transaction;
  };

  const connect = (data: DatabaseData, upgrading: () => boolean): unknown => {
    let closed = false;
    open += 1;
    return {
      onversionchange: null,
      onclose: null,
      objectStoreNames: { contains: (name: string) => data.stores.has(name) },
      createObjectStore(name: string, options: { keyPath: string }): void {
        if (!upgrading()) throw new DOMException('Not upgrading', 'InvalidStateError');
        data.stores.set(name, { keyPath: options.keyPath, records: new Map() });
      },
      transaction(name: string, mode: IDBTransactionMode = 'readonly'): unknown {
        if (closed) throw new DOMException('Closed', 'InvalidStateError');
        return beginTransaction(data, name, mode);
      },
      close(): void {
        if (!closed) open -= 1;
        closed = true;
      },
    };
  };

  const factory = {
    open(name: string, version?: number): FakeRequest {
      const made = newRequest();
      setTimeout(() => {
        const existing = databases.get(name);
        const wanted = version ?? existing?.version ?? 1;
        if (existing && wanted < existing.version) {
          made.error = new DOMException('Newer', 'VersionError');
          made.onerror?.(EVENT);
          return;
        }
        if (!existing || wanted > existing.version) {
          const draft: DatabaseData = { version: wanted, stores: new Map(existing?.stores) };
          let upgrading = true;
          let aborted = false;
          const connection = connect(draft, () => upgrading) as { close(): void };
          made.result = connection;
          made.transaction = {
            abort: () => {
              aborted = true;
            },
          };
          made.onupgradeneeded?.({ ...EVENT, oldVersion: existing?.version ?? 0 });
          upgrading = false;
          made.transaction = null;
          if (aborted) {
            // Nothing is created: the database stays as it was, or absent.
            connection.close();
            made.result = undefined;
            made.error = new DOMException('Aborted', 'AbortError');
            made.onerror?.(EVENT);
            return;
          }
          databases.set(name, draft);
        } else {
          made.result = connect(existing, () => false);
        }
        made.onsuccess?.(EVENT);
      }, 0);
      return made;
    },
  };

  return {
    factory: factory as unknown as IDBFactory,
    names: () => [...databases.keys()],
    seed(database, objectStore, records, keyPath = 'ref') {
      const data = databases.get(database) ?? { version: 1, stores: new Map<string, StoreData>() };
      databases.set(database, data);
      const store = data.stores.get(objectStore) ?? { keyPath, records: new Map<string, unknown>() };
      data.stores.set(objectStore, store);
      for (const record of records) store.records.set(String(record[store.keyPath]), copyOf(record));
    },
    keys: (database, objectStore) => [...(databases.get(database)?.stores.get(objectStore)?.records.keys() ?? [])],
    openConnections: () => open,
    transactions,
  };
}

/** The Web Locks a page holds: `request` keeps a lock while its callback's promise is open. */
export function createFakeLocks(): LockManager & { requests: number } {
  const held: { name: string }[] = [];
  const locks = {
    requests: 0,
    request(name: string, _options: LockOptions, callback: () => Promise<unknown>): Promise<unknown> {
      locks.requests += 1;
      const lock = { name };
      held.push(lock);
      return callback().finally(() => void held.splice(held.indexOf(lock), 1));
    },
    query: () => Promise.resolve({ held: held.map((lock) => ({ ...lock, mode: 'shared' })), pending: [] }),
  };
  return locks as unknown as LockManager & { requests: number };
}
