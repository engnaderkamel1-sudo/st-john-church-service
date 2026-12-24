import { collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { validateAndNormalizePhoneInput, validateEmailInput } from '../utils/profileCompleteness';
import { checkIsAppAdmin } from '../utils/security';

/**
 * التحقق من صحة وتفرد رقم الهاتف والبريد الإلكتروني ثم حفظ تحديثات ملف المستخدم في Firestore.
 */
export async function updateUserProfileSafely({
  targetUser,
  formValues,
  extraFields = {},
  removePhoto = false
}) {
  if (!targetUser?.id) {
    return { ok: false, error: 'تعذر تحديد الحساب المطلوب تعديله.' };
  }

  const fullName = String(formValues.fullName || '').trim();
  if (!fullName) {
    return { ok: false, error: 'يرجى إدخال الاسم بالكامل.' };
  }

  const phoneValidation = validateAndNormalizePhoneInput(formValues.phone);
  if (!phoneValidation.ok) {
    return { ok: false, error: phoneValidation.error };
  }

  const emailValidation = validateEmailInput(formValues.email);
  if (!emailValidation.ok) {
    return { ok: false, error: emailValidation.error };
  }

  const usersRef = collection(db, 'users');
  const checks = [
    getDocs(query(usersRef, where('phone', '==', phoneValidation.phone)))
  ];
  if (emailValidation.email) {
    checks.push(getDocs(query(usersRef, where('email', '==', emailValidation.email))));
  }

  const [phoneSnap, emailSnap] = await Promise.all(checks);

  const hasDuplicatePhone = phoneSnap.docs.some((d) => d.id !== targetUser.id);
  if (hasDuplicatePhone) {
    return {
      ok: false,
      error: 'رقم الهاتف مسجل بالفعل لحساب آخر. يرجى استخدام رقم مختلف.'
    };
  }

  if (emailSnap) {
    const hasDuplicateEmail = emailSnap.docs.some((d) => d.id !== targetUser.id);
    if (hasDuplicateEmail) {
      return {
        ok: false,
        error: 'البريد الإلكتروني مسجل بالفعل لحساب آخر.'
      };
    }
  }

  const maritalStatus = formValues.maritalStatus || 'single';
  const childrenCount = maritalStatus === 'married' ? (Number(formValues.childrenCount) || 0) : 0;

  const updates = {
    fullName,
    phone: phoneValidation.phone,
    email: emailValidation.email,
    gender: formValues.gender || 'male',
    birthDate: String(formValues.birthDate || '').trim(),
    education: String(formValues.education || '').trim(),
    job: String(formValues.job || '').trim(),
    maritalStatus,
    childrenCount,
    hasChildren: maritalStatus === 'married' && childrenCount > 0,
    address: String(formValues.address || '').trim(),
    confessionFather: String(formValues.confessionFather || '').trim(),
    confessionChurch: String(formValues.confessionChurch || '').trim(),
    ...extraFields,
    updatedAt: serverTimestamp()
  };

  // Prevent accidentally wiping a saved cloud photo when localStorage stripped it
  // or before the fresh profile loaded; only clear it when explicitly requested.
  if (formValues.photoUrl) {
    updates.photoUrl = formValues.photoUrl;
  } else if (removePhoto) {
    updates.photoUrl = '';
  }

  // الحفاظ على صفة المشرف العام إذا قام المشرف بتعديل رقم هاتفه الأساسي
  if (checkIsAppAdmin(targetUser) && !targetUser.isPreviewMode && targetUser.role !== 'admin') {
    updates.role = 'admin';
  }

  await updateDoc(doc(db, 'users', targetUser.id), updates);

  return {
    ok: true,
    updates
  };
}
