import React, { useMemo } from 'react';
import { 
  Sparkles, Award, CheckCircle2, QrCode, Sun, BookOpen, 
  FileText, ArrowLeft, Calendar, Flame, TrendingUp, AlertCircle, CheckSquare 
} from 'lucide-react';

export default function StudentHomeOverview({
  user,
  points = 0,
  getGradeTitle,
  attendanceRecords = [],
  diaryRecords = {},
  availableExams = [],
  openFormalExamsCount = 0,
  completedExams = {},
  isWithinTime = false,
  bypassTime = false,
  onNavigateTab,
  onOpenRegulations
}) {
  const todayDateStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const currentMonthStr = useMemo(() => todayDateStr.substring(0, 7), [todayDateStr]);

  // 1. Attendance stats for this month
  const currentMonthAttendanceCount = useMemo(() => {
    if (!Array.isArray(attendanceRecords)) return 0;
    return attendanceRecords.filter(r => r && typeof r.date === 'string' && r.date.startsWith(currentMonthStr)).length;
  }, [attendanceRecords, currentMonthStr]);

  // 2. Spiritual diary stats
  const isTodayDiaryLogged = useMemo(() => {
    if (!diaryRecords || typeof diaryRecords !== 'object') return false;
    const todayRec = diaryRecords[todayDateStr];
    if (!todayRec) return false;
    return Boolean(
      todayRec.baker || todayRec.ghoroub || todayRec.nowm || 
      todayRec.bible || todayRec.communion || todayRec.confession
    );
  }, [diaryRecords, todayDateStr]);

  const currentMonthDiariesCount = useMemo(() => {
    if (!diaryRecords || typeof diaryRecords !== 'object') return 0;
    return Object.keys(diaryRecords).filter(date => {
      if (typeof date !== 'string' || !date.startsWith(currentMonthStr)) return false;
      const rec = diaryRecords[date];
      return Boolean(rec && (rec.baker || rec.ghoroub || rec.nowm || rec.bible || rec.communion || rec.confession));
    }).length;
  }, [diaryRecords, currentMonthStr]);

  // 3. Tasks & Quizzes stats (excluding formal/term exams which have their own section)
  const taskQuizzes = useMemo(() => {
    if (!Array.isArray(availableExams)) return [];
    return availableExams.filter(ex => ex && ex.type !== 'term_exam' && ex.type !== 'formal_exam');
  }, [availableExams]);

  const completedTasksCount = useMemo(() => {
    if (!completedExams || typeof completedExams !== 'object') return 0;
    return taskQuizzes.filter(ex => Boolean(completedExams[ex.id])).length;
  }, [taskQuizzes, completedExams]);

  const pendingTasksCount = useMemo(() => {
    return Math.max(0, taskQuizzes.length - completedTasksCount);
  }, [taskQuizzes.length, completedTasksCount]);

  // 4. Spiritual encouragement rank
  const spiritualRank = useMemo(() => {
    const safePoints = typeof points === 'number' ? points : 0;
    if (safePoints >= 300) return { title: 'قدوة مباركة في الأسرة 👑', color: 'from-amber-600 to-gold-500' };
    if (safePoints >= 150) return { title: 'شعلة خدمة ونشاط 🔥', color: 'from-maroon-800 to-amber-700' };
    if (safePoints >= 60) return { title: 'مجاهد روحي ملتزم ✝️', color: 'from-emerald-700 to-teal-800' };
    return { title: 'خادم واعد في بداية الطريق 🌱', color: 'from-slate-700 to-slate-900' };
  }, [points]);

  return (
    <div className="space-y-4 sm:space-y-5 text-right font-cairo animate-in fade-in duration-200">
      {/* 1. Welcome & Encouragement Hero Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-maroon-950 via-maroon-900 to-slate-900 text-white p-5 sm:p-6 shadow-md border border-gold-500/30">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bg-gold-400/20 text-gold-300 border border-gold-400/30 text-[10px] font-black px-2.5 py-0.5 rounded-full">
                {getGradeTitle ? getGradeTitle(user?.grade) : 'المخدوم'}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-white truncate">
              سلام ونعمة يا {user?.fullName || 'مخدوم'} 👋
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-300 font-medium leading-relaxed max-w-xl">
              «لَيْسَ أَنْتُمُ اخْتَرْتُمُونِي بَلْ أَنَا اخْتَرْتُكُمْ وَأَقَمْتُكُمْ لِتَذْهَبُوا وَتَأْتُوا بِثَمَرٍ» (يوحنا ١٥: ١٦)
            </p>
          </div>
        </div>
      </div>

      {/* 3. Live Analytics Snapshot (3 Core Cards) */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h3 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-maroon-800" />
            <span>مؤشرات التزامي ونموي الروحي</span>
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
          
          {/* A. Attendance Card */}
          <button
            type="button"
            onClick={() => onNavigateTab('attendance')}
            className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs text-right hover:border-maroon-700/40 hover:shadow-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-bold text-slate-400 font-mono">حضور الشهر</span>
            </div>
            <div className="text-lg sm:text-xl font-black text-slate-900 group-hover:text-emerald-700 transition-colors">
              {currentMonthAttendanceCount} <span className="text-xs font-bold text-slate-500">جمعات</span>
            </div>
            <span className="text-[10px] text-emerald-700 font-extrabold block mt-0.5">
              {currentMonthAttendanceCount > 0 ? 'مواظب على الحضور ✓' : 'لم تسجل حضور هذا الشهر'}
            </span>
          </button>

          {/* B. Spiritual Diary Card */}
          <button
            type="button"
            onClick={() => onNavigateTab('spiritual_diary')}
            className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs text-right hover:border-maroon-700/40 hover:shadow-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <Sun className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-bold text-slate-400 font-mono">نوتة الشهر</span>
            </div>
            <div className="text-lg sm:text-xl font-black text-slate-900 group-hover:text-amber-700 transition-colors">
              {currentMonthDiariesCount} <span className="text-xs font-bold text-slate-500">يوماً</span>
            </div>
            <span className={`text-[10px] font-extrabold block mt-0.5 ${isTodayDiaryLogged ? 'text-emerald-700' : 'text-amber-800'}`}>
              {isTodayDiaryLogged ? 'سجلت صلوات اليوم ✓' : 'نوتة اليوم بانتظارك ✍️'}
            </span>
          </button>

          {/* C. Tasks & Quizzes Card */}
          <button
            type="button"
            onClick={() => onNavigateTab('tasks')}
            className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs text-right hover:border-maroon-700/40 hover:shadow-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
                <CheckSquare className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-bold text-slate-400 font-mono">تاسكات ومسابقات</span>
            </div>
            <div className="text-lg sm:text-xl font-black text-slate-900 group-hover:text-purple-700 transition-colors">
              {completedTasksCount} <span className="text-xs font-bold text-slate-500">من {taskQuizzes.length}</span>
            </div>
            <span className={`text-[10px] font-extrabold block mt-0.5 ${pendingTasksCount === 0 ? 'text-emerald-700' : 'text-purple-800'}`}>
              {pendingTasksCount === 0 ? 'أتممت كافة التكليفات ✓' : `${pendingTasksCount} مسابقة متاحة`}
            </span>
          </button>


        </div>
      </div>

      {/* 4. Quick Actions (1-Tap Fast Hub) */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-4 sm:p-5 shadow-sm space-y-3">
        <h3 className="text-xs sm:text-sm font-black text-slate-800">
          الوصول السريع للأقسام
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* 1. Register Attendance */}
          <button
            type="button"
            onClick={() => onNavigateTab('attendance')}
            className="p-3 rounded-2xl bg-slate-50 hover:bg-slate-100/90 border border-slate-200 flex items-center justify-between transition-all cursor-pointer group text-right"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-maroon-900 text-gold-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-black text-slate-900 block group-hover:text-maroon-800 transition-colors">
                  تسجيل الحضور والـ PIN
                </span>
                <span className="text-[10px] text-slate-500">مسح كاميرا الـ QR وكود الجلسة الأسبوعي</span>
              </div>
            </div>
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-maroon-800 transition-colors shrink-0" />
          </button>

          {/* 2. Spiritual Diary */}
          <button
            type="button"
            onClick={() => onNavigateTab('spiritual_diary')}
            className="p-3 rounded-2xl bg-slate-50 hover:bg-slate-100/90 border border-slate-200 flex items-center justify-between transition-all cursor-pointer group text-right"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-maroon-950 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-black text-slate-900 block group-hover:text-maroon-800 transition-colors">
                  تدوين النوتة الروحية
                </span>
                <span className="text-[10px] text-slate-500">صلوات الأجبية، قراءة الإنجيل، والاعتراف والتناول</span>
              </div>
            </div>
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-maroon-800 transition-colors shrink-0" />
          </button>

          {/* 3. Curriculum & References */}
          <button
            type="button"
            onClick={() => onNavigateTab('curriculum')}
            className="p-3 rounded-2xl bg-slate-50 hover:bg-slate-100/90 border border-slate-200 flex items-center justify-between transition-all cursor-pointer group text-right"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-900 text-blue-200 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-black text-slate-900 block group-hover:text-maroon-800 transition-colors">
                  المناهج والمحاضرات الدراسية
                </span>
                <span className="text-[10px] text-slate-500">مذكرات، مراجع دراسية، وتسجيلات مرحلتك</span>
              </div>
            </div>
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-maroon-800 transition-colors shrink-0" />
          </button>

          {/* 4. Formal Exams */}
          <button
            type="button"
            onClick={() => onNavigateTab('exams')}
            className={`p-3 rounded-2xl border flex items-center justify-between transition-all cursor-pointer group text-right ${
              openFormalExamsCount > 0
                ? 'bg-amber-50/90 hover:bg-amber-100/80 border-amber-300 shadow-2xs'
                : 'bg-slate-50 hover:bg-slate-100/90 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-maroon-800 text-gold-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform relative">
                <FileText className="w-5 h-5" />
                {openFormalExamsCount > 0 && (
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white absolute -top-1 -right-1 animate-ping" />
                )}
              </div>
              <div>
                <span className="text-xs font-black text-slate-900 block group-hover:text-maroon-800 transition-colors">
                  الامتحانات الرسمية
                </span>
                <span className={`text-[10px] ${openFormalExamsCount > 0 ? 'text-maroon-900 font-bold' : 'text-slate-500'}`}>
                  {openFormalExamsCount > 0 ? `${openFormalExamsCount} امتحان متاح الآن` : 'الامتحانات الرسمية المقررة للمرحلة'}
                </span>
              </div>
            </div>
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-maroon-800 transition-colors shrink-0" />
          </button>

          {/* 5. Tasks & Competitions */}
          <button
            type="button"
            onClick={() => onNavigateTab('tasks')}
            className="sm:col-span-2 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100/90 border border-slate-200 flex items-center justify-between transition-all cursor-pointer group text-right"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-900 text-purple-200 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <CheckSquare className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-black text-slate-900 block group-hover:text-maroon-800 transition-colors">
                  التاسكات والمسابقات الأسبوعية
                </span>
                <span className="text-[10px] text-slate-500">حل الأسئلة والمسابقات والاطلاع الفوري على النتائج</span>
              </div>
            </div>
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-maroon-800 transition-colors shrink-0" />
          </button>
        </div>
      </div>

    </div>
  );
}
