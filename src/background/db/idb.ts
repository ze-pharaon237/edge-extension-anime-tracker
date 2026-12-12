import { normalizeStoredEpisode } from '../../shared/validate';

export const DB_NAME = 'animeTracker';
export const DB_VERSION = 3;
export const STORE_EPISODES = 'episodes';

let connection: Promise<IDBDatabase> | null = null;

function ensureIndex(store: IDBObjectStore, name: string, keyPath: string, unique: boolean): void {
  if (!store.indexNames.contains(name)) store.createIndex(name, keyPath, { unique });
}

/** v2 → v3 : ajoute animeKey / episodeNumber / player, normalise les dates et les contextes. */
function migrateRecords(store: IDBObjectStore): void {
  const request = store.openCursor();
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    const id = typeof cursor.primaryKey === 'number' ? cursor.primaryKey : Number(cursor.primaryKey);
    const migrated = normalizeStoredEpisode(cursor.value, id, Date.now());
    if (migrated) cursor.update(migrated);
    else cursor.delete();
    cursor.continue();
  };
}

function upgrade(request: IDBOpenDBRequest, oldVersion: number): void {
  const db = request.result;
  const transaction = request.transaction;
  if (!transaction) throw new Error('Transaction de migration absente.');

  const store = db.objectStoreNames.contains(STORE_EPISODES)
    ? transaction.objectStore(STORE_EPISODES)
    : db.createObjectStore(STORE_EPISODES, { keyPath: 'id', autoIncrement: true });

  ensureIndex(store, 'url', 'url', true);
  ensureIndex(store, 'site', 'site', false);
  ensureIndex(store, 'animeKey', 'animeKey', false);
  ensureIndex(store, 'updatedAt', 'updatedAt', false);
  ensureIndex(store, 'createdAt', 'createdAt', false);

  if (oldVersion > 0 && oldVersion < 3) migrateRecords(store);
}

/** Connexion unique et mise en cache (l'ancienne version ouvrait une connexion par appel). */
export function openDatabase(): Promise<IDBDatabase> {
  if (connection) return connection;

  const created = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => upgrade(request, event.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      const reset = (): void => {
        connection = null;
      };
      db.onversionchange = () => {
        db.close();
        reset();
      };
      db.onclose = reset;
      resolve(db);
    };
    request.onerror = () => {
      connection = null;
      reject(request.error ?? new Error('Ouverture IndexedDB impossible.'));
    };
    request.onblocked = () => {
      connection = null;
      reject(new Error('Ouverture IndexedDB bloquée par une autre connexion.'));
    };
  });

  connection = created;
  return created;
}

export function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Requête IndexedDB en échec.'));
  });
}

export function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Transaction IndexedDB en échec.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Transaction IndexedDB annulée.'));
  });
}
