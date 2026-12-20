import React, { useState, useEffect } from 'react';
import { Plus, FileText, Sparkles, Presentation, PenTool, CheckCircle, Award, UserCheck, Trash2, Users, Eye, Calendar, Lock, Unlock, Edit3, FileSpreadsheet, Clock } from 'lucide-react';
import { db } from '../../firebase';
import { collection, addDoc, doc, updateDoc, setDoc, deleteDoc, getDocs, query, where, serverTimestamp, onSnapshot } from 'firebase/firestore';
import ServantAiStudioModal from './ServantAiStudioModal';
import AiPresentationViewer from './AiPresentationViewer';
import ServantQuickQuizBuilderModal from './ServantQuickQuizBuilderModal';
import ServantQuizResponsesModal from './ServantQuizResponsesModal';
import ServantTaskPreviewModal from './ServantTaskPreviewModal';
import ServantTasksTotals from './ServantTasksTotals';
import { genesisQuizData } from '../../data/genesisQuizData';
import { genesisQuizPart2Data } from '../../data/genesisQuizPart2Data';
import { genesisQuizPart3Data } from '../../data/genesisQuizPart3Data';
import { genesisFinalExamData } from '../../data/genesisFinalExamData';
import { exodusQuizPart1Data } from '../../data/exodusQuizPart1Data';
import { formatCairoDateTime, parseScheduleMs } from '../../utils/examSchedule';
import { triggerServerPush } from '../../services/webPushService';

