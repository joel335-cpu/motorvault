const STORE = 'records';
let connection;

function database() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('motorvault', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function readAll() {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function change(operation) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error('The change could not be saved.'));
    try {
      operation(transaction.objectStore(STORE));
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export function save(record) {
  return change(store => {
    if (record.type === 'vehicle') {
      store.put(record);
      return;
    }
    const parent = store.get(record.vehicleId);
    parent.onsuccess = () => {
      if (parent.result?.type === 'vehicle') store.put(record);
      else store.transaction.abort();
    };
  });
}

export function remove(record) {
  return change(store => {
    store.delete(record.id);
    if (record.type !== 'vehicle') return;
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (cursor.value.vehicleId === record.id) cursor.delete();
      cursor.continue();
    };
  });
}

export function replace(records) {
  return change(store => {
    store.clear();
    records.forEach(record => store.add(record));
  });
}
