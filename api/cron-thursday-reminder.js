import webpush from 'web-push';

const VAPID_PUBLIC_KEY = 'BAtx_VsX7sQqBLrErkVgQhJXjecTxKV0ohn_ICVeQsAjuskf2dAqTKA3982-WlTVeDiPMQ9ubQaBmfnlgW07660';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || 'i9f-hoomB134FdYKUoXvVCG8phABT6VnxWHTA7tsmOE';

webpush.setVapidDetails(
  'mailto:eng.nader.reda@gmail.com',
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY
);

const FIRESTORE_BASE = 'https://firestore.googleapis.com/v1/projects/st-john-church-service/databases/(default)/documents';

function getCairoDateStr(dateObj = new Date()) {
  return dateObj.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
}

function parseCairoTimestampMs(field) {
  const raw = field?.timestampValue || field?.stringValue;
  if (!raw || typeof raw !== 'string') return null;

  let normalized = raw.trim();
  if (!normalized) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    normalized = `${normalized}T23:59:59+02:00`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)) {
    normalized = `${normalized}:00+02:00`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(normalized)) {
    normalized = `${normalized}+02:00`;
  }

  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : ms;
}

function formatCairoShortDate(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString('ar-EG', {
    timeZone: 'Africa/Cairo',
    weekday: 'long',
    day: 'numeric',
    month: 'short'
  });
}

