import { normalizePhone } from './security';

/**
 * تحويل الأرقام العربية والهندية إلى أرقام إنجليزية قياسية.
 */
export function toEnglishDigits(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

/**
 * توحيد صيغة رقم الهاتف المصري والتحقق من صحته (11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015).
 */
export function validateAndNormalizePhoneInput(rawPhone) {
  const converted = toEnglishDigits(rawPhone).trim();
  const normalized = normalizePhone(converted);

  if (!normalized) {
    return { ok: false, phone: '', error: 'يرجى إدخال رقم الهاتف.' };
  }

  if (!/^01[0125]\d{8}$/.test(normalized)) {
    return {
      ok: false,
      phone: normalized,
      error: 'يرجى إدخال رقم هاتف مصري صحيح مكون من 11 رقماً (يبدأ بـ 010 أو 011 أو 012 أو 015).'
    };
  }

  return { ok: true, phone: normalized, error: '' };
}

/**
 * التحقق من صحة البريد الإلكتروني الاختياري وتوحيده بحروف صغيرة.
 */
export function validateEmailInput(rawEmail) {
  const clean = String(rawEmail || '').trim().toLowerCase();
  if (!clean) {
    return { ok: true, email: '', error: '' };
  }
  if (!/\S+@\S+\.\S+/.test(clean)) {
    return { ok: false, email: clean, error: 'يرجى إدخال بريد إلكتروني صحيح.' };
  }
  return { ok: true, email: clean, error: '' };
}

/**
 * فحص اكتمال البيانات الأساسية للمستخدم (تاريخ الميلاد وبيانات التعرف والافتقاد).
 * يعيد قائمة الحقول الناقصة وحالة اكتمال الملف.
 */
export function getMissingProfileFields(user) {
  if (!user) {
    return { missingFields: [], hasMissingBirthDate: false, isComplete: true };
  }

  const missingFields = [];

  if (!user.phone || !String(user.phone).trim()) {
    missingFields.push({ key: 'phone', label: 'رقم الهاتف' });
  }

  const hasValidBirthDate =
    typeof user.birthDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(user.birthDate.trim());

  if (!hasValidBirthDate) {
    missingFields.push({ key: 'birthDate', label: 'تاريخ الميلاد' });
  }
  if (!user.photoUrl || !String(user.photoUrl).trim()) {
    missingFields.push({ key: 'photoUrl', label: 'الصورة الشخصية' });
  }
  if (!user.confessionFather || !String(user.confessionFather).trim()) {
    missingFields.push({ key: 'confessionFather', label: 'أب الاعتراف' });
  }
  if (!user.confessionChurch || !String(user.confessionChurch).trim()) {
    missingFields.push({ key: 'confessionChurch', label: 'كنيسة أب الاعتراف' });
  }
  if (!user.address || !String(user.address).trim()) {
    missingFields.push({ key: 'address', label: 'عنوان السكن' });
  }

  return {
    missingFields,
    hasMissingBirthDate: !hasValidBirthDate,
    isComplete: missingFields.length === 0,
  };
}

/**
 * تنسيق رقم الهاتف المصري لفتح محادثة واتساب مباشرة.
 */
export function formatWhatsAppPhone(phone) {
  if (!phone) return '';
  let cleaned = phone.toString().replace(/\D/g, '');
  if (cleaned.startsWith('0020')) {
    cleaned = cleaned.substring(2);
  } else if (cleaned.startsWith('20')) {
    // مسبوق بالفعل بكود مصر
  } else if (cleaned.startsWith('01')) {
    cleaned = '20' + cleaned.substring(1);
  } else if (cleaned.startsWith('1')) {
    cleaned = '20' + cleaned;
  }
  return cleaned;
}
