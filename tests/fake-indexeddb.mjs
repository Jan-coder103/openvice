// Minimal IndexedDB fake for city-store tests: versioned open/upgrade
// (incl. VersionError on downgrade), add() constraints, cursors,
// serialized transactions (one at a time per database, like overlapping
// readwrite scopes in a real browser) with completion/abort rollback,
// blocked upgrades. Only the surface src/editor/city-store.ts uses.
export function createFakeIndexedDb() {
  const databases = new Map();
  const stats = { storeReads: {}, transactions: 0 };
  let abortNext = null; // Error injected after request success, before commit
  let openError = null;

  const keyOf = (store, value) =>
    store.keyPath.split('.').reduce((v, part) => v?.[part], value);

  function makeStore(db, tx, name) {
    const store = db.stores.get(name);
    if (!store) throw Error('NotFoundError: ' + name);
    const request = (produce) => {
      const req = { result: undefined, error: null, onsuccess: null, onerror: null };
      tx.enqueue(() => {
        try { req.result = produce(); req.onsuccess?.(); }
        catch (error) { req.error = error; req.onerror?.(); tx.fail(error); }
      });
      return req;
    };
    return {
      put: value => request(() => { store.rows.set(keyOf(store, value), structuredClone(value)); return keyOf(store, value); }),
      add: value => request(() => {
        const key = keyOf(store, value);
        if (store.rows.has(key)) {
          const error = Error('ConstraintError: key already exists: ' + key);
          error.name = 'ConstraintError'; throw error;
        }
        store.rows.set(key, structuredClone(value)); return key;
      }),
      delete: key => request(() => { store.rows.delete(key); return undefined; }),
      get: key => request(() => {
        stats.storeReads[name] = (stats.storeReads[name] ?? 0) + 1;
        const row = store.rows.get(key);
        return row ? structuredClone(row) : undefined;
      }),
      getAll: () => request(() => {
        stats.storeReads[name] = (stats.storeReads[name] ?? 0) + 1;
        return [...store.rows.values()].map(row => structuredClone(row));
      }),
      openCursor: () => {
        const req = { result: null, error: null, onsuccess: null, onerror: null };
        const rows = [...store.rows.values()];
        let index = 0;
        const step = () => {
          if (index >= rows.length) { req.result = null; req.onsuccess?.(); return; }
          const value = structuredClone(rows[index]);
          req.result = { value, key: keyOf(store, value), continue: () => { index++; tx.enqueue(step); } };
          req.onsuccess?.();
        };
        tx.enqueue(step);
        return req;
      },
    };
  }

  function makeTransaction(db, names, mode) {
    stats.transactions++;
    const queue = [];
    let started = false, running = false, finished = false, failure = null;
    let snapshot = null, finishTimer = null;
    const tx = {
      mode, error: null, oncomplete: null, onabort: null, onerror: null,
      objectStore: name => makeStore(db, tx, name),
      enqueue(job) { queue.push(job); pump(); },
      fail(error) { failure ??= error; },
      abort() {
        if (finished) return;
        // Roll back even if requests already succeeded, like a real abort.
        finish(failure ?? Error('AbortError: transaction aborted'));
      },
    };
    function finish(error) {
      if (finished) return;
      finished = true;
      if (finishTimer !== null) clearTimeout(finishTimer);
      // Release the serialization slot before callbacks so a follow-up
      // transaction created from oncomplete/onabort can start.
      if (db.activeTx === tx) {
        db.activeTx = null;
        const next = db.txQueue.shift();
        if (next) queueMicrotask(next);
      } else {
        const queued = db.txQueue.indexOf(start);
        if (queued >= 0) db.txQueue.splice(queued, 1);
      }
      if (error) {
        if (snapshot) for (const [name, rows] of snapshot)
          if (db.stores.has(name)) db.stores.get(name).rows = rows;
        tx.error = error;
        tx.onerror?.();
        tx.onabort?.();
      } else tx.oncomplete?.();
    }
    function pump() {
      if (!started || running || finished) return;
      running = true;
      queueMicrotask(() => {
        while (queue.length && !finished) queue.shift()();
        running = false;
        if (finished || queue.length) return;
        // Requests drained. A real transaction stays alive across the
        // microtask that awaits a request and issues the next one, so
        // commit on the next macrotask: async transaction bodies that
        // only await their own requests keep the transaction open,
        // exactly like IndexedDB auto-commit.
        finishTimer = setTimeout(() => {
          finishTimer = null;
          if (finished || queue.length) { pump(); return; }
          const injected = mode === 'readwrite' ? abortNext : null;
          if (injected) abortNext = null;
          finish(failure ?? injected);
        }, 0);
      });
    }
    // Serialized: this transaction's requests run only after every
    // earlier transaction on the database finished, so read-modify-write
    // bodies observe the previous commit (CAS semantics of overlapping
    // readwrite transactions in a real browser).
    const start = () => {
      started = true;
      db.activeTx = tx;
      snapshot = new Map([...db.stores].map(([name, store]) =>
        [name, new Map([...store.rows].map(([k, v]) => [k, structuredClone(v)]))]));
      pump();
    };
    // Reserve the slot synchronously: a second transaction created in
    // the same tick must queue behind this one, not also start.
    if (db.activeTx) db.txQueue.push(start);
    else { db.activeTx = tx; queueMicrotask(start); }
    return tx;
  }

  function makeDbHandle(db) {
    const handle = {
      name: db.name, version: db.version, onversionchange: null,
      objectStoreNames: { contains: name => db.stores.has(name) },
      createObjectStore(name, options = {}) {
        db.stores.set(name, { keyPath: options.keyPath, rows: new Map() });
        return {};
      },
      transaction: (names, mode = 'readonly') =>
        makeTransaction(db, Array.isArray(names) ? names : [names], mode),
      close() {
        if (db.connections.delete(handle)) retryPending(db);
      },
    };
    return handle;
  }

  function retryPending(db) {
    if (db.connections.size || !db.pending.length) return;
    const pending = db.pending.splice(0);
    for (const start of pending) start();
  }

  return {
    stats,
    abortNextTransaction(error = Error('AbortError: injected')) { abortNext = error; },
    failOpen(error) { openError = error; },
    open(name, version) {
      const req = { result: null, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
      queueMicrotask(() => {
        if (openError) { req.error = openError; req.onerror?.(); return; }
        let db = databases.get(name);
        if (!db) {
          db = { name, version: 0, stores: new Map(), connections: new Set(), pending: [], activeTx: null, txQueue: [] };
          databases.set(name, db);
        }
        // Downgrade open: a real browser rejects with VersionError and
        // leaves every store untouched. No version = current version.
        if (version !== undefined && version < db.version) {
          const error = Error('VersionError: requested version ' + version +
            ' is less than the existing version ' + db.version);
          error.name = 'VersionError';
          req.error = error; req.onerror?.(); return;
        }
        version ??= db.version || 1;
        const start = () => {
          const handle = makeDbHandle(db);
          req.result = handle;
          if (version > db.version) {
            const oldVersion = db.version;
            db.version = version;
            handle.version = version;
            const tx = makeTransaction(db, [...db.stores.keys()], 'versionchange');
            // Stores created during upgrade join the same transaction.
            const create = handle.createObjectStore.bind(handle);
            handle.createObjectStore = (storeName, options) => {
              const created = create(storeName, options);
              tx.objectStore = n => makeStore(db, tx, n);
              return created;
            };
            req.transaction = tx;
            tx.oncomplete = () => { db.connections.add(handle); req.onsuccess?.(); };
            tx.onabort = () => { req.error = tx.error; req.onerror?.(); };
            req.onupgradeneeded?.({ oldVersion, newVersion: version });
            // Drain jobs queued by the upgrade handler (cursor etc.).
            tx.enqueue(() => {});
          } else {
            db.connections.add(handle);
            req.onsuccess?.();
          }
        };
        if (version > db.version && db.connections.size) {
          for (const connection of db.connections) connection.onversionchange?.();
          // Re-check after versionchange handlers had a chance to close.
          queueMicrotask(() => {
            if (db.connections.size) { db.pending.push(start); req.onblocked?.(); }
            else start();
          });
        } else start();
      });
      return req;
    },
  };
}

/** Open a raw v1 database and seed legacy city records into it. */
export async function seedLegacyCities(factory, records) {
  const db = await new Promise((resolve, reject) => {
    const req = factory.open('openvice-cities', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('cities', { keyPath: 'summary.id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['cities'], 'readwrite');
    for (const record of records) tx.objectStore('cities').put(record);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
  db.close();
}