export default function ServantExamsBank({
  user,
  selectedGrade,
  getGradeTitle,
  currentGradeSubjects,
  questionBank,
  setQuestionBank,
  createdExams,
  setCreatedExams,
  allUsers = [],
  fetchAllUsers,
  onSelectStudent,
  initialSubSection = 'assign'
}) {
  const safeGradeTitle = (g) => (getGradeTitle ? getGradeTitle(g) : (g || 'المرحلة'));
  const [examSubSection, setExamSubSection] = useState(initialSubSection || 'assign'); // 'assign' | 'totals' | 'bank' | 'paper'
  
  useEffect(() => {
    if (initialSubSection) {
      setExamSubSection(initialSubSection);
    }
  }, [initialSubSection]);
  const [showQuickQuizModal, setShowQuickQuizModal] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [showResponsesModal, setShowResponsesModal] = useState(false);
  const [selectedExamForResponses, setSelectedExamForResponses] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewExam, setPreviewExam] = useState(null);
  const [submissionCounts, setSubmissionCounts] = useState({});

  // Real-time listener for task submissions count
  useEffect(() => {
    try {
      const q = collection(db, 'exam_submissions');
      const unsub = onSnapshot(q, (snap) => {
        const counts = {};
        snap.docs.forEach(d => {
          const data = d.data();
          const exId = data?.examId;
          if (exId) {
            counts[exId] = (counts[exId] || 0) + 1;
          }
        });
        setSubmissionCounts(counts);
      }, (err) => {
        console.warn('Error listening to exam submissions count:', err);
      });
      return () => unsub();
    } catch (err) {
      console.warn('Could not setup submissions listener:', err);
    }
  }, []);

  const [showAddQuestionModal, setShowAddQuestionModal] = useState(false);
  const [showAiStudioModal, setShowAiStudioModal] = useState(false);
  const [activePresentation, setActivePresentation] = useState(null);
  const [newQuestion, setNewQuestion] = useState({
    subject: '',
    type: 'mcq',
    difficulty: 'medium',
    questionText: '',
    options: ['', '', '', ''],
    correctAnswer: '',
    points: 5
  });

  const [showCreateExamModal, setShowCreateExamModal] = useState(false);
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamSubject, setNewExamSubject] = useState('');
  const [newExamDuration, setNewExamDuration] = useState('20');
  const [taskTab, setTaskTab] = useState('active'); // 'active' (المسابقات النشطة) | 'upcoming' (القادمة) | 'archive' (الأرشيف / السابقة)

  // Paper / Offline Exam State
  const [paperSubject, setPaperSubject] = useState('');
  const [paperExamTitle, setPaperExamTitle] = useState('');
  const [paperMaxScore, setPaperMaxScore] = useState(30);
  const [paperScores, setPaperScores] = useState({});
  const [paperSavingStudentId, setPaperSavingStudentId] = useState(null);
  const [paperSavedSuccessId, setPaperSavedSuccessId] = useState(null);
  const [recordedPaperExams, setRecordedPaperExams] = useState([]);

  // Fetch recorded paper exams
  useEffect(() => {
    const fetchPaperExams = async () => {
      try {
        const q = query(collection(db, 'exam_submissions'), where('type', '==', 'paper'));
        const snap = await getDocs(q);
        const list = [];
        snap.forEach(d => list.push({ id: d.id, ...d.data() }));
        setRecordedPaperExams(list);
      } catch (err) {
        console.warn('Error fetching paper submissions:', err);
      }
    };
    fetchPaperExams();
  }, []);

  const currentGradeQuestions = (questionBank || []).filter(q => q.grade === selectedGrade);
  
  // Merge loaded exams from Firestore with predefined system drafts if not already saved in db
  const allMergedExams = React.useMemo(() => {
    // 1. استبعاد أي كائنات وهمية قديمة (مثل ex-1)
    const rawList = (createdExams || []).filter(ex => ex && ex.id !== 'ex-1');

    // 2. فحص هل مسابقة 15-21 أو 22-28 موجودة بالفعل في Firestore
    const isGen1Match = (ex) => {
      if (ex.id === genesisQuizData.id) return true;
      const t = (ex.title || '').trim();
      return (t.includes('15') && t.includes('21')) || t.includes(genesisQuizData.title);
    };

    const isGen2Match = (ex) => {
      if (ex.id === genesisQuizPart2Data.id) return true;
      const t = (ex.title || '').trim();
      return (t.includes('22') && t.includes('28')) || t.includes(genesisQuizPart2Data.title);
    };

    const isGen3Match = (ex) => {
      if (ex.id === genesisQuizPart3Data.id) return true;
      const t = (ex.title || '').trim();
      return (t.includes('28') && t.includes('35')) || t.includes(genesisQuizPart3Data.title);
    };

    const hasGenesis1 = rawList.some(isGen1Match);
    const hasGenesis2 = rawList.some(isGen2Match);
    const hasGenesis3 = rawList.some(isGen3Match);
    const hasGenesisFinalExam = rawList.some(
      ex => ex.id === genesisFinalExamData.id || (ex.title || '').trim() === genesisFinalExamData.title
    );
    const hasExodus1 = rawList.some(
      ex => ex.id === exodusQuizPart1Data.id || (ex.title || '').trim() === exodusQuizPart1Data.title
    );

    const merged = [...rawList];

    // إضافة مسابقة سفر الخروج (الأصحاحات 20 إلى 26) كمسودة مغلقة لا تظهر للطلبة حتى التفعيل
    if (!hasExodus1 && selectedGrade !== 'elisha') {
      merged.push({
        ...exodusQuizPart1Data,
        createdBy: exodusQuizPart1Data.createdBy || 'الخادم المسؤول',
        createdAt: exodusQuizPart1Data.createdAt || { seconds: Math.floor(Date.now() / 1000) }
      });
    }

    // إضافة امتحان سفر التكوين الرسمي كمسودة مغلقة حتى التفعيل
    if (!hasGenesisFinalExam && selectedGrade !== 'elisha') {
      merged.push({
        ...genesisFinalExamData,
        createdBy: genesisFinalExamData.createdBy || 'الخادم المسؤول',
        createdAt: genesisFinalExamData.createdAt || { seconds: Math.floor(Date.now() / 1000) }
      });
    }

    // إضافة مسابقة الأصحاحات 28 إلى 35 كمسابقة أساسية إن لم تكن مسجلة مسبقاً
    if (!hasGenesis3 && selectedGrade !== 'elisha') {
      merged.push({
        ...genesisQuizPart3Data,
        createdBy: genesisQuizPart3Data.createdBy || 'الخادم المسؤول',
        createdAt: genesisQuizPart3Data.createdAt || { seconds: Math.floor(Date.now() / 1000) }
      });
    }

    // إضافة مسابقة الأصحاحات 22 إلى 28 كمسابقة أساسية إن لم تكن مسجلة مسبقاً
    if (!hasGenesis2 && selectedGrade !== 'elisha') {
      merged.push({
        ...genesisQuizPart2Data,
        createdBy: genesisQuizPart2Data.createdBy || 'الخادم المسؤول',
        createdAt: genesisQuizPart2Data.createdAt || { seconds: Math.floor(Date.now() / 1000) }
      });
    }

    // إضافة مسابقة الأصحاحات 15 إلى 21 بحالتها المغلقة إن لم تكن مسجلة مسبقاً
    if (!hasGenesis1 && selectedGrade !== 'elisha') {
      merged.push({
        ...genesisQuizData,
        status: 'closed',
        createdBy: genesisQuizData.createdBy || 'الخادم المسؤول',
        createdAt: genesisQuizData.createdAt || { seconds: Math.floor((Date.now() - 86400000 * 3) / 1000) }
      });
    }

    // 3. منع التكرار تماماً (Deduplication)
    const seenKeys = new Set();
    const uniqueList = [];
    for (const ex of merged) {
      const normTitle = (ex.title || '').trim().replace(/\s+/g, ' ');
      const idKey = ex.id ? `id_${ex.id}` : null;
      const titleKey = `title_${normTitle}`;

      if (idKey && seenKeys.has(idKey)) continue;
      if (normTitle && seenKeys.has(titleKey)) continue;

      if (idKey) seenKeys.add(idKey);
      if (normTitle) seenKeys.add(titleKey);
      uniqueList.push(ex);
    }

    // 4. ترتيب التاسكات تنازلياً حسب توقيت الرفع (الأحدث أولاً)
    const getExamTime = (ex) => {
      if (ex.createdAt?.seconds) return ex.createdAt.seconds * 1000;
      if (ex.createdAt instanceof Date) return ex.createdAt.getTime();
      if (typeof ex.createdAt === 'string') {
        const parsed = Date.parse(ex.createdAt);
        if (!isNaN(parsed)) return parsed;
      }
      if (ex.publishedAt?.seconds) return ex.publishedAt.seconds * 1000;
      if (ex.id === 'quiz_genesis_28_35') return 1731500000000;
      if (ex.id === 'quiz_genesis_22_28') return 1730270000000;
      if (ex.id === 'quiz_genesis_15_21') return 1729000000000;
      return 0;
    };

    uniqueList.sort((a, b) => getExamTime(b) - getExamTime(a));

    return uniqueList;
  }, [createdExams, selectedGrade]);

  const currentGradeExams = allMergedExams.filter(ex => 
    ex.grade === selectedGrade || 
    ex.grade === 'all' || 
    !ex.grade || 
    ex.grade === 'common_hall' ||
    (selectedGrade === 'cycle_1' && ex.grade !== 'elisha') ||
    (selectedGrade === 'first' && (ex.grade === 'cycle_1' || ex.grade === 'common_hall')) ||
    (selectedGrade === 'second' && (ex.grade === 'cycle_1' || ex.grade === 'common_hall' || ex.grade === 'first'))
  );

  const nowMs = Date.now();
  const getExamBucket = (ex) => {
    if (ex.status === 'upcoming') return 'upcoming';
    const openAtMs = parseScheduleMs(ex.openAt);
    const closeAtMs = parseScheduleMs(ex.closeAt) || parseScheduleMs(ex.deadline);
    const graceMs = (Number(ex.graceMinutes) || 0) * 60 * 1000;
    const hardCloseMs = closeAtMs ? closeAtMs + graceMs : null;

    if (hardCloseMs && nowMs > hardCloseMs) return 'archive';
    if (openAtMs && nowMs < openAtMs) return 'upcoming';
    if (ex.status === 'draft') return 'upcoming';
    if (ex.status === 'active') return 'active';
    return 'archive';
  };

  const activeExamsList = currentGradeExams.filter(ex => getExamBucket(ex) === 'active');
  const upcomingExamsList = currentGradeExams.filter(ex => getExamBucket(ex) === 'upcoming');
  const archiveExamsList = currentGradeExams.filter(ex => getExamBucket(ex) === 'archive');
  const displayedExams =
    taskTab === 'active'
      ? activeExamsList
      : taskTab === 'upcoming'
      ? upcomingExamsList
      : archiveExamsList;

  const handleAddQuestionSubmit = async (e) => {
    e.preventDefault();
    if (!newQuestion.questionText.trim()) return;

    const qItem = {
      subject: newQuestion.subject || (currentGradeSubjects[0]?.name || 'عام'),
      grade: selectedGrade,
      type: newQuestion.type,
      difficulty: newQuestion.difficulty,
      questionText: newQuestion.questionText,
      options: newQuestion.type === 'mcq' ? newQuestion.options.filter(Boolean) : (newQuestion.type === 'true_false' ? ['صح', 'خطأ'] : null),
      correctAnswer: newQuestion.type === 'true_false' ? (newQuestion.correctAnswer || 'صح') : (newQuestion.correctAnswer || newQuestion.options[0]),
      points: Number(newQuestion.points) || 5
    };

    try {
      const docRef = await addDoc(collection(db, 'service_questions'), {
        ...qItem,
        createdAt: serverTimestamp()
      });
      setQuestionBank(prev => [{ id: docRef.id, ...qItem }, ...prev]);
    } catch (err) {
      console.error('Error saving question:', err);
      setQuestionBank(prev => [{ id: `qb-${Date.now()}`, ...qItem }, ...prev]);
    }

    setNewQuestion({
      subject: '',
      type: 'mcq',
      difficulty: 'medium',
      questionText: '',
      options: ['', '', '', ''],
      correctAnswer: '',
      points: 5
    });
    setShowAddQuestionModal(false);
  };

  const handleCreateExamSubmit = async (e) => {
    e.preventDefault();
    if (!newExamTitle.trim()) return;

    const examItem = {
      title: newExamTitle.trim(),
      subject: newExamSubject || (currentGradeSubjects[0]?.name || 'عام'),
      grade: selectedGrade,
      durationMinutes: Number(newExamDuration) || 20,
      totalScore: 30,
      questionsCount: currentGradeQuestions.length || 3,
      status: 'active'
    };

    try {
      const docRef = await addDoc(collection(db, 'service_exams'), {
        ...examItem,
        createdAt: serverTimestamp()
      });
      setCreatedExams(prev => [{ id: docRef.id, ...examItem }, ...prev]);
    } catch (err) {
      console.error('Error saving exam:', err);
      setCreatedExams(prev => [{ id: `ex-${Date.now()}`, ...examItem }, ...prev]);
    }

    setNewExamTitle('');
    setShowCreateExamModal(false);
  };

  const handleBatchAddAiQuestions = async (newQuestions) => {
    setQuestionBank(prev => [...newQuestions, ...(prev || [])]);
    try {
      for (const q of newQuestions) {
        await addDoc(collection(db, 'service_questions'), {
          ...q,
          createdAt: serverTimestamp()
        });
      }
    } catch (err) {
      console.error('Error saving batch AI questions:', err);
    }
  };

  const handleDeleteExam = async (examId) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه المسابقة/الامتحان؟ سيتم حذفه من حسابات المخدومين.')) return;
    try {
      await deleteDoc(doc(db, 'service_exams', examId));
      setCreatedExams(prev => prev.filter(e => e.id !== examId));
    } catch (err) {
      console.error('Error deleting exam:', err);
      alert('حدث خطأ أثناء حذف المسابقة.');
    }
  };

  const isStaticBuiltInExam = (examId) =>
    examId === genesisQuizData.id ||
    examId === genesisQuizPart2Data.id ||
    examId === genesisQuizPart3Data.id ||
    examId === genesisFinalExamData.id ||
    examId === exodusQuizPart1Data.id;

  const persistExamStatus = async (exam, newStatus) => {
    if (isStaticBuiltInExam(exam.id)) {
      await setDoc(doc(db, 'service_exams', exam.id), {
        ...exam,
        status: newStatus,
        createdBy: exam.createdBy || user?.fullName || 'الخادم المسؤول',
        createdAt: exam.createdAt || serverTimestamp()
      }, { merge: true });

      setCreatedExams(prev => {
        const list = prev || [];
        const exists = list.some(e => e.id === exam.id);
        if (exists) {
          return list.map(e => e.id === exam.id ? { ...e, status: newStatus } : e);
        }
        return [{ ...exam, status: newStatus }, ...list];
      });
    } else {
      await updateDoc(doc(db, 'service_exams', exam.id), { status: newStatus });
      setCreatedExams(prev => prev.map(e => e.id === exam.id ? { ...e, status: newStatus } : e));
    }
  };

  const handleMoveExamToUpcoming = async (exam) => {
    if (!window.confirm('هل تريد نقل هذه المسابقة إلى تبويب «القادمة» وإخفاءها عن المخدومين حالياً؟')) return;
    try {
      await persistExamStatus(exam, 'upcoming');
      setTaskTab('upcoming');
    } catch (err) {
      console.error('Error moving exam to upcoming:', err);
      alert('حدث خطأ أثناء نقل المسابقة إلى القادمة.');
    }
  };

  const handleMoveExamToArchive = async (exam) => {
    if (!window.confirm('هل تريد نقل هذه المسابقة إلى «الأرشيف والمسابقات السابقة»؟')) return;
    try {
      await persistExamStatus(exam, 'closed');
      setTaskTab('archive');
    } catch (err) {
      console.error('Error moving exam to archive:', err);
      alert('حدث خطأ أثناء نقل المسابقة إلى الأرشيف.');
    }
  };

  const handleToggleExamStatus = async (exam) => {
    const isCurrentlyActive = (exam.status === 'active');
    const newStatus = isCurrentlyActive ? 'closed' : 'active';
    const actionLabel = isCurrentlyActive ? 'إيقاف وإغلاق المسابقة عن الطلبة' : 'فتح وإتاحة المسابقة للطلبة الآن';

    if (!window.confirm(`هل تريد بالتأكيد ${actionLabel}؟`)) return;

    try {
      await persistExamStatus(exam, newStatus);

      // If opened/activated, send notifications and Web Push unless suppressed
      if (newStatus === 'active' && !exam.suppressPublishNotification) {
        const isFormalExam = exam.type === 'formal_exam';
        const notifTitle = isFormalExam ? `📑 تم نشر امتحان رسمي: ${exam.title}` : `📝 تم فتح تاسك جديدة: ${exam.title}`;
        const notifBody = isFormalExam
          ? `تم تفعيل امتحان رسمي جديد لمرحلتكم: (${exam.title}). بالتوفيق لجميع المخدومين.`
          : `تم نشر مسابقة جديدة لمرحلتكم: (${exam.title}). آخر موعد لتسليم التاسك الخميس الساعة 12 بالليل.`;

        addDoc(collection(db, 'notifications'), {
          targetUserId: exam.grade || 'ALL',
          title: notifTitle,
          desc: notifBody,
          time: 'الآن',
          type: isFormalExam ? 'new_exam' : 'new_task',
          examId: exam.id,
          createdAt: serverTimestamp()
        }).catch(() => {});

        // In-app notification for all servants
        addDoc(collection(db, 'notifications'), {
          targetUserId: 'SERVANTS',
          title: isFormalExam ? `📑 تم تفعيل امتحان رسمي: ${exam.title}` : `📢 تم فتح مسابقة: ${exam.title}`,
          desc: `قام الخادم (${user?.fullName || 'المسؤول'}) بفتح (${exam.title}) للطلبة.`,
          time: 'الآن',
          type: isFormalExam ? 'new_exam' : 'new_task',
          examId: exam.id,
          createdAt: serverTimestamp()
        }).catch(() => {});

        triggerServerPush({
          targetRole: 'students',
          targetGrade: exam.grade || 'ALL',
          title: notifTitle,
          body: notifBody,
          url: '/'
        }).catch(() => {});

        triggerServerPush({
          targetRole: 'servants',
          title: `📢 تم فتح مسابقة: ${exam.title}`,
          body: `قام الخادم (${user?.fullName || 'المسؤول'}) بفتح المسابقة للطلبة. آخر موعد الخميس 12 بالليل.`,
          url: '/'
        }).catch(() => {});
      }
    } catch (err) {
      console.error('Error toggling exam status:', err);
      alert('حدث خطأ أثناء تعديل حالة المسابقة.');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-6">
      <div className="flex items-center border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 w-full">
          <button
            onClick={() => setExamSubSection('assign')}
            className={`text-xs px-3.5 py-2 rounded-xl font-bold transition-all shrink-0 ${
              examSubSection === 'assign' ? 'bg-maroon-800 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900'
            }`}
          >
            التاسكات والمسابقات المنشورة ({currentGradeExams.length})
          </button>
          <button
            onClick={() => setExamSubSection('totals')}
            className={`text-xs px-3.5 py-2 rounded-xl font-bold transition-all shrink-0 flex items-center gap-1.5 ${
              examSubSection === 'totals' ? 'bg-maroon-800 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-gold-400" />
            <span>كشف إجماليات ونسب حل التاسكات 📊</span>
          </button>
          <button
            onClick={() => setExamSubSection('bank')}
            className={`text-xs px-3.5 py-2 rounded-xl font-bold transition-all shrink-0 ${
              examSubSection === 'bank' ? 'bg-maroon-800 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900'
            }`}
          >
            بنك الأسئلة ({currentGradeQuestions.length})
          </button>
          <button
            onClick={() => setExamSubSection('paper')}
            className={`text-xs px-3.5 py-2 rounded-xl font-bold transition-all shrink-0 flex items-center gap-1.5 ${
              examSubSection === 'paper' ? 'bg-maroon-800 text-white shadow-sm' : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            <PenTool className="w-3.5 h-3.5 text-amber-600" />
            <span>رصد درجات امتحان ورقي 📝</span>
          </button>
        </div>
      </div>

      {examSubSection === 'bank' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-extrabold text-slate-900 text-base">بنك الأسئلة: {safeGradeTitle(selectedGrade)}</h4>
              <p className="text-xs text-slate-500 mt-0.5">يضيف خدام المواد الأسئلة مصنفة حسب الصعوبة والنوع لتوليد التاسكات والمسابقات منها.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAiStudioModal(true)}
                className="bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white font-extrabold text-xs py-2 px-3.5 rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5"
                title="توليد أسئلة امتحانات تلقائياً من المستندات والصور بالذكاء الاصطناعي وإضافتها لبنك الأسئلة"
              >
                <Sparkles className="w-4 h-4 text-gold-300" />
                <span>توليد أسئلة بالذكاء الاصطناعي (AI) 🪄</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAddQuestionModal(true)}
                className="bg-maroon-800 hover:bg-maroon-700 text-white font-bold text-xs py-2 px-4 rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة سؤال يدوياً</span>
              </button>
            </div>
          </div>

          {showAddQuestionModal && (
            <form onSubmit={handleAddQuestionSubmit} className="bg-slate-50 border border-slate-200 p-5 rounded-2xl space-y-3">
              <h5 className="font-extrabold text-xs text-maroon-900">إضافة سؤال جديد لبنك الأسئلة ({safeGradeTitle(selectedGrade)})</h5>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">المادة</label>
                  <select
                    value={newQuestion.subject}
                    onChange={(e) => setNewQuestion({ ...newQuestion, subject: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  >
                    {currentGradeSubjects.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">نوع السؤال</label>
                  <select
                    value={newQuestion.type}
                    onChange={(e) => setNewQuestion({ ...newQuestion, type: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="mcq">اختيار من متعدد (MCQ)</option>
                    <option value="true_false">صح أو خطأ</option>
                    <option value="essay">سؤال مقالي (يصححه الخادم)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">درجة الصعوبة</label>
                  <select
                    value={newQuestion.difficulty}
                    onChange={(e) => setNewQuestion({ ...newQuestion, difficulty: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="easy">سهل جداً 🟢</option>
                    <option value="medium">متوسط 🟡</option>
                    <option value="hard">صعب 🔴</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">نص السؤال</label>
                <textarea
                  rows={2}
                  required
                  placeholder="اكتب صيغة السؤال هنا..."
                  value={newQuestion.questionText}
                  onChange={(e) => setNewQuestion({ ...newQuestion, questionText: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setShowAddQuestionModal(false)} className="bg-white border border-slate-200 text-slate-600 text-xs px-3 py-1.5 rounded-xl font-bold">
                  إلغاء
                </button>
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-1.5 rounded-xl">
                  إضافة السؤال للبنك
                </button>
              </div>
            </form>
          )}

          {currentGradeQuestions.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6">
              <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">بنك الأسئلة فارغ لهذه المرحلة حالياً.</p>
              <p className="text-[11px] text-slate-400 mt-1">لا توجد أسئلة مسجلة حالياً، يمكنك البدء بإضافة السؤال الأول.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {currentGradeQuestions.map((q, idx) => (
                <div key={q.id} className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900">س {idx + 1}</span>
                      <span className="bg-maroon-50 text-maroon-900 border border-maroon-200 px-2 py-0.5 rounded font-bold text-[10px]">{q.subject}</span>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      q.difficulty === 'easy' ? 'bg-emerald-100 text-emerald-800' : q.difficulty === 'medium' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {q.difficulty === 'easy' ? 'سهل جداً 🟢' : q.difficulty === 'medium' ? 'متوسط 🟡' : 'صعب 🔴'}
                    </span>
                  </div>
                  <p className="font-bold text-slate-800">{q.questionText}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {examSubSection === 'assign' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-extrabold text-slate-900 text-base">تكليف ونشر تاسك (Assign Task)</h4>
              <p className="text-xs text-slate-500 mt-0.5">تجهيز ومتابعة ونشر التاسكات لمخدومي {safeGradeTitle(selectedGrade)}.</p>
            </div>
            <button
              onClick={() => {
                setEditingQuiz(null);
                setShowQuickQuizModal(true);
              }}
              className="bg-maroon-800 hover:bg-maroon-700 text-white font-bold text-xs py-2 px-4 rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>تجهيز تاسك جديد ➕</span>
            </button>
          </div>

          {/* Active / Upcoming / Archive Sub-Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setTaskTab('active')}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
                taskTab === 'active'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${taskTab === 'active' ? 'bg-white animate-pulse' : 'bg-emerald-600'}`}></span>
              <span>المسابقات النشطة</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                taskTab === 'active' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                {activeExamsList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTaskTab('upcoming')}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
                taskTab === 'upcoming'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>القادمة</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                taskTab === 'upcoming' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                {upcomingExamsList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTaskTab('archive')}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
                taskTab === 'archive'
                  ? 'bg-maroon-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>الأرشيف والمسابقات السابقة</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                taskTab === 'archive' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                {archiveExamsList.length}
              </span>
            </button>
          </div>

          {displayedExams.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6">
              <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">
                {taskTab === 'active'
                  ? 'لا توجد مسابقات نشطة حالياً لهذه المرحلة.'
                  : taskTab === 'upcoming'
                  ? 'لا توجد مسابقات قادمة مجدولة حالياً.'
                  : 'أرشيف المسابقات فارغ حالياً.'}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {taskTab === 'active'
                  ? 'يمكنك تفعيل مسابقة من الأرشيف أو تجهيز تاسك جديد للمرحلة.'
                  : taskTab === 'upcoming'
                  ? 'أي مسابقة يتم تحديد تاريخ فتح مستقبلي لها ستظهر هنا حتى يحين موعدها.'
                  : 'أي مسابقة يتم إيقافها أو انتهاء مدتها ستظهر في هذا الأرشيف تلقائياً.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayedExams.map((ex) => (
                <div 
                  key={ex.id} 
                  className="bg-slate-50 border border-slate-200 p-4 sm:p-5 rounded-2xl flex flex-col gap-3 text-xs hover:border-slate-300 transition-all overflow-hidden"
                >
                  {/* Top Block: Badges, Full Responsive Title & Metadata */}
                  <div className="space-y-2 min-w-0 w-full">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="bg-maroon-100 text-maroon-900 font-bold px-2 py-0.5 rounded text-[10px]">
                        {ex.subject || 'عام'}
                      </span>
                      {(ex.type === 'formal_exam' || ex.type === 'term_exam') && (
                        <span className="bg-indigo-100 text-indigo-900 border border-indigo-200 font-black px-2 py-0.5 rounded text-[10px]">
                          امتحان رسمي
                        </span>
                      )}
                      {ex.openAt && (
                        <span className="bg-emerald-50 text-emerald-900 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1">
                          <Clock className="w-3 h-3 text-emerald-700" />
                          <span>يفتح: {formatCairoDateTime(ex.openAt)}</span>
                        </span>
                      )}
                      {ex.closeAt && (
                        <span className="bg-rose-50 text-rose-900 border border-rose-200 px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1">
                          <Clock className="w-3 h-3 text-rose-700" />
                          <span>يغلق: {formatCairoDateTime(ex.closeAt)}</span>
                        </span>
                      )}
                      {ex.deadline && (
                        <span className="bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-amber-700" />
                          <span>ينتهي: {new Date(ex.deadline).toLocaleDateString('ar-EG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500 font-bold">
                        {ex.questions?.length ? `${ex.questions.length} أسئلة` : `${ex.questionsCount || 0} أسئلة`}
                        {!ex.hideDuration ? (ex.durationMinutes ? ` • ${ex.durationMinutes} دقيقة` : ' • وقت مفتوح') : ''}
                        {` • الدرجة: ${ex.totalScore || 20}`}
                      </span>
                    </div>

                    {/* Full Title (Mobile-safe, wraps words cleanly without overflowing) */}
                    <h4 className="font-black text-slate-900 text-sm sm:text-base leading-snug break-words hyphens-auto w-full">
                      {ex.title}
                    </h4>

                    {/* Metadata: Uploader & Upload Time */}
                    <div className="flex items-center gap-2 text-[10px] sm:text-[11px] text-slate-500 flex-wrap pt-0.5">
                      {ex.createdBy && (
                        <span className="bg-slate-200/70 text-slate-700 px-2 py-0.5 rounded-md font-bold text-[10px] flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-maroon-800" />
                          <span>الخادم: {ex.createdBy}</span>
                        </span>
                      )}
                      {ex.createdAt && (
                        <span className="text-slate-400 text-[10px] font-medium flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>تاريخ الرفع: {new Date(ex.createdAt?.seconds ? ex.createdAt.seconds * 1000 : ex.createdAt).toLocaleDateString('ar-EG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions Bar: Positioned cleanly below, wrapped for Mobile */}
                  <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-slate-200/80 w-full">
                    {/* Active / Closed Toggle Button */}
                    <button
                      type="button"
                      onClick={() => handleToggleExamStatus(ex)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95 border ${
                        ex.status === 'active'
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                      title={ex.status === 'active' ? 'إيقاف إتاحة المسابقة' : 'إتاحة المسابقة للطلبة'}
                    >
                      {ex.status === 'active' ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                          <span>مفتوحة للطلبة</span>
                        </>
                      ) : ex.status === 'upcoming' ? (
                        <>
                          <Clock className="w-3.5 h-3.5 text-amber-700" />
                          <span>في القادمة</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-amber-700" />
                          <span>مسودة موقوفة</span>
                        </>
                      )}
                    </button>

                    {/* Move to Upcoming / Archive Button */}
                    {getExamBucket(ex) !== 'upcoming' ? (
                      <button
                        type="button"
                        onClick={() => handleMoveExamToUpcoming(ex)}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
                        title="نقل هذه المسابقة إلى تبويب القادمة وإخفاؤها عن المخدومين"
                      >
                        <Clock className="w-3.5 h-3.5 text-amber-700" />
                        <span>نقل للقادمة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleMoveExamToArchive(ex)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
                        title="نقل هذه المسابقة إلى الأرشيف والمسابقات السابقة"
                      >
                        <Lock className="w-3.5 h-3.5 text-slate-600" />
                        <span>نقل للأرشيف</span>
                      </button>
                    )}

                    {/* Preview Task Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewExam(ex);
                        setShowPreviewModal(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
                      title="فتح واستعراض أسئلة التاسك كما يراها الطالب"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-700" />
                      <span>معاينة التاسك 👁️</span>
                    </button>

                    {/* Responses Button with Real-time Count */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExamForResponses(ex);
                        setShowResponsesModal(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
                      title="عرض إجابات وردود الطلاب"
                    >
                      <Users className="w-3.5 h-3.5 text-indigo-700" />
                      <span>الردود (Responses)</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-indigo-200/90 text-indigo-950 text-[10px] font-black">
                        {submissionCounts[ex.id] || 0}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuiz(ex);
                        setShowQuickQuizModal(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
                      title="تعديل أسئلة أو بيانات المسابقة"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                      <span>تعديل ✏️</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteExam(ex.id)}
                      className="p-1.5 rounded-xl text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                      title="حذف المسابقة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Tasks Totals & Matrix Sub-Section */}
      {examSubSection === 'totals' && (
        <ServantTasksTotals
          allUsers={allUsers}
          createdExams={createdExams}
          getGradeTitle={getGradeTitle}
          onSelectStudent={onSelectStudent}
          user={user}
          fetchAllUsers={fetchAllUsers}
          currentGradeSubjects={currentGradeSubjects}
          onOpenResponses={(task) => {
            setSelectedExamForResponses(task);
            setShowResponsesModal(true);
          }}
        />
      )}

      {/* Paper / Offline Exam Grading Tab */}
      {examSubSection === 'paper' && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-amber-50 to-orange-50/60 border border-amber-200 rounded-3xl p-5 space-y-4">
            <div>
              <h4 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <PenTool className="w-5 h-5 text-amber-700" />
                <span>رصد درجات امتحان ورقي / تحريري ({safeGradeTitle(selectedGrade)})</span>
              </h4>
              <p className="text-xs text-slate-600 mt-1">
                حدد بيانات الامتحان، ثم ادخل درجات الطلاب يدوياً. تُضاف الدرجات مباشرة إلى البند (11: المواد والامتحانات) في لائحة الطالب.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">المادة الدراسية</label>
                <select
                  value={paperSubject}
                  onChange={(e) => setPaperSubject(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-600"
                >
                  <option value="">-- اختر المادة --</option>
                  {(currentGradeSubjects || []).map(s => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">عنوان الامتحان</label>
                <input
                  type="text"
                  placeholder="مثال: امتحان أعمال شهر نوفمبر تحريري"
                  value={paperExamTitle}
                  onChange={(e) => setPaperExamTitle(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">الدرجة العظمى للامتحان</label>
                <input
                  type="number"
                  min="5"
                  max="100"
                  value={paperMaxScore}
                  onChange={(e) => setPaperMaxScore(Number(e.target.value) || 30)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-800 focus:outline-none focus:border-amber-600"
                />
              </div>
            </div>
          </div>

          {/* Students list for scoring */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h5 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-700" />
                <span>قائمة مخدومي {safeGradeTitle(selectedGrade)} لرصد الدرجة:</span>
              </h5>
              <span className="text-xs text-slate-500">
                {(allUsers || []).filter(u => u && u.role === 'student' && (u.grade || 'first') === selectedGrade).length} مخدوم
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {allUsers
                .filter(u => u.role === 'student' && (u.grade || 'first') === selectedGrade)
                .map(st => {
                  const studentScore = paperScores[st.id] !== undefined ? paperScores[st.id] : '';
                  const isSaving = paperSavingStudentId === st.id;
                  const isSaved = paperSavedSuccessId === st.id;

                  // Check if already has a record for this title
                  const existingRec = recordedPaperExams.find(r => r.userId === st.id && r.examTitle === paperExamTitle && paperExamTitle.trim());

                  const handleSaveStudentScore = async () => {
                    if (studentScore === '' || studentScore === null) {
                      alert('برجاء كتابة درجة الطالب أولاً');
                      return;
                    }
                    const numScore = Number(studentScore);
                    if (isNaN(numScore) || numScore < 0 || numScore > paperMaxScore) {
                      alert(`الدرجة يجب أن تكون بين 0 و ${paperMaxScore}`);
                      return;
                    }

                    setPaperSavingStudentId(st.id);
                    try {
                      const payload = {
                        userId: st.id,
                        userName: st.fullName || 'مخدوم',
                        grade: selectedGrade,
                        subject: paperSubject || (currentGradeSubjects[0]?.name || 'عام'),
                        examTitle: paperExamTitle.trim() || 'امتحان ورقي',
                        score: numScore,
                        totalScore: Number(paperMaxScore) || 30,
                        type: 'paper',
                        date: new Date().toISOString().split('T')[0],
                        createdAt: serverTimestamp()
                      };

                      const docRef = await addDoc(collection(db, 'exam_submissions'), payload);
                      setRecordedPaperExams(prev => [{ id: docRef.id, ...payload }, ...prev]);

                      // Update points in users doc
                      const userRef = doc(db, 'users', st.id);
                      await updateDoc(userRef, {
                        points: (st.points || 0) + numScore
                      });

                      if (fetchAllUsers) fetchAllUsers();

                      setPaperSavedSuccessId(st.id);
                      setTimeout(() => setPaperSavedSuccessId(null), 3000);
                    } catch (err) {
                      console.error('Error saving paper exam score:', err);
                      alert('حدث خطأ أثناء حفظ درجة الطالب.');
                    } finally {
                      setPaperSavingStudentId(null);
                    }
                  };

                  return (
                    <div key={st.id} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs flex items-center justify-between gap-3">
                      <div>
                        <h6 className="font-extrabold text-xs text-slate-900">{st.fullName}</h6>
                        <span className="text-[11px] text-slate-500 font-mono" dir="ltr">{st.phone || 'بدون هاتف'}</span>
                        {existingRec && (
                          <span className="block text-[10px] text-emerald-700 font-bold mt-0.5">
                            الدرجة المرصودة سابقاً: {existingRec.score}/{existingRec.totalScore}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded-xl">
                          <input
                            type="number"
                            min="0"
                            max={paperMaxScore}
                            placeholder="0"
                            value={studentScore}
                            onChange={(e) => setPaperScores({ ...paperScores, [st.id]: e.target.value })}
                            className="w-14 text-center font-mono font-bold text-xs bg-white border border-slate-300 rounded-lg py-1 text-slate-900 focus:outline-none focus:border-amber-600"
                          />
                          <span className="text-[11px] text-slate-500 font-bold font-mono">/{paperMaxScore}</span>
                        </div>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={handleSaveStudentScore}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                            isSaved 
                              ? 'bg-emerald-600 text-white' 
                              : 'bg-maroon-800 hover:bg-maroon-700 text-white'
                          } disabled:opacity-50`}
                        >
                          {isSaving ? (
                            <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                          ) : isSaved ? (
                            <>
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>تم ✓</span>
                            </>
                          ) : (
                            <span>رصد ✍️</span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* AI Studio Modal for Servants */}
      <ServantAiStudioModal
        isOpen={showAiStudioModal}
        onClose={() => setShowAiStudioModal(false)}
        initialGrade={selectedGrade}
        onAddQuestionsToBank={handleBatchAddAiQuestions}
        onOpenPresentation={(pres) => {
          setActivePresentation(pres);
          setShowAiStudioModal(false);
        }}
      />

      {/* Interactive Presentation Slides Viewer */}
      {activePresentation && (
        <AiPresentationViewer
          presentation={activePresentation}
          onClose={() => setActivePresentation(null)}
        />
      )}

      {/* Quick Quiz Builder Modal (Google Forms) */}
      <ServantQuickQuizBuilderModal
        isOpen={showQuickQuizModal}
        onClose={() => {
          setShowQuickQuizModal(false);
          setEditingQuiz(null);
        }}
        selectedGrade={selectedGrade}
        getGradeTitle={getGradeTitle}
        currentGradeSubjects={currentGradeSubjects}
        user={user}
        editingQuiz={editingQuiz}
        onQuizPublished={(savedQuiz) => {
          setCreatedExams(prev => {
            const exists = prev.some(e => e.id === savedQuiz.id);
            if (exists) {
              return prev.map(e => e.id === savedQuiz.id ? { ...e, ...savedQuiz } : e);
            }
            return [savedQuiz, ...prev];
          });
          setEditingQuiz(null);
        }}
      />

      {/* Quiz Responses Modal */}
      <ServantQuizResponsesModal
        isOpen={showResponsesModal}
        onClose={() => {
          setShowResponsesModal(false);
          setSelectedExamForResponses(null);
        }}
        exam={selectedExamForResponses}
        getGradeTitle={getGradeTitle}
        currentUser={user}
      />

      {/* Quiz Task Preview Modal */}
      <ServantTaskPreviewModal
        isOpen={showPreviewModal}
        onClose={() => {
          setShowPreviewModal(false);
          setPreviewExam(null);
        }}
        exam={previewExam}
        onEditQuiz={(quizToEdit) => {
          setEditingQuiz(quizToEdit);
          setShowQuickQuizModal(true);
        }}
      />
    </div>
  );
}
