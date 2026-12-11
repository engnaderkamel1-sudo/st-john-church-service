import React, { useState, useEffect } from 'react';
import { 
  Award, QrCode, Sun, BookOpen, FileText, CheckSquare, Bell, Check, Menu, X, LogOut, Home, Trash2 
} from 'lucide-react';
import { db } from '../firebase';
import { collection, addDoc, query, where, getDocs, doc, getDoc, onSnapshot, serverTimestamp, updateDoc, setDoc, deleteDoc } from 'firebase/firestore';
import StudentHomeOverview from './student/StudentHomeOverview';
import StudentAttendance from './student/StudentAttendance';
import StudentSpiritualDiary from './student/StudentSpiritualDiary';
import StudentCurriculum from './student/StudentCurriculum';
import StudentExams from './student/StudentExams';
import StudentTasks from './student/StudentTasks';
import StageRegulationsModal from './common/StageRegulationsModal';
import UserProfileModal from './common/UserProfileModal';
import IncompleteProfileBanner from './common/IncompleteProfileBanner';
import AppSupportToolsDrawerSection from './common/AppSupportToolsDrawerSection';
import { triggerServerPush, registerServiceWorkerAndSubscribe } from '../services/webPushService';
import { genesisQuizPart3Data } from '../data/genesisQuizPart3Data';
import { calculateAttendancePoints, DEFAULT_STAGE_REGULATIONS, getDiaryPointsConfig } from '../utils/regulationsService';
import { getDailyServicePin, isValidServicePin } from '../utils/security';
import { formatNotificationTime, getNotificationTypeInfo } from '../utils/notificationSystem';
import { useBackHandler, useTabBackHandler, NAV_PRIORITY } from '../utils/navigationManager';
import { getExamScheduleState, getRecordedExamStartMs, recordExamStartIfNeeded, formatCairoDateTime } from '../utils/examSchedule';

