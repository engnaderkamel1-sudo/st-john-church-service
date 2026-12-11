import React, { useState, useEffect } from 'react';
import {
  X,
  Smartphone,
  Share2,
  PlusSquare,
  CheckCircle2,
  MoreVertical,
  ExternalLink,
  Download
} from 'lucide-react';

export default function InstallPromptModal({ isOpen, onClose, deferredPrompt, onInstalled }) {
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  const detectedIOS =
    (/iPad|iPhone|iPod/.test(ua) ||
      (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) &&
    !window.MSStream;

  const [selectedPlatform, setSelectedPlatform] = useState(detectedIOS ? 'ios' : 'android');

  useEffect(() => {
    if (isOpen) {
      setSelectedPlatform(detectedIOS ? 'ios' : 'android');
    }
  }, [isOpen, detectedIOS]);

  if (!isOpen) return null;

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true);

  const isInAppBrowser = /WhatsApp|FBAN|FBAV|Instagram|Line|Snapchat/i.test(ua);
  const isIOSSafari = detectedIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) && !isInAppBrowser;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      if (choiceResult?.outcome === 'accepted' && onInstalled) {
        onInstalled();
      }
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3.5 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200 font-cairo text-right">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-sm sm:max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/church_logo.jpg"
              alt="شعار التطبيق"
              className="w-10 h-10 rounded-2xl shadow-xs object-cover border border-amber-200 shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 truncate">تثبيت تطبيق المنظومة</h3>
              <p className="text-[11px] text-slate-500 truncate">إعداد خدام بولس الرسول وأليشع النبي</p>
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

        {/* Already Installed Notice */}
        {isStandalone && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>التطبيق مثبّت ويعمل بالفعل على جهازك.</span>
          </div>
        )}

        {/* In-App Browser Alert (WhatsApp / Facebook / Instagram) */}
        {isInAppBrowser && !isStandalone && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 space-y-1.5 text-xs">
            <div className="font-extrabold flex items-center gap-1.5 text-rose-900">
              <ExternalLink className="w-4 h-4 text-rose-600 shrink-0" />
              <span>تنبيه مهم عند الفتح من داخل التطبيقات</span>
            </div>
            <p className="text-[11px] leading-relaxed text-rose-900/90 font-medium">
              أنت تفتح الموقع من متصفح داخلي (مثل واتساب أو فيسبوك). لتتمكن من تثبيت التطبيق وحفظ دخولك: اضغط على قائمة النقاط الثلاث أو المشاركة واختر «الفتح في المتصفح» (سفاري للآيفون أو كروم للأندرويد) أولاً.
            </p>
          </div>
        )}

        {/* Platform Switcher Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl">
          <button
            type="button"
            onClick={() => setSelectedPlatform('android')}
            className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
              selectedPlatform === 'android'
                ? 'bg-white text-maroon-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            هواتف أندرويد
          </button>
          <button
            type="button"
            onClick={() => setSelectedPlatform('ios')}
            className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
              selectedPlatform === 'ios'
                ? 'bg-white text-maroon-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            هواتف آيفون وآيباد
          </button>
        </div>

        {/* Platform Specific Steps */}
        {selectedPlatform === 'ios' ? (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-950 space-y-2.5">
            {detectedIOS && !isIOSSafari && !isInAppBrowser && (
              <div className="p-2.5 rounded-xl bg-white/90 border border-amber-300 text-[11px] font-bold text-amber-900">
                يجب فتح الموقع من متصفح سفاري (Safari) على آيفون لإتمام التثبيت.
              </div>
            )}

            <div className="font-extrabold text-xs flex items-center gap-1.5 text-amber-900">
              <Smartphone className="w-4 h-4 text-amber-700 shrink-0" />
              <span>خطوات التثبيت عبر متصفح سفاري (Safari):</span>
            </div>

            <ol className="space-y-2 text-[11px] text-amber-950/90 font-medium">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-950 flex items-center justify-center font-black text-[10px] shrink-0 mt-0.5">
                  ١
                </span>
                <span className="leading-relaxed">
                  اضغط على زر «مشاركة» <Share2 className="w-3.5 h-3.5 inline text-amber-800 mx-0.5" /> أسفل الشاشة (أو أعلاها في الآيباد).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-950 flex items-center justify-center font-black text-[10px] shrink-0 mt-0.5">
                  ٢
                </span>
                <span className="leading-relaxed">
                  مرّر القائمة للأسفل واختر «إضافة إلى الشاشة الرئيسية» <PlusSquare className="w-3.5 h-3.5 inline text-amber-800 mx-0.5" /> (Add to Home Screen).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-950 flex items-center justify-center font-black text-[10px] shrink-0 mt-0.5">
                  ٣
                </span>
                <span className="leading-relaxed">
                  اضغط «إضافة» (Add) أعلى الشاشة، وستظهر أيقونة «إعداد خدام» على شاشة هاتفك فوراً.
                </span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-slate-800 space-y-3">
            {deferredPrompt && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-maroon-800 to-maroon-900 hover:from-maroon-900 hover:to-maroon-950 text-white font-black text-xs shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 text-amber-300" />
                <span>تثبيت التطبيق تلقائياً الآن</span>
              </button>
            )}

            <div className="font-extrabold text-xs flex items-center gap-1.5 text-slate-900">
              <Smartphone className="w-4 h-4 text-maroon-800 shrink-0" />
              <span>خطوات التثبيت اليدوي عبر متصفح كروم (Chrome):</span>
            </div>

            <ol className="space-y-2 text-[11px] text-slate-700 font-medium">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-maroon-100 text-maroon-900 flex items-center justify-center font-black text-[10px] shrink-0 mt-0.5">
                  ١
                </span>
                <span className="leading-relaxed">
                  اضغط على قائمة النقاط الثلاث <MoreVertical className="w-3.5 h-3.5 inline text-slate-800 mx-0.5" /> أعلى شاشة المتصفح.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-maroon-100 text-maroon-900 flex items-center justify-center font-black text-[10px] shrink-0 mt-0.5">
                  ٢
                </span>
                <span className="leading-relaxed">
                  اختر «تثبيت التطبيق» (Install app) أو «الإضافة إلى الشاشة الرئيسية» (Add to Home screen).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-maroon-100 text-maroon-900 flex items-center justify-center font-black text-[10px] shrink-0 mt-0.5">
                  ٣
                </span>
                <span className="leading-relaxed">
                  اضغط «تثبيت» (Install) للتأكيد، وستظهر أيقونة «إعداد خدام» ضمن تطبيقات هاتفك.
                </span>
              </li>
            </ol>
          </div>
        )}

        {/* Footer Close */}
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer text-center"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
}
