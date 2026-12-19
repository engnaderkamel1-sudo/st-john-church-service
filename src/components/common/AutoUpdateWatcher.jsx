import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw, Sparkles, X, CheckCircle2 } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { checkIsAppAdmin } from '../../utils/security';
import {
  APP_VERSION_DOC_PATH,
  LOCAL_APP_VERSION,
  clearAppCachesAndReload,
  fetchServerVersionInfo,
  isLocalBuildNewer,
  isRemoteBuildNewer,
  publishAppVersionToFirestore,
} from '../../utils/appVersion';

const JUST_UPDATED_KEY = 'app_just_updated_at';
const AUTO_RELOAD_GUARD_KEY = 'app_auto_reload_guard_at';
const LAST_ASSET_SRC_KEY = 'app_last_asset_src';

export default function AutoUpdateWatcher({ currentUser = null }) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const hasAutoSyncedRef = useRef(false);
  const currentUserRef = useRef(currentUser);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const isAppAdmin = checkIsAppAdmin(currentUser);

  const applyUpdate = useCallback((isAuto = false) => {
    setIsUpdating(true);
    try {
      localStorage.setItem(JUST_UPDATED_KEY, String(Date.now()));
      localStorage.setItem('app_version', LOCAL_APP_VERSION);
      if (isAuto) {
        localStorage.setItem(AUTO_RELOAD_GUARD_KEY, String(Date.now()));
      }
    } catch {
      // ignore storage errors
    }

    clearAppCachesAndReload();
  }, []);

  useEffect(() => {
    // Show confirmation toast if the app just reloaded after an update
    try {
      const updatedAt = Number(localStorage.getItem(JUST_UPDATED_KEY) || 0);
      if (updatedAt && Date.now() - updatedAt < 30000) {
        localStorage.removeItem(JUST_UPDATED_KEY);
        setJustUpdated(true);
      } else if (updatedAt) {
        localStorage.removeItem(JUST_UPDATED_KEY);
      }
      localStorage.setItem('app_version', LOCAL_APP_VERSION);
    } catch {
      // ignore storage errors
    }

    // Clean ?_v= query param from URL bar after reload
    if (window.location.search.includes('_v=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('_v');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  }, []);

  useEffect(() => {
    if (!justUpdated) return;
    const hideTimer = setTimeout(() => setJustUpdated(false), 4500);
    return () => clearTimeout(hideTimer);
  }, [justUpdated]);

  useEffect(() => {
    const mountTime = Date.now();

    // Detect if the browser loaded a newer hashed bundle directly on open
    const currentScript = document.querySelector('script[src*="assets/"], script[src*="src/main"]');
    const currentLink = document.querySelector('link[rel="stylesheet"][href*="assets/"]');
    const initialSrc = (currentScript ? currentScript.getAttribute('src') : '') + '|' + (currentLink ? currentLink.getAttribute('href') : '');

    if (initialSrc && initialSrc.includes('assets/')) {
      try {
        const prevAssetSrc = localStorage.getItem(LAST_ASSET_SRC_KEY);
        if (prevAssetSrc && prevAssetSrc !== initialSrc) {
          setJustUpdated(true);
        }
        localStorage.setItem(LAST_ASSET_SRC_KEY, initialSrc);
      } catch {
        // ignore storage errors
      }
    }

    const handleDetectedUpdate = () => {
      const isStartupWindow = Date.now() - mountTime < 8000;
      let canAutoReload = isStartupWindow;

      if (canAutoReload) {
        try {
          const lastAuto = Number(localStorage.getItem(AUTO_RELOAD_GUARD_KEY) || 0);
          if (lastAuto && Date.now() - lastAuto < 60000) {
            canAutoReload = false;
          }
        } catch {
          canAutoReload = false;
        }
      }

      if (canAutoReload) {
        applyUpdate(true);
      } else {
        setUpdateAvailable(true);
      }
    };

    // 1. Single lightweight /version.json check on app startup only (production builds)
    let cancelled = false;
    if (import.meta.env.PROD) {
      fetchServerVersionInfo()
        .then((verData) => {
          if (cancelled || !verData) return;
          const remoteBuildTime = verData.buildTime || verData.updatedAt;
          if (isRemoteBuildNewer(remoteBuildTime)) {
            handleDetectedUpdate();
          }
        })
        .catch(() => {
          // Silent catch: offline or transient network error
        });
    }

    // 2. Real-time Firestore listener on service_settings/app_version (zero Vercel polling)
    const versionDocRef = doc(db, APP_VERSION_DOC_PATH[0], APP_VERSION_DOC_PATH[1]);
    const unsubVersion = onSnapshot(
      versionDocRef,
      (docSnap) => {
        if (cancelled) return;
        const data = docSnap.exists() ? docSnap.data() : null;
        const remoteBuildTime = data?.buildTime || data?.updatedAt;

        if (remoteBuildTime && isRemoteBuildNewer(remoteBuildTime)) {
          handleDetectedUpdate();
          return;
        }

        // Admin auto-sync: when super admin opens a newer production build, publish it once
        if (
          import.meta.env.PROD &&
          isAppAdmin &&
          !docSnap.metadata?.fromCache &&
          !hasAutoSyncedRef.current &&
          (!docSnap.exists() || isLocalBuildNewer(remoteBuildTime))
        ) {
          hasAutoSyncedRef.current = true;
          publishAppVersionToFirestore(currentUserRef.current, 'admin_auto_sync').catch(() => {
            hasAutoSyncedRef.current = false;
          });
        }
      },
      () => {
        // Silent catch for offline / transient Firestore errors
      }
    );

    return () => {
      cancelled = true;
      unsubVersion();
    };
  }, [applyUpdate, isAppAdmin]);

  const handleApplyUpdate = () => applyUpdate(false);

  return (
    <>
      {justUpdated && (
        <div className="fixed top-4 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-auto sm:min-w-[300px] z-[60] animate-in slide-in-from-top duration-300">
          <div className="bg-slate-900/95 backdrop-blur-md border border-emerald-500/40 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-3 text-right">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span className="font-bold text-xs sm:text-sm text-white">تم تحديث التطبيق لأحدث نسخة</span>
            </div>
            <button
              onClick={() => setJustUpdated(false)}
              className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors shrink-0"
              aria-label="إغلاق"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {updateAvailable && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50 animate-in slide-in-from-bottom duration-300">
          <div className="bg-gradient-to-r from-maroon-950 via-slate-900 to-maroon-900 border border-gold-500/40 text-white p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-3 text-right">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gold-400 text-slate-950 flex items-center justify-center font-bold shrink-0 shadow-xs">
                <Sparkles className="w-5 h-5 fill-slate-950" />
              </div>
              <div>
                <h5 className="font-extrabold text-xs text-white">تحديث متاح للمنظومة</h5>
                <p className="text-[11px] text-slate-300 mt-0.5">يتوفر إصدار أحدث يتضمن تحسينات الأداء والخدمة.</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={handleApplyUpdate}
                disabled={isUpdating}
                className="bg-gold-400 hover:bg-gold-500 text-slate-950 font-extrabold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 transition-all shadow-xs cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                <span>{isUpdating ? 'جاري التحديث...' : 'تحديث الآن'}</span>
              </button>
              <button
                onClick={() => setUpdateAvailable(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
                title="إخفاء"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