export default function StudentDashboard({ user, onLogout, onUpdateUser, externalMenuTrigger }) {
  // Tabs: 'home', 'attendance', 'spiritual_diary', 'curriculum', 'exams', 'tasks', 'announcements'
  const [activeTab, setActiveTab] = useState('home');
  const [isNavDrawerOpen, setIsNavDrawerOpen] = useState(false);

  // Background Web Push Notification Banner state (only shown if not granted)
  const [hasNotifPermission, setHasNotifPermission] = useState(() => {
    return typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted';
  });
  const [isNotifBannerDismissed, setIsNotifBannerDismissed] = useState(false);
  const [isEnablingPush, setIsEnablingPush] = useState(false);

  const handleEnablePushNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      alert('متصفحك لا يدعم الإشعارات المباشرة.');
      return;
    }
    setIsEnablingPush(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setHasNotifPermission(true);
        await registerServiceWorkerAndSubscribe(user, { sendWelcomePush: true });
      }
    } catch (e) {
      console.warn('Error enabling notifications:', e);
    } finally {
      setIsEnablingPush(false);
    }
  };

  // Sync external menu trigger from top header
  useEffect(() => {
    if (externalMenuTrigger && externalMenuTrigger > 0) {
      setIsNavDrawerOpen(true);
    }
  }, [externalMenuTrigger]);

  const [showRegulationsModal, setShowRegulationsModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [isProfileBannerDismissed, setIsProfileBannerDismissed] = useState(false);
  const [previewPhotoModal, setPreviewPhotoModal] = useState(null);
  const [isWithinTime, setIsWithinTime] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [currentTimeStr, setCurrentTimeStr] = useState('');
  const [bypassTime, setBypassTime] = useState(false);
  const [servantOpenedAccess, setServantOpenedAccess] = useState(null);
  const [serviceStartTime, setServiceStartTime] = useState('10:30');
  const [stageRegulations, setStageRegulations] = useState(DEFAULT_STAGE_REGULATIONS);

  // Curriculum Firestore Live State
  const [subjectsData, setSubjectsData] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [activePreviewPdf, setActivePreviewPdf] = useState(null);
  const [activePreviewVideo, setActivePreviewVideo] = useState(null);
  const [activeCycle, setActiveCycle] = useState('cycle_1');

  // Mobile Back Button Management for Student Dashboard
  useTabBackHandler(activeTab, setActiveTab, 'home');
  useBackHandler(isNavDrawerOpen, () => setIsNavDrawerOpen(false), NAV_PRIORITY.DRAWER);
  useBackHandler(showRegulationsModal, () => setShowRegulationsModal(false), NAV_PRIORITY.MODAL);
  useBackHandler(showProfileModal, () => setShowProfileModal(false), NAV_PRIORITY.MODAL);
  useBackHandler(Boolean(previewPhotoModal), () => setPreviewPhotoModal(null), NAV_PRIORITY.LIGHTBOX);
  useBackHandler(Boolean(activePreviewPdf), () => setActivePreviewPdf(null), NAV_PRIORITY.LIGHTBOX);
  useBackHandler(Boolean(activePreviewVideo), () => setActivePreviewVideo(null), NAV_PRIORITY.LIGHTBOX);
  useBackHandler(activeTab === 'curriculum' && Boolean(selectedSubject), () => setSelectedSubject(null), NAV_PRIORITY.SUBVIEW);

  // Sync active academic cycle setting
  useEffect(() => {
    const unsubCycle = onSnapshot(doc(db, 'service_settings', 'academic_cycle'), (docSnap) => {
      if (docSnap.exists() && docSnap.data().activeCycle) {
        setActiveCycle(docSnap.data().activeCycle);
      }
    });
    return () => unsubCycle();
  }, []);

  // Sync real-time curriculum for current student grade or active academic cycle (Excluding servants' private curriculum)
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'service_curriculum'), (snapshot) => {
      const studentGrade = user.grade || 'first';
      const list = [];
      snapshot.forEach(docSnap => {
        const data = { id: docSnap.id, ...docSnap.data() };
        if (data.targetAudience === 'servants') return;

        // Elisha students get elisha curriculum
        if (studentGrade === 'elisha') {
          if (data.grade === 'elisha') list.push(data);
        } else {
          // First and second year prep students get the active academic cycle curriculum, common hall, or their grade
          const isTargetMatch = 
            data.grade === activeCycle || 
            (activeCycle === 'cycle_1' && data.grade === 'first') ||
            (activeCycle === 'cycle_2' && data.grade === 'second') ||
            data.grade === 'common_hall' ||
            data.grade === studentGrade;
          if (isTargetMatch) {
            list.push(data);
          }
        }
      });
      setSubjectsData(list);

      if (selectedSubject) {
        const updated = list.find(s => s.id === selectedSubject.id);
        if (updated) setSelectedSubject(updated);
      }
    }, (err) => {
      console.error('Error fetching student curriculum:', err);
    });

    return () => unsub();
  }, [user.grade, selectedSubject?.id, activeCycle]);

  // Dynamic Numeric PIN & QR Code Attendance State
  const [inputPinCode, setInputPinCode] = useState('');
  const [activeServerPin, setActiveServerPin] = useState('');
  const [activeServerCode, setActiveServerCode] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState('');

  // Attendance & Points State
  const [points, setPoints] = useState(user?.points || 0);
  const [attendanceStatus, setAttendanceStatus] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [offlineSyncMessage, setOfflineSyncMessage] = useState('');

  // Offline / Online Connection Event Listeners
  useEffect(() => {
    const handleOnline = async () => {
      setIsOffline(false);
      // Sync any pending localStorage attendance
      try {
        const pendingQueue = JSON.parse(localStorage.getItem('offline_attendance_queue') || '[]');
        if (pendingQueue.length > 0) {
          setOfflineSyncMessage('تمت استعادة الاتصال بالإنترنت! جاري مزامنة بيانات الحضور تلقائياً... 📡✓');
          for (const item of pendingQueue) {
            const checkQ = query(
              collection(db, 'attendance'),
              where('userId', '==', item.userId),
              where('date', '==', item.date)
            );
            const snap = await getDocs(checkQ);
            if (snap.empty) {
              await addDoc(collection(db, 'attendance'), {
                ...item,
                createdAt: serverTimestamp(),
                syncedOnlineAt: serverTimestamp()
              });
              const userRef = doc(db, 'users', item.userId);
              const userSnap = await getDoc(userRef);
              const currentPoints = userSnap.exists() ? (userSnap.data().points || 0) : 0;
              await updateDoc(userRef, { points: currentPoints + (item.pointsAwarded || 10) });
            }
          }
          localStorage.removeItem('offline_attendance_queue');
          setOfflineSyncMessage('تمت مزامنة حضورك واعتماد النقاط بنجاح عبر الإنترنت! 🎉');
          setTimeout(() => setOfflineSyncMessage(''), 5000);
        }
      } catch (err) {
        console.error('Offline queue sync error:', err);
      }
    };

    const handleOffline = () => {
      setIsOffline(true);
      setOfflineSyncMessage('');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user]);

  // Spiritual Diary State (Today & Yesterday allowed + History Analytics + Grace Period)
  const [diarySettings, setDiarySettings] = useState({
    serviceStartDate: '2026-10-02',
    gracePeriodDeadline: '2026-10-23T23:59:59'
  });

  // Sync spiritual diary settings from Firestore if customized by servants
  useEffect(() => {
    const unsubDiarySettings = onSnapshot(doc(db, 'service_settings', 'spiritual_diary'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setDiarySettings(prev => ({
          serviceStartDate: data.serviceStartDate || prev.serviceStartDate,
          gracePeriodDeadline: data.gracePeriodDeadline || prev.gracePeriodDeadline
        }));
      }
    }, (err) => console.log('Spiritual diary settings sync notice:', err));
    return () => unsubDiarySettings();
  }, []);

  const SERVICE_START_DATE = diarySettings.serviceStartDate;
  const GRACE_PERIOD_DEADLINE = diarySettings.gracePeriodDeadline;
  const isGracePeriodActive = new Date() <= new Date(GRACE_PERIOD_DEADLINE);

  const todayDateStr = new Date().toISOString().split('T')[0];
  const yesterdayDateStr = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const currentMonthStr = todayDateStr.substring(0, 7);
  const [selectedDiaryDate, setSelectedDiaryDate] = useState(todayDateStr);
  const [studentDiarySubTab, setStudentDiarySubTab] = useState('entry'); // 'entry' | 'history'
  const [selectedHistoryMonth, setSelectedHistoryMonth] = useState(currentMonthStr);
  const [diaryRecords, setDiaryRecords] = useState({
    [todayDateStr]: { baker: false, ghoroub: false, nowm: false, bible: false, communion: false, confession: false },
    [yesterdayDateStr]: { baker: false, ghoroub: false, nowm: false, bible: false, communion: false, confession: false }
  });

  // Calculate available entry dates: during grace period, allow all dates back to SERVICE_START_DATE; afterwards strictly today & yesterday
  const availableEntryDates = (() => {
    const dates = [];
    const minDateStr = isGracePeriodActive ? SERVICE_START_DATE : yesterdayDateStr;
    const cur = new Date(todayDateStr);
    const min = new Date(minDateStr);
    while (cur >= min) {
      dates.push(cur.toISOString().split('T')[0]);
      cur.setDate(cur.getDate() - 1);
    }
    return dates;
  })();

  const isEditableDate = (
    selectedDiaryDate === todayDateStr ||
    selectedDiaryDate === yesterdayDateStr ||
    (isGracePeriodActive && selectedDiaryDate >= SERVICE_START_DATE && selectedDiaryDate <= todayDateStr)
  );

  // Sync student's personal spiritual diary from Firestore
  useEffect(() => {
    if (!user?.id) return;
    const q = query(collection(db, 'spiritual_diaries'), where('userId', '==', user.id));
    const unsub = onSnapshot(q, (snapshot) => {
      const records = {};
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data.date) {
          records[data.date] = data;
        }
      });
      setDiaryRecords(prev => ({ ...prev, ...records }));
    }, (err) => console.error('Error fetching student spiritual diary:', err));

    return () => unsub();
  }, [user?.id]);

  const getRefTypeMeta = (type) => {
    switch (type) {
      case 'pdf':
        return { label: 'ملف PDF', icon: FileText, color: 'text-red-700 bg-red-50 border-red-200' };
      case 'doc':
        return { label: 'مستند Word', icon: FileText, color: 'text-blue-700 bg-blue-50 border-blue-200' };
      case 'excel':
        return { label: 'شيت Excel', icon: FileSpreadsheet, color: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
      case 'ppt':
        return { label: 'عرض PowerPoint', icon: FileText, color: 'text-amber-700 bg-amber-50 border-amber-200' };
      case 'image':
        return { label: 'صورة', icon: ImageIcon, color: 'text-cyan-700 bg-cyan-50 border-cyan-200' };
      case 'audio':
        return { label: 'تسجيل صوتي', icon: Music, color: 'text-purple-700 bg-purple-50 border-purple-200' };
      case 'video':
        return { label: 'فيديو يوتيوب', icon: Video, color: 'text-red-700 bg-red-50 border-red-200' };
      default:
        return { label: 'ملف مرفق', icon: File, color: 'text-slate-700 bg-slate-100 border-slate-300' };
    }
  };

  // Exams State (Populated exclusively from Firestore service_exams)
  const [availableExams, setAvailableExams] = useState([]);
  const [completedExams, setCompletedExams] = useState({});
  const [activeExam, setActiveExam] = useState(null);
  const [examAnswers, setExamAnswers] = useState({});
  const [examResult, setExamResult] = useState(null);

  // Tasks State (Only real servant-assigned tasks/competitions appear)
  const [tasks, setTasks] = useState([]);

  // Announcements / Notifications State (Real-time from Firestore notifications)
  const [announcements, setAnnouncements] = useState([]);

  // Sync attendance records & points from Firestore
  useEffect(() => {
    if (!user?.id) return;

    // Sync Points
    const unsubUser = onSnapshot(doc(db, 'users', user.id), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (typeof data.points === 'number') {
          setPoints(data.points);
        }
      }
    });

    // Sync Attendance history
    const qAttend = query(collection(db, 'attendance'), where('userId', '==', user.id));
    const unsubAttend = onSnapshot(qAttend, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setAttendanceRecords(list);
    }, (err) => console.log('Attendance listen err:', err));

    // Sync Exams for student grade (Active only + supports 'all' grades & cycle fallbacks)
    const qEx = collection(db, 'service_exams');
    const unsubEx = onSnapshot(qEx, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const studentGrade = user.grade || 'first';
      const relevantExams = list.filter(ex => {
        // Include active quizzes and closed/archived quizzes for self-training archive, but exclude unpublished drafts
        if (ex.status === 'draft') return false;
        if (!ex.grade || ex.grade === 'all' || ex.grade === 'all_grades') return true;
        // Common Hall / Cycle 1 / First Stage (Servants Prep year 1 + year 2 shared classroom)
        if (ex.grade === 'common_hall' || ex.grade === 'cycle_1' || ex.grade === 'first' || ex.grade === 'first_stage') {
          return studentGrade !== 'elisha';
        }
        if (ex.grade === 'first_only') return studentGrade === 'first';
        if (ex.grade === 'second_only') return studentGrade === 'second';
        if (ex.grade === 'elisha') return studentGrade === 'elisha';
        if (ex.grade === studentGrade) return true;
        return false;
      });
      // Sort newest first
      relevantExams.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

      // Ensure genesisQuizPart3 is available immediately for common hall
      const hasGenesis3 = relevantExams.some(ex => ex.id === genesisQuizPart3Data.id || ((ex.title || '').includes('28') && (ex.title || '').includes('35')));
      if (!hasGenesis3 && studentGrade !== 'elisha') {
        relevantExams.unshift({
          ...genesisQuizPart3Data,
          createdBy: genesisQuizPart3Data.createdBy || 'الخادم المسؤول',
          createdAt: { seconds: Math.floor(Date.now() / 1000) }
        });
      }

      // Deduplication by title to prevent any duplicate active tasks
      const seenTitles = new Set();
      const uniqueRelevant = [];
      for (const ex of relevantExams) {
        const norm = (ex.title || '').trim().replace(/\s+/g, ' ');
        if (norm && seenTitles.has(norm)) continue;
        if (norm) seenTitles.add(norm);
        uniqueRelevant.push(ex);
      }
      setAvailableExams(uniqueRelevant);
    }, (err) => console.log('Student exams fetch info:', err));

    // Sync Student's Completed Exams / Submissions
    const qSubmissions = query(collection(db, 'exam_submissions'), where('userId', '==', user.id));
    const unsubSubmissions = onSnapshot(qSubmissions, (snap) => {
      const map = {};
      snap.forEach(d => {
        const data = d.data();
        if (data.examId) {
          map[data.examId] = { id: d.id, ...data };
        }
      });
      setCompletedExams(map);
    }, (err) => console.log('Submissions fetch info:', err));

    // Sync Announcements & Notifications for student
    const notifTargets = ['ALL', user.id];
    if (user.grade) {
      notifTargets.push(user.grade);
      if (user.grade === 'first' || user.grade === 'second') {
        notifTargets.push('common_hall');
        notifTargets.push('cycle_1');
      }
    }
    const qNotif = query(
      collection(db, 'notifications'), 
      where('targetUserId', 'in', notifTargets)
    );
    const unsubNotif = onSnapshot(qNotif, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setAnnouncements(list);
    }, (err) => console.log('Student notif fetch info:', err));

    return () => {
      unsubUser();
      unsubAttend();
      unsubEx();
      unsubSubmissions();
      unsubNotif();
    };
  }, [user?.id, user?.grade]);

  // Check 10:30 AM to 02:00 PM OR remote permission opened by servant
  useEffect(() => {
    const checkTimeWindow = () => {
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const totalMinutes = hours * 60 + minutes;
      const [startH, startM] = (serviceStartTime || '10:30').split(':').map(Number);
      const startMinutes = (startH || 10) * 60 + (startM || 30);
      const endMinutes = 14 * 60; // 02:00 PM

      const inWindow = totalMinutes >= startMinutes && totalMinutes <= endMinutes;
      setIsWithinTime(inWindow);
      setNowMs(now.getTime());
      setCurrentTimeStr(now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
    };

    checkTimeWindow();
    const interval = setInterval(checkTimeWindow, 30000);

    // Listen to Remote Access Settings in Firestore (للجميع أو لهذا المخدوم)
    const unsubAll = onSnapshot(doc(db, 'service_settings', 'attendance_window'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.activePin) {
          setActiveServerPin(data.activePin.toString());
        }
        if (data.activeCode) {
          setActiveServerCode(data.activeCode);
        }
        if (data.serviceStartTime) {
          setServiceStartTime(data.serviceStartTime);
        }
        if (data.isOpenForAll && new Date(data.validUntil) > new Date()) {
          setBypassTime(true);
          setServantOpenedAccess({ openedBy: data.openedBy, type: 'all' });
        }
      }
    });

    // Listen to Stage Regulations in real-time
    const unsubRegs = onSnapshot(doc(db, 'service_settings', 'stage_regulations'), (docSnap) => {
      if (docSnap.exists()) {
        setStageRegulations(docSnap.data());
      }
    });

    let unsubSpecific = () => {};
    if (user?.id) {
      unsubSpecific = onSnapshot(doc(db, 'remote_access', user.id), (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.activePin) {
            setActiveServerPin(data.activePin.toString());
          }
          if (data.isOpen && new Date(data.validUntil) > new Date()) {
            setBypassTime(true);
            setServantOpenedAccess({ openedBy: data.openedBy, type: 'specific' });
          }
        }
      });
    }

    return () => {
      clearInterval(interval);
      unsubAll();
      unsubRegs();
      unsubSpecific();
    };
  }, [user?.id]);

  // Handle Attendance by Numeric PIN Code (Offline-First + Deterministic Validation)
  const handlePinAttendance = async (e) => {
    e?.preventDefault();
    if (!inputPinCode || inputPinCode.trim().length === 0) {
      setPinError('يرجى كتابة رقم الكود');
      return;
    }

    setPinLoading(true);
    setPinError('');

    try {
      const entered = inputPinCode.trim();
      const todayDateOnly = new Date().toISOString().split('T')[0];

      // 1. Validate PIN against active server PIN or daily offline deterministic PIN
      const isPinValid = isValidServicePin(entered, activeServerPin, todayDateOnly);
      if (!isPinValid) {
        setPinError('الكود الرقمي غير صحيح، يرجى التأكد من الخادم المسؤول في القاعة.');
        setPinLoading(false);
        return;
      }

      // 2. Prevent Double Attendance: check local records and queue first
      const offlineQueue = JSON.parse(localStorage.getItem('offline_attendance_queue') || '[]');
      const alreadyInQueue = offlineQueue.some(item => item.userId === user.id && item.date === todayDateOnly);
      const alreadyInState = attendanceRecords.some(r => r.date === todayDateOnly || (typeof r.date === 'string' && r.date.includes('اليوم')));

      if (alreadyInQueue || alreadyInState) {
        setPinError('لقد قمت بتسجيل حضورك بالفعل لهذا اليوم! 🙏');
        setPinLoading(false);
        return;
      }

      // If online, also check Firestore
      if (navigator.onLine) {
        try {
          const checkAttendQ = query(
            collection(db, 'attendance'),
            where('userId', '==', user.id),
            where('date', '==', todayDateOnly)
          );
          const existingSnap = await getDocs(checkAttendQ);
          if (!existingSnap.empty) {
            setPinError('لقد قمت بتسجيل حضورك بالفعل لهذا اليوم! 🙏');
            setPinLoading(false);
            return;
          }
        } catch (checkErr) {
          console.warn('Network check skipped, falling back to local verification:', checkErr);
        }
      }

      // 3. Calculate Official Regulation Attendance Points
      const calcResult = calculateAttendancePoints({
        stageRegulations,
        grade: user.grade || 'first',
        serviceStartTime: serviceStartTime || '10:30',
        currentTime: new Date()
      });
      const pointsAwarded = calcResult.points;
      const punctualityStatus = calcResult.punctualityStatus;

      // 4. Record attendance: Firestore if online, otherwise offline queue
      const todayStr = new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const recordPayload = {
        userId: user.id,
        userName: user.fullName,
        phone: user.phone,
        grade: user.grade || 'first',
        date: todayDateOnly,
        dateFormatted: todayStr,
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        type: 'numeric_pin',
        pinUsed: entered,
        status: 'حاضر',
        pointsAwarded: pointsAwarded,
        punctualityStatus: punctualityStatus,
        createdAt: serverTimestamp()
      };

      let recordedOnline = false;
      if (navigator.onLine) {
        try {
          await addDoc(collection(db, 'attendance'), recordPayload);
          const userRef = doc(db, 'users', user.id);
          const userSnap = await getDoc(userRef);
          const currentPoints = userSnap.exists() ? (userSnap.data().points || 0) : 0;
          await updateDoc(userRef, { points: currentPoints + pointsAwarded });
          recordedOnline = true;

          // In-app confirmation notification for student
          addDoc(collection(db, 'notifications'), {
            targetUserId: user.id,
            title: '✓ تم تسجيل حضورك في الخدمة بنجاح',
            desc: `حضور مبارك! تم تسجيل حضورك بتاريخ اليوم وإضافة (${pointsAwarded}) نقطة تميز لرصيدك 🌟`,
            time: 'الآن',
            type: 'attendance_self_confirmed',
            createdAt: serverTimestamp()
          }).catch(() => {});
        } catch (netErr) {
          console.warn('Could not save to Firestore online, saving to offline queue:', netErr);
        }
      }

      if (!recordedOnline) {
        // Save to offline queue
        offlineQueue.push({
          ...recordPayload,
          createdAt: new Date().toISOString()
        });
        localStorage.setItem('offline_attendance_queue', JSON.stringify(offlineQueue));
        setOfflineSyncMessage('تم تسجيل حضورك بالكود وحفظه محلياً! 📡 سيتم اعتماد النقاط فور عودة الإنترنت.');
      }

      if (navigator.vibrate) {
        try { navigator.vibrate(200); } catch (vErr) {}
      }

      setAttendanceStatus('success');
      setAttendanceRecords(prev => [
        { id: Date.now().toString(), date: `اليوم (${punctualityStatus})`, status: 'حاضر', time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }), points: pointsAwarded },
        ...prev
      ]);
      setInputPinCode('');
    } catch (err) {
      console.error('Error submitting pin attendance:', err);
      setPinError('حدث خطأ أثناء تسجيل الحضور، يرجى المحاولة مرة أخرى.');
    } finally {
      setPinLoading(false);
    }
  };

  const handleScanQrCode = async (scannedText) => {
    if (!scannedText || typeof scannedText !== 'string') {
      return { success: false, message: 'تعذر قراءة الكود، يرجى المحاولة مرة أخرى.' };
    }

    const todayDateOnly = new Date().toISOString().split('T')[0];
    const cleanScanned = scannedText.trim();

    // 1. Validate Scanned QR Code against active service code
    const isValid = 
      (activeServerCode && cleanScanned === activeServerCode.trim()) ||
      cleanScanned === `STJOHN-ATTENDANCE-${todayDateOnly}` ||
      (cleanScanned.startsWith('STJOHN-ATTENDANCE-') && cleanScanned.includes(todayDateOnly));

    if (!isValid) {
      return { success: false, message: 'الكود الممسوح غير صحيح أو ليس كود خدمة اليوم!' };
    }

    // 2. Check if student already registered attendance today
    try {
      const checkAttendQ = query(
        collection(db, 'attendance'),
        where('userId', '==', user.id),
        where('date', '==', todayDateOnly)
      );
      const existingSnap = await getDocs(checkAttendQ);
      if (!existingSnap.empty) {
        return { success: false, message: 'لقد قمت بتسجيل حضورك بالفعل لهذا اليوم! 🙏' };
      }
    } catch (checkErr) {
      console.warn('Could not check double attendance:', checkErr);
    }

    // 3. Calculate Official Regulation Attendance Points
    const calcResult = calculateAttendancePoints({
      stageRegulations,
      grade: user.grade || 'first',
      serviceStartTime: serviceStartTime || '10:30',
      currentTime: new Date()
    });
    const pointsAwarded = calcResult.points;
    const punctualityStatus = calcResult.punctualityStatus;

    // 4. Record attendance in Firestore or offline queue
    const todayFormatted = new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const recordPayload = {
      userId: user.id,
      userName: user.fullName,
      phone: user.phone,
      grade: user.grade || 'first',
      date: todayDateOnly,
      dateFormatted: todayFormatted,
      time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      type: 'qr_scan',
      qrScanned: cleanScanned,
      status: 'حاضر',
      pointsAwarded: pointsAwarded,
      punctualityStatus: punctualityStatus,
      createdAt: serverTimestamp()
    };

    try {
      await addDoc(collection(db, 'attendance'), recordPayload);

      // In-app confirmation notification for student
      addDoc(collection(db, 'notifications'), {
        targetUserId: user.id,
        title: '✓ تم تسجيل حضورك بالكاميرا بنجاح',
        desc: `حضور مبارك! تم مسح كود الـ QR بنجاح وإضافة (${pointsAwarded}) نقطة تميز لرصيدك 🌟`,
        time: 'الآن',
        type: 'attendance_self_confirmed',
        createdAt: serverTimestamp()
      }).catch(() => {});
    } catch (e) {
      console.warn('QR scan saved offline:', e);
      try {
        const queue = JSON.parse(localStorage.getItem('offline_attendance_queue') || '[]');
        queue.push({ ...recordPayload, createdAt: new Date().toISOString() });
        localStorage.setItem('offline_attendance_queue', JSON.stringify(queue));
        setOfflineSyncMessage('تم حفظ الحضور بالكاميرا محلياً! سيتم الرفع تلقائياً عند عودة النت 📡');
      } catch (err) {}
    }

    if (navigator.vibrate) {
      try { navigator.vibrate(200); } catch (vErr) {}
    }

    setAttendanceStatus('success');
    setAttendanceRecords(prev => [
      { id: Date.now().toString(), date: `اليوم (${punctualityStatus} - مسح QR)`, status: 'حاضر', time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }), points: pointsAwarded },
      ...prev
    ]);

    return { success: true };
  };

  const handleToggleDiaryItem = async (key, pts) => {
    if (!isEditableDate) return;

    const currentDayData = diaryRecords[selectedDiaryDate] || {
      baker: false,
      ghoroub: false,
      nowm: false,
      bible: false,
      communion: false,
      confession: false
    };
    const nextVal = !currentDayData[key];
    const updatedDay = {
      ...currentDayData,
      [key]: nextVal,
      userId: user.id,
      userName: user.fullName || 'مخدوم',
      userRole: 'student',
      grade: user.grade || 'first',
      date: selectedDiaryDate,
      month: selectedDiaryDate.substring(0, 7),
      year: new Date(selectedDiaryDate).getFullYear()
    };

    setDiaryRecords(prev => ({ ...prev, [selectedDiaryDate]: updatedDay }));

    try {
      const docId = `${user.id}_${selectedDiaryDate}`;
      await setDoc(doc(db, 'spiritual_diaries', docId), {
        ...updatedDay,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.error('Error saving student diary to Firestore:', err);
    }
  };

  const handleSubmitExam = async (exam) => {
    if (exam.status && exam.status !== 'active') {
      alert('عفواً، هذه المسابقة موقوفة أو مغلقة حالياً من قبل الخدام.');
      setActiveExam(null);
      return;
    }

    const startedAtMs = getRecordedExamStartMs(user?.id, exam.id);
    const scheduleState = getExamScheduleState(exam, Date.now(), startedAtMs);
    if (!scheduleState.canSubmit) {
      alert('عفواً، انتهى الموعد المحدد لتسليم هذا الامتحان.');
      setActiveExam(null);
      return;
    }

    let autoScore = 0;
    const questionScores = {};
    const questionsList = exam.questions || [];
    questionsList.forEach(q => {
      const isMcq = q.type === 'mcq' || q.type === 'multiple_choice';
      if (isMcq || q.type === 'true_false') {
        const pts = examAnswers[q.id] === q.correctAnswer ? (Number(q.points) || 1) : 0;
        autoScore += pts;
        questionScores[q.id] = pts;
      }
    });

    const calculatedTotalScore = exam.totalScore || (questionsList.length > 0 
      ? questionsList.reduce((sum, q) => sum + (Number(q.points) || 1), 0)
      : 20);

    const hasSubjective = questionsList.some(q => q.type === 'essay' || q.type === 'fill_blank');
    const requiresApproval = Boolean(exam.requiresManualApproval || hasSubjective);

    const result = { 
      examId: exam.id, 
      examTitle: exam.title || 'مسابقة بدون عنوان',
      subject: exam.subject || 'عام',
      type: exam.type || 'formal_exam',
      grade: user.grade || 'first',
      userId: user.id,
      userName: user.fullName || 'مخدوم',
      userPhone: user.phone || '',
      answers: examAnswers,
      autoScore,
      questionScores,
      totalScore: calculatedTotalScore,
      essayPending: hasSubjective,
      requiresApproval,
      isApproved: !requiresApproval,
      gradingStatus: requiresApproval ? 'pending_ai' : 'approved',
      finalScore: requiresApproval ? null : autoScore,
      submittedAt: new Date().toLocaleTimeString('ar-EG'),
      date: new Date().toISOString().split('T')[0]
    };

    setExamResult(result);
    setCompletedExams(prev => ({ ...prev, [exam.id]: result }));
    try {
      localStorage.removeItem(`st_john_exam_draft_${user?.id || 'guest'}_${exam.id}`);
    } catch {}

    try {
      const docRef = await addDoc(collection(db, 'exam_submissions'), {
        ...result,
        createdAt: serverTimestamp()
      });

      if (requiresApproval) {
        fetch('/api/grade-exam', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ submissionId: docRef.id, examId: exam.id })
        }).catch(() => {});
      }
    } catch (err) {
      console.log('Error saving exam submission to Firestore:', err);
    }
  };

  const handleSubmitTask = async (task, answers, autoScore, totalScore, isPracticeMode = false) => {
    if (isPracticeMode) {
      // Practice mode: self-study only
      return;
    }

    const result = {
      examId: task.id,
      examTitle: task.title || 'تاسك بدون عنوان',
      subject: task.subject || 'عام',
      grade: user.grade || 'first',
      userId: user.id,
      userName: user.fullName || 'مخدوم',
      userPhone: user.phone || '',
      answers: answers,
      autoScore,
      totalScore: totalScore || task.totalScore || 20,
      submittedAt: new Date().toLocaleTimeString('ar-EG'),
      date: new Date().toISOString().split('T')[0]
    };

    setCompletedExams(prev => ({ ...prev, [task.id]: result }));

    try {
      await addDoc(collection(db, 'exam_submissions'), {
        ...result,
        createdAt: serverTimestamp()
      });

      // Confirmation notification for the student
      addDoc(collection(db, 'notifications'), {
        targetUserId: user.id,
        title: `✅ تم تسليم: ${task.title || 'المسابقة'}`,
        desc: `تم استلام إجاباتك بنجاح وحصولك على ${autoScore} من ${totalScore || task.totalScore || 20} درجة. عاش يا بطل! 👏`,
        time: 'الآن',
        type: 'task_submitted',
        createdAt: serverTimestamp()
      }).catch(() => {});

      // Alert notification for Servants & Leadership (جميع الخدام وأمين الخدمة والمشرف العام)
      addDoc(collection(db, 'notifications'), {
        targetUserId: 'SERVANTS',
        title: `📝 تسليم مسابقة: ${user.fullName || 'مخدوم'}`,
        desc: `قام ${user.fullName || 'مخدوم'} بتسليم (${task.title || 'مسابقة'}) بنتيجة ${autoScore}/${totalScore || task.totalScore || 20}.`,
        time: 'الآن',
        type: 'task_submission_servant',
        createdAt: serverTimestamp()
      }).catch(() => {});

      // Background Web Push to all servants & leadership
      triggerServerPush({
        targetRole: 'servants',
        targetUserId: 'SERVANTS',
        title: `📝 تسليم مسابقة: ${user.fullName || 'مخدوم'}`,
        body: `قام ${user.fullName || 'مخدوم'} بتسليم (${task.title || 'مسابقة'}) بنتيجة ${autoScore}/${totalScore || task.totalScore || 20}.`,
        url: '/'
      }).catch(() => {});
    } catch (err) {
      console.log('Error saving task submission:', err);
    }
  };

  const handleCompleteTask = (taskId) => {
    setTasks(prev => prev.map(t => {
      if (t.id === taskId) {
        return { ...t, completed: true };
      }
      return t;
    }));
  };

  const handleDeleteAnnouncement = async (notifId, e) => {
    if (e) e.stopPropagation();
    try {
      await deleteDoc(doc(db, 'notifications', notifId));
    } catch (err) {
      console.warn('Failed to delete notification:', err);
    }
    setAnnouncements(prev => prev.filter(item => item.id !== notifId));
  };

  const currentDayDiary = (diaryRecords || {})[selectedDiaryDate] || { baker: false, ghoroub: false, nowm: false, bible: false, communion: false, confession: false };

  const getGradeTitle = (g) => {
    const titles = { first: 'سنة أولى إعداد خدام', second: 'سنة ثانية إعداد خدام', third: 'سنة ثالثة إعداد خدام', elisha: 'فصل أليشع' };
    return titles[g] || g;
  };

  const openPendingFormalExams = availableExams.filter((ex) => {
    if (!ex || (ex.type !== 'term_exam' && ex.type !== 'formal_exam') || ex.status !== 'active') {
      return false;
    }
    if (completedExams && completedExams[ex.id]) {
      return false;
    }
    const startedMs = getRecordedExamStartMs(user?.id, ex.id);
    const sched = getExamScheduleState(ex, nowMs, startedMs);
    return sched.canStart || sched.canSubmit;
  });

  const primaryOpenExam = openPendingFormalExams[0] || null;
  const primaryOpenExamSched = primaryOpenExam
    ? getExamScheduleState(primaryOpenExam, nowMs, getRecordedExamStartMs(user?.id, primaryOpenExam.id))
    : null;

  const handleEnterOpenExamBanner = () => {
    setActiveTab('exams');
    if (openPendingFormalExams.length === 1 && primaryOpenExam) {
      const startedMs = recordExamStartIfNeeded(user?.id, primaryOpenExam.id, Date.now());
      const sched = getExamScheduleState(primaryOpenExam, Date.now(), startedMs);
      if (sched.canStart || sched.canSubmit) {
        let draft = {};
        try {
          const saved = localStorage.getItem(`st_john_exam_draft_${user?.id || 'guest'}_${primaryOpenExam.id}`);
          if (saved) draft = JSON.parse(saved);
        } catch {}
        setActiveExam(primaryOpenExam);
        setExamAnswers(draft);
        setExamResult(null);
      }
    }
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-12">
      {/* Student Profile Card (Light Mode) */}
      <div className="bg-white border border-slate-200 rounded-3xl p-3.5 sm:p-5 shadow-sm flex items-center justify-between gap-3">
        <div 
          onClick={() => setShowProfileModal(true)}
          className="flex items-center gap-2.5 sm:gap-3.5 text-right min-w-0 cursor-pointer group p-1.5 rounded-2xl hover:bg-slate-50 transition-all"
          title="بيانات الحساب وتسجيل الخروج"
        >
          <div 
            onClick={(e) => {
              if (user?.photoUrl) {
                e.stopPropagation();
                setPreviewPhotoModal({ url: user.photoUrl, title: user.fullName || 'مخدوم' });
              }
            }}
            className="w-10 h-10 sm:w-14 sm:h-14 rounded-2xl bg-maroon-50 border border-maroon-200 text-maroon-900 flex items-center justify-center font-bold text-lg sm:text-xl shrink-0 shadow-xs group-hover:scale-105 transition-transform overflow-hidden relative"
            title={user?.photoUrl ? "عرض الصورة الشخصية" : ""}
          >
            {user?.photoUrl ? (
              <img src={user.photoUrl} alt={user?.fullName || 'صورة'} className="w-full h-full object-cover" />
            ) : (
              <span>{user?.fullName ? user.fullName[0] : 'م'}</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate group-hover:text-maroon-800 transition-colors">
                أهلاً يا {user?.fullName || 'مخدوم'}
              </h2>
              <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full font-bold">
                ⚙️
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
              <span className="bg-maroon-800 text-white px-2 py-0.5 rounded-full font-bold text-[9px] sm:text-[10px]">
                {getGradeTitle(user?.grade)}
              </span>
              <span className="font-mono text-[11px] truncate" dir="ltr">{user?.phone || ''}</span>
            </div>
          </div>
        </div>

        {/* Stats & Regulations & Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (window.confirm('هل تريد بالتأكيد تسجيل الخروج؟')) {
                onLogout();
              }
            }}
            className="p-2 sm:px-3 sm:py-1.5 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1.5 text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
            title="تسجيل الخروج"
          >
            <LogOut className="w-4 h-4 text-rose-600" />
            <span className="hidden md:inline">خروج</span>
          </button>
        </div>
      </div>

      {/* Quick Navigation Pills for Mobile & Tablet */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none font-cairo">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className={`shrink-0 py-2 px-3.5 rounded-2xl text-xs font-black transition-all border flex items-center gap-1.5 cursor-pointer active:scale-95 ${
            activeTab === 'home'
              ? 'bg-maroon-800 text-white border-maroon-900 shadow-2xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Home className="w-3.5 h-3.5 text-gold-300" />
          <span>الرئيسية</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={`shrink-0 py-2 px-3 rounded-2xl text-xs font-black transition-all border flex items-center gap-1.5 cursor-pointer active:scale-95 ${
            activeTab === 'attendance'
              ? 'bg-maroon-800 text-white border-maroon-900 shadow-2xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <QrCode className="w-3.5 h-3.5" />
          <span>الحضور</span>
          {(isWithinTime || bypassTime) && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('spiritual_diary')}
          className={`shrink-0 py-2 px-3 rounded-2xl text-xs font-black transition-all border flex items-center gap-1.5 cursor-pointer active:scale-95 ${
            activeTab === 'spiritual_diary'
              ? 'bg-maroon-800 text-white border-maroon-900 shadow-2xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Sun className="w-3.5 h-3.5 text-amber-500" />
          <span>النوتة</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('curriculum')}
          className={`shrink-0 py-2 px-3 rounded-2xl text-xs font-black transition-all border flex items-center gap-1.5 cursor-pointer active:scale-95 ${
            activeTab === 'curriculum'
              ? 'bg-maroon-800 text-white border-maroon-900 shadow-2xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 text-blue-600" />
          <span>المناهج</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('exams')}
          className={`shrink-0 py-2 px-3 rounded-2xl text-xs font-black transition-all border flex items-center gap-1.5 cursor-pointer active:scale-95 ${
            activeTab === 'exams'
              ? 'bg-maroon-800 text-white border-maroon-900 shadow-2xs'
              : openPendingFormalExams.length > 0
              ? 'bg-amber-50 text-maroon-900 border-amber-300 hover:bg-amber-100'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <FileText className={`w-3.5 h-3.5 ${activeTab === 'exams' ? 'text-gold-300' : 'text-purple-600'}`} />
          <span>الامتحانات</span>
          {openPendingFormalExams.length > 0 && (
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`shrink-0 py-2 px-3 rounded-2xl text-xs font-black transition-all border flex items-center gap-1.5 cursor-pointer active:scale-95 ${
            activeTab === 'tasks'
              ? 'bg-maroon-800 text-white border-maroon-900 shadow-2xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <CheckSquare className="w-3.5 h-3.5" />
          <span>التاسكات</span>
        </button>
      </div>

      {/* Incomplete Profile Reminder Banner for Students */}
      <IncompleteProfileBanner
        user={user}
        dismissed={isProfileBannerDismissed}
        onDismiss={() => setIsProfileBannerDismissed(true)}
        onOpenProfile={() => setShowProfileModal(true)}
      />

      {/* Prominent Active Formal Exam Banner */}
      {primaryOpenExam && activeTab !== 'exams' && (
        <button
          type="button"
          onClick={handleEnterOpenExamBanner}
          className="w-full text-right bg-gradient-to-l from-maroon-950 via-maroon-900 to-slate-900 hover:from-maroon-900 hover:via-maroon-800 hover:to-slate-900 text-white p-3.5 sm:p-4 rounded-2xl shadow-md border border-gold-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-cairo animate-in fade-in duration-300 cursor-pointer active:scale-[0.99] transition-all"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gold-400 text-maroon-950 flex items-center justify-center shrink-0 shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>امتحان متاح الآن</span>
                </span>
                {primaryOpenExam.subject && (
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-gold-200 text-[10px] font-bold">
                    {primaryOpenExam.subject}
                  </span>
                )}
              </div>
              <p className="font-black text-xs sm:text-sm text-white leading-snug">
                {primaryOpenExam.title}
              </p>
              {primaryOpenExam.closeAt && (
                <p className="text-[11px] text-amber-200/90 font-medium">
                  يغلق: {formatCairoDateTime(primaryOpenExamSched?.inGrace ? primaryOpenExamSched.graceEndAtMs : primaryOpenExam.closeAt)}
                </p>
              )}
              {openPendingFormalExams.length > 1 && (
                <p className="text-[10px] text-slate-300 font-bold">
                  يوجد {openPendingFormalExams.length} امتحانات متاحة حالياً
                </p>
              )}
            </div>
          </div>

          <span className="w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-gold-400 to-amber-400 text-maroon-950 font-black text-xs rounded-xl shadow-xs shrink-0 text-center">
            {primaryOpenExamSched?.inGrace ? 'استكمال الامتحان الآن' : 'دخول الامتحان الآن'}
          </span>
        </button>
      )}

      {/* Gentle Mobile Notification Activation Banner for Students */}
      {!hasNotifPermission && !isNotifBannerDismissed && (
        <div className="bg-gradient-to-r from-maroon-900 via-maroon-800 to-maroon-900 text-white p-3 sm:p-3.5 rounded-2xl shadow-md border border-amber-500/30 flex items-center justify-between gap-3 font-cairo animate-in fade-in duration-300">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-400 text-maroon-950 flex items-center justify-center shrink-0 shadow-xs">
              <Bell className="w-4 h-4 animate-bounce" />
            </div>
            <div className="min-w-0">
              <p className="font-black text-xs sm:text-sm text-amber-300 truncate">
                تفعيل إشعارات الخدمة والمحاضرات 🔔
              </p>
              <p className="text-[11px] text-white/80 hidden sm:block truncate">
                لتصلك المحاضرات والمسابقات فور نشرها حتى والتطبيق مغلق.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isEnablingPush}
              onClick={handleEnablePushNotifications}
              className="px-3 py-1.5 bg-gradient-to-r from-amber-400 to-amber-500 text-maroon-950 font-black text-xs rounded-xl shadow-xs hover:from-amber-300 hover:to-amber-400 transition-all cursor-pointer active:scale-95 disabled:opacity-60"
            >
              {isEnablingPush ? 'جاري التفعيل...' : 'تفعيل الآن'}
            </button>
            <button
              type="button"
              onClick={() => setIsNotifBannerDismissed(true)}
              className="p-1.5 text-white/60 hover:text-white rounded-lg transition-colors cursor-pointer"
              title="إخفاء مؤقت"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Slide-Over Navigation Drawer for Students */}
      {isNavDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden font-cairo">
          {/* Backdrop Blur Overlay */}
          <div 
            onClick={() => setIsNavDrawerOpen(false)}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity duration-300"
          />

          {/* Drawer Slide-in from Right (RTL) */}
          <div className="fixed inset-y-0 right-0 max-w-xs w-full bg-white shadow-2xl z-50 flex flex-col justify-between border-l border-slate-200 animate-in slide-in-from-right duration-250">
            {/* Drawer Header */}
            <div>
              <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/80">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-maroon-900 text-gold-300 flex items-center justify-center font-bold">
                    <BookOpen className="w-5 h-5" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsNavDrawerOpen(false)}
                  className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
                  title="إغلاق القائمة"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Navigation Items */}
              <nav className="p-3 space-y-1.5 overflow-y-auto max-h-[calc(100vh-140px)]">
                {/* Official Stage Regulation Button (On hold until unified scoring launch) */}

                {/* Home Overview Tab */}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('home');
                    setIsNavDrawerOpen(false);
                  }}
                  className={`w-full text-right py-3 px-3.5 rounded-2xl flex items-center gap-3 text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'home'
                      ? 'bg-maroon-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Home className={`w-4 h-4 ${activeTab === 'home' ? 'text-gold-300' : 'text-slate-500'}`} />
                  <span>الرئيسية ولوحة إنجازي</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('attendance');
                    setIsNavDrawerOpen(false);
                  }}
                  className={`w-full text-right py-3 px-3.5 rounded-2xl flex items-center gap-3 text-xs font-bold transition-all ${
                    activeTab === 'attendance'
                      ? 'bg-maroon-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <QrCode className={`w-4 h-4 ${activeTab === 'attendance' ? 'text-gold-300' : 'text-slate-500'}`} />
                  <span>تسجيل حضور</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('spiritual_diary');
                    setIsNavDrawerOpen(false);
                  }}
                  className={`w-full text-right py-3 px-3.5 rounded-2xl flex items-center gap-3 text-xs font-bold transition-all ${
                    activeTab === 'spiritual_diary'
                      ? 'bg-maroon-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Sun className={`w-4 h-4 ${activeTab === 'spiritual_diary' ? 'text-gold-300' : 'text-amber-500'}`} />
                  <span>النوتة الروحية</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('curriculum');
                    setIsNavDrawerOpen(false);
                  }}
                  className={`w-full text-right py-3 px-3.5 rounded-2xl flex items-center gap-3 text-xs font-bold transition-all ${
                    activeTab === 'curriculum'
                      ? 'bg-maroon-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className={`w-4 h-4 ${activeTab === 'curriculum' ? 'text-gold-300' : 'text-slate-500'}`} />
                  <span>المنهج والمواد</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('exams');
                    setIsNavDrawerOpen(false);
                  }}
                  className={`w-full text-right py-3 px-3.5 rounded-2xl flex items-center justify-between gap-3 text-xs font-bold transition-all ${
                    activeTab === 'exams'
                      ? 'bg-maroon-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <FileText className={`w-4 h-4 ${activeTab === 'exams' ? 'text-gold-300' : 'text-slate-500'}`} />
                    <span>الامتحانات</span>
                  </span>
                  {openPendingFormalExams.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                      {openPendingFormalExams.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('tasks');
                    setIsNavDrawerOpen(false);
                  }}
                  className={`w-full text-right py-3 px-3.5 rounded-2xl flex items-center gap-3 text-xs font-bold transition-all ${
                    activeTab === 'tasks'
                      ? 'bg-maroon-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <CheckSquare className={`w-4 h-4 ${activeTab === 'tasks' ? 'text-gold-300' : 'text-slate-500'}`} />
                  <span>التاسكات</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('announcements');
                    setIsNavDrawerOpen(false);
                  }}
                  className={`w-full text-right py-3 px-3.5 rounded-2xl flex items-center gap-3 text-xs font-bold transition-all ${
                    activeTab === 'announcements'
                      ? 'bg-maroon-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Bell className={`w-4 h-4 ${activeTab === 'announcements' ? 'text-gold-300' : 'text-slate-500'}`} />
                  <span>التنبيهات</span>
                </button>

                {/* System & Support Tools */}
                <AppSupportToolsDrawerSection 
                  user={user} 
                  onCloseDrawer={() => setIsNavDrawerOpen(false)} 
                />
              </nav>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50/50 text-center text-[11px] text-slate-400">
              أسرة إعداد خدام بولس الرسول وأليشع النبي
            </div>
          </div>
        </div>
      )}

      {/* 0. Tab: Student Home Overview */}
      {activeTab === 'home' && (
        <StudentHomeOverview
          user={user}
          points={points}
          getGradeTitle={getGradeTitle}
          attendanceRecords={attendanceRecords}
          diaryRecords={diaryRecords}
          availableExams={availableExams.filter(ex => {
            if (!ex.hideBeforeOpen) return true;
            if (completedExams[ex.id]) return true;
            return getExamScheduleState(ex, nowMs, getRecordedExamStartMs(user?.id, ex.id)).isVisibleToStudent;
          })}
          openFormalExamsCount={openPendingFormalExams.length}
          completedExams={completedExams}
          isWithinTime={isWithinTime}
          bypassTime={bypassTime}
          onNavigateTab={(tab) => setActiveTab(tab)}
          onOpenRegulations={() => setShowRegulationsModal(true)}
        />
      )}

      {/* 1. Tab: Student Attendance (Modular) */}
      {activeTab === 'attendance' && (
        <StudentAttendance
          currentTimeStr={currentTimeStr}
          isWithinTime={isWithinTime}
          bypassTime={bypassTime}
          servantOpenedAccess={servantOpenedAccess}
          attendanceStatus={attendanceStatus}
          inputPinCode={inputPinCode}
          setInputPinCode={setInputPinCode}
          handlePinAttendance={handlePinAttendance}
          pinLoading={pinLoading}
          pinError={pinError}
          attendanceRecords={attendanceRecords}
          serviceStartTime={serviceStartTime}
          isOffline={isOffline}
          offlineSyncMessage={offlineSyncMessage}
        />
      )}

      {/* 2. Tab: Spiritual Diary (Modular) */}
      {activeTab === 'spiritual_diary' && (
        <StudentSpiritualDiary
          selectedDiaryDate={selectedDiaryDate}
          setSelectedDiaryDate={setSelectedDiaryDate}
          todayDateStr={todayDateStr}
          yesterdayDateStr={yesterdayDateStr}
          isEditableDate={isEditableDate}
          studentDiarySubTab={studentDiarySubTab}
          setStudentDiarySubTab={setStudentDiarySubTab}
          selectedHistoryMonth={selectedHistoryMonth}
          setSelectedHistoryMonth={setSelectedHistoryMonth}
          diaryRecords={diaryRecords}
          handleToggleDiaryItem={handleToggleDiaryItem}
          diaryPointsConfig={getDiaryPointsConfig(stageRegulations, user?.grade)}
          isGracePeriodActive={isGracePeriodActive}
          availableEntryDates={availableEntryDates}
        />
      )}

      {/* 3. Tab: Curriculum (Modular) */}
      {activeTab === 'curriculum' && (
        <StudentCurriculum
          user={user}
          getGradeTitle={getGradeTitle}
          subjectsData={subjectsData}
          selectedSubject={selectedSubject}
          setSelectedSubject={setSelectedSubject}
          activePreviewPdf={activePreviewPdf}
          setActivePreviewPdf={setActivePreviewPdf}
          activePreviewVideo={activePreviewVideo}
          setActivePreviewVideo={setActivePreviewVideo}
        />
      )}

      {/* 4. Tab: Formal Exams (Term & Midterm only) */}
      {activeTab === 'exams' && (
        <StudentExams
          user={user}
          getGradeTitle={getGradeTitle}
          availableExams={availableExams.filter(ex => (ex.type === 'term_exam' || ex.type === 'formal_exam') && ex.status === 'active')}
          completedExams={completedExams}
          activeExam={activeExam}
          setActiveExam={setActiveExam}
          examAnswers={examAnswers}
          setExamAnswers={setExamAnswers}
          examResult={examResult}
          setExamResult={setExamResult}
          handleSubmitExam={handleSubmitExam}
        />
      )}

      {/* 5. Tab: Tasks & Competitions */}
      {activeTab === 'tasks' && (
        <StudentTasks
          user={user}
          getGradeTitle={getGradeTitle}
          allQuizzes={availableExams.filter(ex => ex.type !== 'term_exam' && ex.type !== 'formal_exam' && (ex.type === 'online_quiz' || !ex.type || (ex.questions && ex.questions.length > 0)))}
          completedTasks={completedExams}
          onSubmitTask={handleSubmitTask}
        />
      )}

      {/* 6. Tab: Announcements */}
      {activeTab === 'announcements' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4 text-right">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <Bell className="w-5 h-5 text-maroon-800" />
              تنبيهات ورسائل الخدمة
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">التنبيهات المباشرة الصادرة من خدام وأمناء المرحلة.</p>
          </div>

          {announcements.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6">
              <Bell className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">لا توجد تنبيهات جديدة في الوقت الحالي.</p>
              <p className="text-[11px] text-slate-400 mt-1">تنبيهات الخدمة والتعليمات الهامة ستظهر لك هنا.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {announcements.map((item) => {
                const sanitizedDesc = (item.desc || item.text || '').replace(/،?\s*وتمت إضافة.*نقطة لرصيدك\.?/g, '').trim();
                const typeInfo = getNotificationTypeInfo(item);
                const displayTitle = (item.title || '').replace('محتوى جديد:', 'محاضرة:');

                return (
                  <div key={item.id} className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-md border shrink-0 ${typeInfo.className}`}>
                          {typeInfo.label}
                        </span>
                        <span className="font-extrabold text-slate-900 text-sm truncate">{displayTitle}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-400 font-mono">{formatNotificationTime(item)}</span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteAnnouncement(item.id, e)}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="حذف هذا التنبيه"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{sanitizedDesc}</p>
                    <div className="text-[10px] text-maroon-800 font-bold pt-1 border-t border-slate-200/60">
                      المرسل: {item.senderName || item.sender || 'أمين الخدمة'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Official Stage Regulation Modal for Student */}
      <StageRegulationsModal
        isOpen={showRegulationsModal}
        onClose={() => setShowRegulationsModal(false)}
        currentUser={user}
        studentGrade={user?.grade || 'first'}
        isStudent={true}
        isAdmin={false}
      />

      {/* User Account & Profile Modal */}
      <UserProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        user={user}
        onLogout={onLogout}
        onUpdateUser={onUpdateUser}
      />

      {/* Full-Screen Photo Lightbox Modal */}
      {previewPhotoModal && (
        <div 
          onClick={() => setPreviewPhotoModal(null)}
          className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center p-4 cursor-pointer animate-in fade-in duration-200 select-none"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-sm sm:max-w-md w-full bg-white rounded-3xl overflow-hidden shadow-2xl border-2 border-gold-400 p-3 sm:p-4 text-center space-y-3 cursor-default animate-in zoom-in-95 duration-200"
          >
            <div className="relative rounded-2xl overflow-hidden bg-slate-100 flex items-center justify-center max-h-[70vh]">
              <img 
                src={previewPhotoModal.url} 
                alt={previewPhotoModal.title || 'صورة شخصية'} 
                className="w-full h-auto max-h-[68vh] object-contain rounded-2xl"
              />
            </div>
            {previewPhotoModal.title && (
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-800">
                {previewPhotoModal.title}
              </h4>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