async function fetchAllFirestoreDocs(collectionName, pageSize = 300) {
  const allDocs = [];
  let pageToken = '';

  do {
    const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
    const res = await fetch(`${FIRESTORE_BASE}/${collectionName}?pageSize=${pageSize}${tokenParam}`);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${collectionName} from Firestore (${res.status})`);
    }
    const data = await res.json();
    if (Array.isArray(data.documents)) {
      allDocs.push(...data.documents);
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);

  return allDocs;
}

function extractUserSubscriptions(fields) {
  const userSubsList = [];
  const arrayValues = fields.pushSubscriptions?.arrayValue?.values;
  if (Array.isArray(arrayValues)) {
    for (const val of arrayValues) {
      const str = val?.stringValue;
      if (!str) continue;
      try {
        const parsed = JSON.parse(str);
        if (parsed?.endpoint && !userSubsList.some(s => s.endpoint === parsed.endpoint)) {
          userSubsList.push(parsed);
        }
      } catch {}
    }
  }

  const singleStr = fields.pushSubscription?.stringValue;
  if (singleStr) {
    try {
      const parsed = JSON.parse(singleStr);
      if (parsed?.endpoint && !userSubsList.some(s => s.endpoint === parsed.endpoint)) {
        userSubsList.push(parsed);
      }
    } catch {}
  }

  return userSubsList;
}

function doesStudentMatchQuizGrade(quizGrade, studentGrade) {
  if (!quizGrade || quizGrade === 'all' || quizGrade === 'all_grades') return true;
  if (quizGrade === 'common_hall' || quizGrade === 'cycle_1' || quizGrade === 'first' || quizGrade === 'first_stage') {
    return studentGrade !== 'elisha';
  }
  if (quizGrade === 'first_only') return studentGrade === 'first';
  if (quizGrade === 'second_only') return studentGrade === 'second';
  if (quizGrade === 'elisha') return studentGrade === 'elisha';
  return quizGrade === studentGrade;
}

function buildUnifiedReminderPayload(pendingQuizzes, cairoDateStr) {
  const count = pendingQuizzes.length;

  if (count === 1) {
    const q = pendingQuizzes[0];
    const deadlineText = q.endMs
      ? ` (متاح حتى ${formatCairoShortDate(q.endMs)})`
      : '';
    return {
      title: `⏰ تذكير بحل: ${q.title}`,
      body: `لم تقم بتسليم (${q.title}) بعد${deadlineText}. يرجى الدخول للمنصة وحل الأسئلة قبل إغلاق باب التسليم.`,
      url: '/',
      tag: `thursday-reminder-${cairoDateStr}`
    };
  }

  const titlesList = pendingQuizzes.map(q => `• ${q.title}`).join('\n');
  return {
    title: `⏰ تذكير: لديك ${count} مسابقات/اختبارات مفتوحة`,
    body: `يرجى الدخول للمنصة لحل وتسليم:\n${titlesList}`,
    url: '/',
    tag: `thursday-reminder-${cairoDateStr}`
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const queryParams = req.query || {};
    const bodyParams = req.body || {};
    const force = queryParams.force === 'true' || bodyParams.force === true;
    const dryRun = queryParams.dryRun === 'true' || bodyParams.dryRun === true;

    const nowMs = Date.now();
    const cairoDateStr = getCairoDateStr(new Date(nowMs));
    const markerDocId = `thursday_reminder_${cairoDateStr}`;

    // Idempotency guard: prevent duplicate dispatches on the same Cairo date unless forced
    if (!force && !dryRun) {
      const markerRes = await fetch(`${FIRESTORE_BASE}/service_settings/${markerDocId}`);
      if (markerRes.ok) {
        return res.status(200).json({
          skipped: true,
          cairoDate: cairoDateStr,
          message: 'Thursday reminder was already dispatched today.'
        });
      }
    }

    // 1. Fetch exams and keep only currently active, open, and non-expired ones
    const examDocs = await fetchAllFirestoreDocs('service_exams', 100);
    const activeQuizzes = [];

    for (const doc of examDocs) {
      const f = doc.fields || {};
      const status = f.status?.stringValue || 'draft';
      if (status !== 'active') continue;

      const openAtMs = parseCairoTimestampMs(f.openAt);
      if (openAtMs && nowMs < openAtMs) continue;

      const closeAtMs = parseCairoTimestampMs(f.closeAt);
      const deadlineMs = parseCairoTimestampMs(f.deadline);
      const endMs = closeAtMs || deadlineMs || null;
      if (endMs && nowMs > endMs) continue;

      const id = doc.name.split('/').pop();
      const title = (f.title?.stringValue || 'مسابقة الأسبوع').trim();
      const grade = f.grade?.stringValue || 'common_hall';
      activeQuizzes.push({ id, title, grade, endMs });
    }

    if (activeQuizzes.length === 0) {
      return res.status(200).json({
        success: true,
        cairoDate: cairoDateStr,
        message: 'No currently open non-expired quizzes found to remind about.'
      });
    }

    // 2. Fetch all student users with push subscriptions
    const userDocs = await fetchAllFirestoreDocs('users', 300);
    const studentsMap = {};

    for (const uDoc of userDocs) {
      const f = uDoc.fields || {};
      const uId = uDoc.name.split('/').pop();
      const role = f.role?.stringValue;
      const grade = f.grade?.stringValue || 'first';

      if (role === 'student') {
        studentsMap[uId] = {
          id: uId,
          grade,
          subs: extractUserSubscriptions(f),
          submittedExamIds: new Set()
        };
      }
    }

    // 3. Fetch real submissions from exam_submissions (using userId, with studentId fallback)
    const subDocs = await fetchAllFirestoreDocs('exam_submissions', 300);
    for (const sDoc of subDocs) {
      const f = sDoc.fields || {};
      const examId = f.examId?.stringValue;
      const userId = f.userId?.stringValue || f.studentId?.stringValue;
      if (examId && userId && studentsMap[userId]) {
        studentsMap[userId].submittedExamIds.add(examId);
      }
    }

    // 4. Build ONE unified notification per unsubmitted student & deduplicate by endpoint
    // Group identical endpoint+payload pairs so each device receives at most 1 push
    const endpointToPayloadMap = new Map();
    let studentsRemindedCount = 0;

    for (const stId in studentsMap) {
      const st = studentsMap[stId];
      if (!st.subs || st.subs.length === 0) continue;

      const pendingQuizzes = activeQuizzes.filter(
        quiz => doesStudentMatchQuizGrade(quiz.grade, st.grade) && !st.submittedExamIds.has(quiz.id)
      );

      if (pendingQuizzes.length === 0) continue;

      studentsRemindedCount += 1;
      const payloadObj = buildUnifiedReminderPayload(pendingQuizzes, cairoDateStr);
      const payloadStr = JSON.stringify(payloadObj);

      for (const sub of st.subs) {
        if (sub?.endpoint && !endpointToPayloadMap.has(sub.endpoint)) {
          endpointToPayloadMap.set(sub.endpoint, { sub, payloadStr });
        }
      }
    }

    const totalEndpoints = endpointToPayloadMap.size;

    if (!dryRun && totalEndpoints > 0) {
      const pushPromises = Array.from(endpointToPayloadMap.values()).map(({ sub, payloadStr }) =>
        webpush.sendNotification(sub, Buffer.from(payloadStr, 'utf8')).catch(err => {
          console.warn('Push error to endpoint:', err.statusCode);
          return null;
        })
      );

      await Promise.allSettled(pushPromises);

      // Record daily completion marker
      await fetch(`${FIRESTORE_BASE}/service_settings/${markerDocId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            cairoDate: { stringValue: cairoDateStr },
            activeQuizzesCount: { integerValue: String(activeQuizzes.length) },
            studentsRemindedCount: { integerValue: String(studentsRemindedCount) },
            endpointsPushed: { integerValue: String(totalEndpoints) },
            dispatchedAt: { timestampValue: new Date().toISOString() }
          }
        })
      }).catch(err => console.warn('Failed to write Thursday reminder marker:', err));
    }

    return res.status(200).json({
      success: true,
      dryRun,
      cairoDate: cairoDateStr,
      eligibleQuizzesCount: activeQuizzes.length,
      eligibleQuizTitles: activeQuizzes.map(q => q.title),
      studentsRemindedCount,
      totalPushed: totalEndpoints
    });
  } catch (err) {
    console.error('Thursday reminder cron error:', err);
    return res.status(500).json({ error: err.message });
  }
}
