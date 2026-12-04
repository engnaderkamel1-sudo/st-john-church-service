/**
 * تخزين آمن ومتعدد الطبقات لجلسة المستخدم (localStorage + sessionStorage + IndexedDB)
 * لتقليل احتمالات فقدان تسجيل الدخول على متصفحات الهواتف.
 */

const SESSION_KEY = 'church_user';
const IDB_NAME = 'st_john_session_db';
const IDB_STORE = 'kv';

function openSessionDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function writeIndexedDbSession(user) {
  try {
    const db = await openSessionDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(user, SESSION_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB errors on restricted environments
  }
}

async function readIndexedDbSession() {
  try {
    const db = await openSessionDb();
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(SESSION_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result && typeof result === 'object' && result.id ? result : null;
  } catch {
    return null;
  }
}

async function deleteIndexedDbSession() {
  try {
    const db = await openSessionDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(SESSION_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB cleanup errors
  }
}

function writeLocalStores(user) {
  const payload = JSON.stringify(user);
  try {
    localStorage.setItem(SESSION_KEY, payload);
  } catch {
    // Fallback without heavy photoUrl if storage quota is tight
    try {
      const compact = { ...user, photoUrl: '' };
      localStorage.setItem(SESSION_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }
  try {
    sessionStorage.setItem(SESSION_KEY, payload);
  } catch {
    // Ignore sessionStorage errors
  }
}

export function loadUserSessionSync() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.id) {
      return parsed;
    }
  } catch {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore
    }
  }
  return null;
}

export async function loadUserSessionBackup() {
  const backup = await readIndexedDbSession();
  if (backup) {
    writeLocalStores(backup);
  }
  return backup;
}

export function saveUserSession(user) {
  if (!user || !user.id) return;
  writeLocalStores(user);
  writeIndexedDbSession(user);
}

export function clearUserSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
  deleteIndexedDbSession();
}
