import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const APP_VERSION_DOC_PATH = ['service_settings', 'app_version'];

export const LOCAL_APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
export const LOCAL_BUILD_TIME = typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '';
export const LOCAL_BUILD_MS = LOCAL_BUILD_TIME ? Date.parse(LOCAL_BUILD_TIME) : 0;
export const LOCAL_COMMIT_SHA = typeof __APP_COMMIT_SHA__ !== 'undefined' ? __APP_COMMIT_SHA__ : '';
export const LOCAL_COMMIT_MSG = typeof __APP_COMMIT_MSG__ !== 'undefined' ? __APP_COMMIT_MSG__ : '';

const BUILD_DIFF_TOLERANCE_MS = 5000;

/**
 * Converts an ISO timestamp, epoch number, or Firestore Timestamp into epoch milliseconds.
 */
export function parseBuildTimestampMs(value) {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

/**
 * Returns true strictly when a remote build timestamp is chronologically newer
 * than the currently running bundle's compile-time build timestamp.
 */
export function isRemoteBuildNewer(remoteBuildTime) {
  if (!LOCAL_BUILD_MS || Number.isNaN(LOCAL_BUILD_MS)) return false;
  const remoteMs = parseBuildTimestampMs(remoteBuildTime);
  if (!remoteMs) return false;
  return remoteMs > LOCAL_BUILD_MS + BUILD_DIFF_TOLERANCE_MS;
}

/**
 * Returns true strictly when the running bundle's compile-time build timestamp
 * is chronologically newer than the stored Firestore build timestamp.
 */
export function isLocalBuildNewer(remoteBuildTime) {
  if (!LOCAL_BUILD_MS || Number.isNaN(LOCAL_BUILD_MS)) return false;
  const remoteMs = parseBuildTimestampMs(remoteBuildTime);
  if (!remoteMs) return true;
  return LOCAL_BUILD_MS > remoteMs + BUILD_DIFF_TOLERANCE_MS;
}

/**
 * Fetches the lightweight static /version.json file without touching full HTML pages.
 */
export async function fetchServerVersionInfo() {
  const response = await fetch(`/version.json?_t=${Date.now()}`, {
    cache: 'no-store',
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

/**
 * Publishes the current running build metadata to Firestore service_settings/app_version
 * so all active users receive an instant real-time update alert without HTTP polling.
 */
export async function publishAppVersionToFirestore(user, source = 'admin_auto_sync') {
  if (!db || !LOCAL_BUILD_TIME) return;
  const docRef = doc(db, APP_VERSION_DOC_PATH[0], APP_VERSION_DOC_PATH[1]);
  await setDoc(
    docRef,
    {
      version: LOCAL_APP_VERSION,
      buildTime: LOCAL_BUILD_TIME,
      updatedAt: LOCAL_BUILD_TIME,
      commitSha: LOCAL_COMMIT_SHA,
      commitMsg: LOCAL_COMMIT_MSG,
      publishedBy: user?.fullName || user?.id || 'admin',
      syncedAt: serverTimestamp(),
      source,
    },
    { merge: true }
  );
}

/**
 * Clears Cache Storage entries and reloads the app cleanly with a version cache-buster query param.
 */
export function clearAppCachesAndReload() {
  const cleanUrl =
    window.location.origin +
    window.location.pathname +
    '?_v=' +
    Date.now() +
    (window.location.hash || '');

  if ('caches' in window) {
    caches
      .keys()
      .then((names) => Promise.all(names.map((name) => caches.delete(name))))
      .catch(() => {})
      .finally(() => {
        window.location.href = cleanUrl;
      });
  } else {
    window.location.href = cleanUrl;
  }
}
