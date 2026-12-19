import React, { useState } from 'react';
import { X, Rocket, RefreshCw, CheckCircle2, Search, Calendar, Radio, AlertCircle } from 'lucide-react';
import { UPDATES_CHANGELOG } from '../../data/updatesChangelog';
import {
  LOCAL_APP_VERSION,
  LOCAL_BUILD_TIME,
  LOCAL_COMMIT_MSG,
  LOCAL_COMMIT_SHA,
  clearAppCachesAndReload,
  fetchServerVersionInfo,
  isRemoteBuildNewer,
  publishAppVersionToFirestore,
} from '../../utils/appVersion';

export default function UpdatesChangelogModal({ isOpen, onClose, currentUser = null }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [checkResult, setCheckResult] = useState('');
  const [checkStatus, setCheckStatus] = useState('idle');

  if (!isOpen) return null;

  const liveBuildTime = LOCAL_BUILD_TIME || null;
  const liveCommitSha = LOCAL_COMMIT_SHA || null;
  const liveCommitMsg = LOCAL_COMMIT_MSG || '';

  // Calculate relative time
  const formatRelativeTime = (dateStr) => {
    try {
      if (!dateStr) return '';
      const d = typeof dateStr === 'string' && !dateStr.includes('T') ? new Date(dateStr.replace(' ', 'T')) : new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const now = new Date();
      const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
      const diffMin = Math.floor(diffSec / 60);
      const diffHours = Math.floor(diffMin / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffSec < 60 && diffSec >= -30) return 'الآن';
      if (diffMin === 1) return 'منذ دقيقة';
      if (diffMin <= 10) return `منذ ${diffMin} دقائق`;
      if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
      if (diffHours === 1) return 'منذ ساعة';
      if (diffHours <= 10) return `منذ ${diffHours} ساعات`;
      if (diffHours < 24) return `منذ ${diffHours} ساعة`;
      if (diffDays === 1) return 'منذ يوم';
      if (diffDays === 2) return 'منذ يومين';
      if (diffDays <= 10) return `منذ ${diffDays} أيام`;
      return `منذ ${diffDays} يوم`;
    } catch {
      return dateStr;
    }
  };

  const handleCheckServer = async () => {
    setIsChecking(true);
    setCheckResult('');
    setCheckStatus('idle');
    try {
      const verData = await fetchServerVersionInfo();
      const remoteBuildTime = verData?.buildTime || verData?.updatedAt;
      const remoteVersion = verData?.version || LOCAL_APP_VERSION;

      if (isRemoteBuildNewer(remoteBuildTime)) {
        setCheckStatus('update_available');
        setCheckResult(`يتوفر إصدار أحدث على السيرفر (${remoteVersion}). يُرجى التحديث لتحميل أحدث نسخة.`);
      } else {
        setCheckStatus('up_to_date');
        setCheckResult(`✓ اتصالك بالسيرفر سليم ونسختك محدثة بالكامل (${remoteVersion}).`);
      }
    } catch {
      setCheckStatus('error');
      setCheckResult('تعذر الوصول لملف الإصدار على السيرفر: تحقق من اتصال الإنترنت.');
    } finally {
      setIsChecking(false);
    }
  };

  const handleBroadcastUpdate = async () => {
    setIsBroadcasting(true);
    setCheckResult('');
    setCheckStatus('idle');
    try {
      await publishAppVersionToFirestore(currentUser, 'admin_manual_broadcast');
      setCheckStatus('up_to_date');
      setCheckResult(`✓ تم بث إشعار التحديث (${LOCAL_APP_VERSION}) لجميع المستخدمين النشطين لحظياً.`);
    } catch {
      setCheckStatus('error');
      setCheckResult('تعذر بث إشعار التحديث عبر فايربيز. تحقق من الاتصال.');
    } finally {
      setIsBroadcasting(false);
    }
  };

  const handleHardRefresh = () => {
    clearAppCachesAndReload();
  };

  const filteredUpdates = UPDATES_CHANGELOG.filter(item =>
    !searchTerm ||
    item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.details.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.version.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3.5 sm:p-5 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200 font-cairo text-right">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full p-4 sm:p-6 shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center text-xl shrink-0">
              <Rocket className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">سجل تحديثات المنظومة (خاص بالمشرف)</h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                  v{LOCAL_APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">تتبع حي لكافة التعديلات، الإصلاحات والميزات المضافة</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Active Deployment Banner (Direct from Vercel & Vite Build) */}
        <div className="mt-3 p-3 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-200/90 rounded-2xl flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black text-emerald-950">
                  النسخة السحابية النشطة حالياً
                </span>
                {liveCommitSha && (
                  <span className="text-[10px] font-mono font-bold bg-white/90 border border-emerald-300 text-emerald-900 px-2 py-0.5 rounded-md">
                    {liveCommitSha}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-emerald-800 font-medium truncate mt-0.5">
                {liveBuildTime ? (
                  <>
                    بناء السيرفر: <strong className="font-bold text-emerald-950">{formatRelativeTime(liveBuildTime)}</strong> ({new Date(liveBuildTime).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })})
                    {liveCommitMsg ? ` • "${liveCommitMsg}"` : ''}
                  </>
                ) : (
                  'اتصال سحابي مباشر ونشط'
                )}
              </p>
            </div>
          </div>
          <span className="text-[10px] bg-emerald-600 text-white font-black px-2.5 py-1 rounded-xl shadow-xs shrink-0 font-mono">
            Ready ●
          </span>
        </div>

        {/* Server Actions Bar */}
        <div className="py-3 border-b border-slate-100 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCheckServer}
              disabled={isChecking || isBroadcasting}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'جاري الفحص...' : 'فحص السيرفر'}</span>
            </button>
            <button
              type="button"
              onClick={handleBroadcastUpdate}
              disabled={isBroadcasting || isChecking}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
            >
              <Radio className={`w-3.5 h-3.5 ${isBroadcasting ? 'animate-pulse' : ''}`} />
              <span>{isBroadcasting ? 'جاري البث...' : 'بث إشعار التحديث'}</span>
            </button>
            <button
              type="button"
              onClick={handleHardRefresh}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إفراغ الكاش وإعادة التحميل</span>
            </button>
          </div>

          {/* Search */}
          <div className="relative w-full">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث في التحديثات..."
              className="w-full pl-3 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-indigo-600"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2" />
          </div>
        </div>

        {checkResult && (
          <div
            className={`mt-2.5 p-2.5 border text-xs font-bold rounded-xl flex items-center justify-between gap-2 shrink-0 ${
              checkStatus === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : checkStatus === 'update_available'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {checkStatus === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{checkResult}</span>
            </div>
            {checkStatus === 'update_available' && (
              <button
                type="button"
                onClick={handleHardRefresh}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
              >
                تحديث الآن
              </button>
            )}
          </div>
        )}

        {/* Updates List */}
        <div className="overflow-y-auto space-y-3 pt-3 flex-1 pr-1">
          {filteredUpdates.map((item, idx) => (
            <div 
              key={idx}
              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-indigo-200 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700">
                    {item.version}
                  </span>
                  <h4 className="text-xs font-extrabold text-slate-900">{item.title}</h4>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0 bg-white/80 px-2 py-0.5 rounded-lg border border-slate-200/60 font-mono" title={item.date}>
                  <Calendar className="w-3 h-3 text-indigo-600" />
                  <span className="font-bold">{formatRelativeTime(item.date)}</span>
                  <span className="text-[10px] text-slate-400">({item.date.split(' ')[1] || item.date})</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed font-medium">
                {item.details}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
