import React, { useState, useRef } from 'react';
import { 
  X, User, Phone, Mail, ShieldCheck, KeyRound, 
  LogOut, Save, CheckCircle2, AlertCircle, Edit2,
  Camera, Heart, MapPin, Briefcase, GraduationCap, Users, Calendar, Church, Loader2
} from 'lucide-react';
import { compressImage } from '../../utils/imageCompressor';
import { hashPassword, checkIsAppAdmin } from '../../utils/security';
import { updateUserProfileSafely } from '../../services/userProfileService';
import { getMissingProfileFields } from '../../utils/profileCompleteness';

export default function UserProfileModal({
  isOpen,
  onClose,
  user,
  onLogout,
  onUpdateUser
}) {
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  
  // Extended Profile State
  const [photoUrl, setPhotoUrl] = useState(user?.photoUrl || '');
  const [birthDate, setBirthDate] = useState(user?.birthDate || '');
  const [gender, setGender] = useState(user?.gender || 'male');
  const [education, setEducation] = useState(user?.education || '');
  const [job, setJob] = useState(user?.job || '');
  const [maritalStatus, setMaritalStatus] = useState(user?.maritalStatus || 'single');
  const [childrenCount, setChildrenCount] = useState(user?.childrenCount || 0);
  const [address, setAddress] = useState(user?.address || '');
  const [confessionFather, setConfessionFather] = useState(user?.confessionFather || '');
  const [confessionChurch, setConfessionChurch] = useState(user?.confessionChurch || '');

  const [saving, setSaving] = useState(false);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [warningMsg, setWarningMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const wasOpenRef = useRef(false);
  const lastUserIdRef = useRef(null);

  // Initialize form fields only when the modal opens or switches to a different user,
  // so background snapshots/re-renders never wipe unsaved edits.
  React.useEffect(() => {
    const opening = isOpen && !wasOpenRef.current;
    const switchedUser = isOpen && user?.id && user.id !== lastUserIdRef.current;
    wasOpenRef.current = isOpen;

    if ((opening || switchedUser) && user) {
      lastUserIdRef.current = user.id;
      setFullName(user.fullName || '');
      setPhone(user.phone || '');
      setEmail(user.email || '');
      setPhotoUrl(user.photoUrl || '');
      setBirthDate(user.birthDate || '');
      setGender(user.gender || 'male');
      setEducation(user.education || '');
      setJob(user.job || '');
      setMaritalStatus(user.maritalStatus || 'single');
      setChildrenCount(user.childrenCount ?? (user.childrenDetails ? 1 : 0));
      setAddress(user.address || '');
      setConfessionFather(user.confessionFather || '');
      setConfessionChurch(user.confessionChurch || '');
      setPassword('');
      setPhotoRemoved(false);
      setErrorMsg('');
      setSuccessMsg('');
      setWarningMsg('');
    }
  }, [isOpen, user]);

  // If localStorage stripped photoUrl due to quota, backfill it when the fresh user arrives
  // without touching any other field the user may already be editing.
  React.useEffect(() => {
    if (isOpen && !photoRemoved && !photoUrl && !compressingPhoto && user?.photoUrl) {
      setPhotoUrl(user.photoUrl);
    }
  }, [isOpen, user?.photoUrl, photoRemoved, photoUrl, compressingPhoto]);

  if (!isOpen || !user) return null;

  const isAppAdmin = checkIsAppAdmin(user);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (compressingPhoto) {
      setErrorMsg('يرجى الانتظار حتى يكتمل تجهيز الصورة الشخصية.');
      return;
    }

    if (!fullName.trim()) {
      setErrorMsg('يرجى إدخال الاسم بالكامل.');
      return;
    }

    if (password.trim() && password.trim().length < 6) {
      setErrorMsg('كلمة المرور يجب ألا تقل عن 6 أحرف أو أرقام.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    setWarningMsg('');

    try {
      const extraFields = {};
      if (password.trim()) {
        extraFields.password = await hashPassword(password.trim());
      }

      const result = await updateUserProfileSafely({
        targetUser: user,
        formValues: {
          fullName,
          phone,
          email,
          photoUrl,
          gender,
          birthDate,
          education,
          job,
          maritalStatus,
          childrenCount,
          address,
          confessionFather,
          confessionChurch
        },
        extraFields,
        removePhoto: photoRemoved
      });

      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }

      setPhone(result.updates.phone);
      setEmail(result.updates.email);
      setBirthDate(result.updates.birthDate);
      setPhotoRemoved(false);

      const mergedUser = {
        ...user,
        ...result.updates,
        id: user.id
      };

      if (onUpdateUser) {
        onUpdateUser({
          ...result.updates,
          id: user.id
        });
      }

      const { missingFields } = getMissingProfileFields(mergedUser);
      setPassword('');

      if (missingFields.length > 0) {
        const labels = missingFields.map((f) => f.label).join('، ');
        setWarningMsg(`تم حفظ التعديلات الحالية، ولكن ما زالت هناك بيانات غير مكتملة: ${labels}.`);
      } else {
        setSuccessMsg('تم تحديث وحفظ جميع بياناتك بنجاح! ✓');
        setTimeout(() => {
          setSuccessMsg('');
        }, 3500);
      }
    } catch (err) {
      console.error('Error updating user profile:', err);
      setErrorMsg('حدث خطأ أثناء حفظ التعديلات.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200 font-sans text-right">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-gradient-to-l from-maroon-900 via-maroon-800 to-amber-950 text-white p-5 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center text-amber-300 text-lg font-bold">
              {user.fullName ? user.fullName[0] : 'U'}
            </div>
            <div>
              <h3 className="text-base font-extrabold flex items-center gap-2">
                الملف الشخصي والحساب 👤
              </h3>
              <p className="text-xs text-amber-200/80">
                إدارة وتعديل بيانات حسابك وتسجيل الخروج
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose} 
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Status Badge */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex items-center justify-between">
            <span className="text-xs text-slate-500 font-medium">الصفة والصلاحية:</span>
            <span className="text-xs font-black px-3 py-1 rounded-full bg-maroon-50 text-maroon-900 border border-maroon-200">
              {isAppAdmin 
                ? 'مشرف التطبيق 👑' 
                : user.role === 'servant_leader' 
                ? 'أمين خدمة 🛡️' 
                : user.role === 'student' 
                ? 'مخدوم 🎓' 
                : 'خادم عام ✝️'}
            </span>
          </div>

          {/* Form */}
          <form onSubmit={handleSaveProfile} className="space-y-4">
            {/* Avatar / Photo Upload */}
            <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-white border border-slate-300 flex items-center justify-center overflow-hidden shrink-0 shadow-xs relative">
                {photoUrl ? (
                  <img src={photoUrl} alt={fullName} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-7 h-7 text-slate-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-bold text-slate-800 block mb-1">الصورة الشخصية</span>
                <div className="flex items-center gap-2">
                  <label className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:border-maroon-700 rounded-xl text-xs font-bold text-slate-700 shadow-2xs transition-all ${compressingPhoto ? 'opacity-60 pointer-events-none' : ''}`}>
                    {compressingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 text-maroon-700 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-maroon-700" />
                    )}
                    <span>{compressingPhoto ? 'جاري التجهيز...' : (photoUrl ? 'تغيير الصورة' : 'رفع صورة')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={compressingPhoto}
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) {
                          setCompressingPhoto(true);
                          setErrorMsg('');
                          try {
                            const compressed = await compressImage(file, 400, 0.72);
                            if (compressed) {
                              setPhotoUrl(compressed);
                              setPhotoRemoved(false);
                            } else {
                              setErrorMsg('تعذر تجهيز الصورة الشخصية، يرجى اختيار صورة أخرى.');
                            }
                          } catch (err) {
                            console.error('Image compression error:', err);
                            setErrorMsg('تعذر تجهيز الصورة الشخصية، يرجى اختيار صورة أخرى.');
                          } finally {
                            setCompressingPhoto(false);
                          }
                        }
                      }}
                    />
                  </label>
                  {photoUrl && !compressingPhoto && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoUrl('');
                        setPhotoRemoved(true);
                      }}
                      className="text-[11px] text-rose-600 hover:underline font-bold cursor-pointer"
                    >
                      إزالة
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                الاسم بالكامل:
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full pl-3 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-maroon-700/20 focus:border-maroon-700"
                  placeholder="أدخل اسمك"
                  required
                />
                <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">النوع:</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs font-semibold focus:outline-none focus:border-maroon-700"
                >
                  <option value="male">شاب (ذكر)</option>
                  <option value="female">شابة (أنثى)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">تاريخ الميلاد:</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-2 py-2 text-xs font-semibold focus:outline-none focus:border-maroon-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                رقم الهاتف (لتسجيل الدخول):
              </label>
              <div className="relative">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full pl-3 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-maroon-700/20 focus:border-maroon-700"
                  placeholder="01XXXXXXXXX"
                  dir="ltr"
                  required
                />
                <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                البريد الإلكتروني (اختياري):
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-3 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-maroon-700/20 focus:border-maroon-700"
                  placeholder="example@gmail.com"
                  dir="ltr"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>

            {/* Educational & Job Details */}
            <div className="border border-slate-200 bg-slate-50/70 p-3.5 rounded-2xl space-y-3">
              <span className="text-xs font-bold text-maroon-900 block">الدراسة والعمل</span>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">الكلية / التخصص الدراسي</label>
                <div className="relative">
                  <input
                    type="text"
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    placeholder="مثال: كلية التجارة، هندسة عين شمس..."
                    className="w-full pl-3 pr-8 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-maroon-700"
                  />
                  <GraduationCap className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">الوظيفة / المهنة الحالية</label>
                <div className="relative">
                  <input
                    type="text"
                    value={job}
                    onChange={(e) => setJob(e.target.value)}
                    placeholder="طالب / مهندس / محاسب..."
                    className="w-full pl-3 pr-8 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-maroon-700"
                  />
                  <Briefcase className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5" />
                </div>
              </div>
            </div>

            {/* Marital Status & Family */}
            <div className="border border-slate-200 bg-slate-50/70 p-3.5 rounded-2xl space-y-3">
              <span className="text-xs font-bold text-maroon-900 block">الحالة الاجتماعية والأسرة</span>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMaritalStatus('single')}
                  className={`py-1.5 rounded-xl text-xs font-bold transition-all border ${
                    maritalStatus === 'single'
                      ? 'bg-maroon-800 text-white border-maroon-800 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  أعزب
                </button>
                <button
                  type="button"
                  onClick={() => setMaritalStatus('engaged')}
                  className={`py-1.5 rounded-xl text-xs font-bold transition-all border ${
                    maritalStatus === 'engaged'
                      ? 'bg-maroon-800 text-white border-maroon-800 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  خاطب / مخطوبة
                </button>
                <button
                  type="button"
                  onClick={() => setMaritalStatus('married')}
                  className={`py-1.5 rounded-xl text-xs font-bold transition-all border ${
                    maritalStatus === 'married'
                      ? 'bg-maroon-800 text-white border-maroon-800 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  متزوج
                </button>
              </div>

              {maritalStatus === 'married' && (
                <div className="bg-white border border-amber-200 rounded-xl p-3 space-y-2 mt-2">
                  <label className="block text-[11px] font-bold text-slate-700">عدد الأولاد</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      max="20"
                      value={childrenCount}
                      onChange={(e) => setChildrenCount(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-20 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-center text-xs font-bold focus:outline-none focus:border-maroon-700"
                    />
                    <span className="text-xs text-slate-500">أولاد</span>
                  </div>
                </div>
              )}
            </div>

            {/* Pastoral Care: Address & Confession Father */}
            <div className="border border-slate-200 bg-slate-50/70 p-3.5 rounded-2xl space-y-3">
              <span className="text-xs font-bold text-maroon-900 block">الافتقاد والتواصل</span>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">عنوان السكن بالتفصيل</label>
                <div className="relative">
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="المنطقة، الشارع، رقم العمارة، الشقة..."
                    className="w-full pl-3 pr-8 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-maroon-700"
                  />
                  <MapPin className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">اسم أب الاعتراف</label>
                  <input
                    type="text"
                    value={confessionFather}
                    onChange={(e) => setConfessionFather(e.target.value)}
                    placeholder="مثال: أبونا يوحنا"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-maroon-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">كنيسة أب الاعتراف</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={confessionChurch}
                      onChange={(e) => setConfessionChurch(e.target.value)}
                      placeholder="مثال: ماريوحنا بالمعراج"
                      className="w-full pl-3 pr-8 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-maroon-700"
                    />
                    <Church className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5" />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                تغيير كلمة المرور (اتركه فارغاً إن لم ترغب بالتغيير):
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-3 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-maroon-700/20 focus:border-maroon-700"
                  placeholder="كلمة مرور جديدة"
                />
                <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {warningMsg && (
              <div className="p-3 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold rounded-xl flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>{warningMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving || compressingPhoto}
              className="w-full py-2.5 bg-maroon-800 hover:bg-maroon-900 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{compressingPhoto ? 'جاري تجهيز الصورة...' : (saving ? 'جاري الحفظ...' : 'حفظ تعديلات الحساب')}</span>
            </button>
          </form>

          {/* Logout Section */}
          <div className="border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onLogout) onLogout();
              }}
              className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج من الحساب 🚪</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
