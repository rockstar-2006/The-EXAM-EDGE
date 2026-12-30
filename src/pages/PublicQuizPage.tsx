import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  Shield,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  Send,
  Lock,
  User,
  GraduationCap,
  Award,
  Maximize2,
  AlertCircle,
  Loader2,
  BookOpen,
  FileCheck2
} from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { AcademicTextRenderer } from '@/components/AcademicTextRenderer';
import { publicQuizAPI } from '@/services/api';

interface Question {
  id: string;
  type: string;
  question: string;
  options?: string[];
  imageUrl?: string;
  marks?: number;
  timeLimit?: number | null;
}

interface RegistrationConfig {
  requireName?: boolean;
  nameLabel?: string;
  requireRollNo?: boolean;
  rollNoLabel?: string;
  requireAcademicLevel?: boolean;
  academicLevelLabel?: string;
  academicLevels?: string[];
  requireSection?: boolean;
  sectionLabel?: string;
  requireBranch?: boolean;
  branchLabel?: string;
  requireEmail?: boolean;
  requirePhone?: boolean;
  allowInstantResults?: boolean;
}

export default function PublicQuizPage() {
  const { quizId, code } = useParams<{ quizId?: string; code?: string }>();
  const targetIdentifier = (code || quizId || '').trim();

  // Phase: 'loading' | 'register' | 'rules' | 'active' | 'completed' | 'blocked' | 'error'
  const [phase, setPhase] = useState<'loading' | 'register' | 'rules' | 'active' | 'completed' | 'blocked' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');

  // Quiz Metadata
  const [quizInfo, setQuizInfo] = useState<any>(null);
  const [regConfig, setRegConfig] = useState<RegistrationConfig>({});

  // Student Registration Form State
  const [studentName, setStudentName] = useState('');
  const [studentRollNo, setStudentRollNo] = useState('');
  const [academicLevel, setAcademicLevel] = useState('');
  const [studentBranch, setStudentBranch] = useState('');
  const [studentSection, setStudentSection] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  // Active Assessment State
  const [attemptId, setAttemptId] = useState('');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [timerMode, setTimerMode] = useState<'overall' | 'per-question'>('overall');
  const [perQuestionDuration, setPerQuestionDuration] = useState<number>(60);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<any>(null);

  // Security & Proctoring State
  const [warningCount, setWarningCount] = useState(0);
  const [lastViolationReason, setLastViolationReason] = useState('');
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [isOutsideApp, setIsOutsideApp] = useState(false);

  // Refs for fresh state inside timers/listeners
  const lastViolationTime = useRef(0);
  const isSecurityPaused = useRef(false);
  const isTransitioning = useRef(false);
  const attemptIdRef = useRef('');
  const answersRef = useRef<string[]>([]);
  const warningCountRef = useRef(0);

  useEffect(() => {
    attemptIdRef.current = attemptId;
  }, [attemptId]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // 1. Fetch public quiz info
  useEffect(() => {
    if (!targetIdentifier) {
      setErrorMessage('Invalid quiz link.');
      setPhase('error');
      return;
    }

    const loadQuizInfo = async () => {
      setPhase('loading');
      try {
        const res = await publicQuizAPI.getQuizInfo(targetIdentifier);
        if (res.data?.success) {
          setQuizInfo(res.data.quiz);
          setRegConfig(res.data.registrationConfig || {});
          if (res.data.quiz?.timerMode === 'per-question') {
            setTimerMode('per-question');
            setPerQuestionDuration(res.data.quiz.perQuestionDuration || 60);
          }
          setPhase('register');
        } else {
          setErrorMessage(res.data?.message || 'Unable to load assessment.');
          setPhase('error');
        }
      } catch (err: any) {
        setErrorMessage(err.response?.data?.message || 'Assessment link is invalid or unavailable.');
        setPhase('error');
      }
    };

    loadQuizInfo();
  }, [targetIdentifier]);

  // 2. Proctoring violation handler
  const handleProctoringViolation = useCallback(async (violationType: string, reasonText: string) => {
    if (isTransitioning.current || isSecurityPaused.current) return;
    const now = Date.now();
    if (now - lastViolationTime.current < 2500) return;
    lastViolationTime.current = now;

    const nextCount = warningCountRef.current + 1;
    warningCountRef.current = nextCount;
    setWarningCount(nextCount);
    setLastViolationReason(reasonText);

    if (attemptIdRef.current) {
      publicQuizAPI.logViolation(attemptIdRef.current, violationType, reasonText).catch(() => {});
    }

    if (nextCount >= 3) {
      await handleAutoSubmitOnViolation(reasonText);
    } else {
      isSecurityPaused.current = true;
      setShowWarningModal(true);
    }
  }, []);

  // 3. Auto-submit on 3 strikes
  const handleAutoSubmitOnViolation = async (reasonText: string) => {
    setIsSubmitting(true);
    try {
      if (attemptIdRef.current) {
        const res = await publicQuizAPI.submitQuiz(attemptIdRef.current, answersRef.current, true, reasonText);
        setSubmissionResult(res.data?.results || res.data?.result || null);
      }
      setPhase('blocked');
    } catch {
      setPhase('blocked');
    } finally {
      setIsSubmitting(false);
      exitFullscreenSafely();
    }
  };

  // 4. Lockdown Event Listeners (Desktop + Android Mobile anti-copying & focus checks)
  useEffect(() => {
    if (phase !== 'active') return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsOutsideApp(true);
        handleProctoringViolation('TAB_SWITCH', 'Switched browser tab or minimized window');
      } else {
        setIsOutsideApp(false);
      }
    };

    const handleWindowBlur = () => {
      setIsOutsideApp(true);
      handleProctoringViolation('WINDOW_BLUR', 'Clicked outside the examination window');
    };

    const handleWindowFocus = () => {
      setIsOutsideApp(false);
    };

    const handleFullscreenChange = () => {
      const isFull = !!(document.fullscreenElement || (document as any).webkitFullscreenElement);
      if (!isFull && !isSecurityPaused.current && !isTransitioning.current) {
        handleProctoringViolation('FULLSCREEN_EXIT', 'Exited fullscreen examination mode');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'PrintScreen' ||
        e.key === 'F12' ||
        (e.altKey && e.key === 'Tab') ||
        (e.ctrlKey && ['c', 'v', 'x', 'u', 'p', 's', 'a'].includes(e.key.toLowerCase())) ||
        (e.metaKey && ['c', 'v', 'x', 'u', 'p', 's', 'a'].includes(e.key.toLowerCase()))
      ) {
        e.preventDefault();
        toast.warning('Keyboard shortcuts & copying are disabled during examination');
        return false;
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      return false;
    };

    const handleClipboardBlock = (e: ClipboardEvent | DragEvent) => {
      e.preventDefault();
      toast.warning('Copying and pasting are disabled during the exam.');
      return false;
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleClipboardBlock as EventListener);
    document.addEventListener('cut', handleClipboardBlock as EventListener);
    document.addEventListener('paste', handleClipboardBlock as EventListener);
    document.addEventListener('dragstart', handleClipboardBlock as EventListener);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleClipboardBlock as EventListener);
      document.removeEventListener('cut', handleClipboardBlock as EventListener);
      document.removeEventListener('paste', handleClipboardBlock as EventListener);
      document.removeEventListener('dragstart', handleClipboardBlock as EventListener);
    };
  }, [phase, handleProctoringViolation]);

  // 5. Exam Countdown Timer
  useEffect(() => {
    if (phase !== 'active' || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          if (timerMode === 'per-question') {
            if (currentIdx < questions.length - 1) {
              const nextIdx = currentIdx + 1;
              toast.info(`Time up for Question ${currentIdx + 1}! Moving to next question...`);
              setCurrentIdx(nextIdx);
              return questions[nextIdx]?.timeLimit || perQuestionDuration || 60;
            } else {
              clearInterval(timer);
              toast.info('Time expired! Submitting your examination...');
              handleSubmitQuiz();
              return 0;
            }
          } else {
            clearInterval(timer);
            toast.info('Time expired! Submitting your examination...');
            handleSubmitQuiz();
            return 0;
          }
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [phase, timeLeft, timerMode, currentIdx, questions, perQuestionDuration]);

  // 6. Auto-save answers every 5 seconds
  useEffect(() => {
    if (phase !== 'active' || !attemptId) return;

    const autoSaveTimer = setInterval(async () => {
      try {
        if (attemptIdRef.current && answersRef.current.length > 0) {
          await publicQuizAPI.saveProgress(attemptIdRef.current, answersRef.current);
        }
      } catch {
        // silent sync
      }
    }, 5000);

    return () => clearInterval(autoSaveTimer);
  }, [phase, attemptId]);

  const enterFullscreenSafely = async () => {
    try {
      const doc = document.documentElement as any;
      if (doc.requestFullscreen) {
        await doc.requestFullscreen();
      } else if (doc.webkitRequestFullscreen) {
        await doc.webkitRequestFullscreen();
      }
    } catch {
      // Mobile browsers may ignore fullscreen API
    }
  };

  const exitFullscreenSafely = () => {
    try {
      const doc = document as any;
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      }
    } catch {}
  };

  // Step 1: Proceed from Registration form to Rules
  const handleProceedToRules = (e: React.FormEvent) => {
    e.preventDefault();

    if (!studentName.trim()) {
      toast.error('Please enter your full name');
      return;
    }
    if (regConfig.requireRollNo !== false && !studentRollNo.trim()) {
      toast.error(`Please enter your ${regConfig.rollNoLabel || 'Roll Number / USN'}`);
      return;
    }
    if (regConfig.requireAcademicLevel !== false && !academicLevel.trim()) {
      toast.error('Please select your class or academic level');
      return;
    }
    if (regConfig.requireBranch && !studentBranch.trim()) {
      toast.error(`Please enter your ${regConfig.branchLabel || 'Branch'}`);
      return;
    }
    if (regConfig.requireSection && !studentSection.trim()) {
      toast.error(`Please enter your ${regConfig.sectionLabel || 'Section'}`);
      return;
    }
    if (regConfig.requireEmail && !studentEmail.trim()) {
      toast.error('Please enter your email address');
      return;
    }

    setPhase('rules');
  };

  // Step 2: Start Exam
  const handleStartExam = async () => {
    if (!agreedToTerms) {
      toast.error('You must agree to the examination rules to proceed');
      return;
    }

    setIsStarting(true);
    isTransitioning.current = true;

    try {
      await enterFullscreenSafely();

      const regData = {
        studentName: studentName.trim(),
        studentRollNo: studentRollNo.trim().toUpperCase(),
        academicLevel: academicLevel.trim(),
        studentBranch: studentBranch.trim(),
        studentSection: studentSection.trim().toUpperCase(),
        studentEmail: studentEmail.trim()
      };

      const actualQuizId = quizInfo?.id || quizInfo?._id || targetIdentifier;
      const res = await publicQuizAPI.startAttempt(actualQuizId, regData);

      if (res.data?.success) {
        const receivedQuestions: Question[] = res.data.questions || [];
        const mode: 'overall' | 'per-question' =
          res.data.timerMode === 'per-question' || quizInfo?.timerMode === 'per-question'
            ? 'per-question'
            : 'overall';
        const pqSec = Number(res.data.perQuestionDuration || quizInfo?.perQuestionDuration || 60);

        setAttemptId(res.data.attemptId);
        setQuestions(receivedQuestions);
        if (Array.isArray(res.data.savedAnswers) && res.data.savedAnswers.length === receivedQuestions.length) {
          setAnswers(res.data.savedAnswers);
        } else {
          setAnswers(new Array(receivedQuestions.length).fill(''));
        }
        setTimerMode(mode);
        setPerQuestionDuration(pqSec);

        if (mode === 'per-question') {
          setTimeLeft(receivedQuestions[0]?.timeLimit || pqSec);
        } else {
          setTimeLeft((res.data.duration || quizInfo?.duration || 30) * 60);
        }

        setPhase('active');
        toast.success('Examination active. Good luck!');
      } else {
        toast.error(res.data?.message || 'Could not start assessment');
        setPhase('register');
      }
    } catch (err: any) {
      console.error('Failed to start quiz attempt:', err);
      toast.error(err.response?.data?.message || 'Server error starting assessment');
      setPhase('register');
    } finally {
      setIsStarting(false);
      setTimeout(() => {
        isTransitioning.current = false;
      }, 1000);
    }
  };

  // Select answer
  const handleSelectAnswer = (option: string) => {
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIdx] = option;
      return next;
    });
  };

  // Submit assessment (with automatic retry once on transient failure)
  const handleSubmitQuiz = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const submitOnce = async () => {
      return await publicQuizAPI.submitQuiz(attemptIdRef.current, answersRef.current, false, '');
    };

    try {
      if (attemptIdRef.current) {
        let res;
        try {
          res = await submitOnce();
        } catch {
          // Retry once in case of transient network hiccup
          res = await submitOnce();
        }
        setSubmissionResult(res.data?.results || res.data?.result || null);
      }
      setPhase('completed');
      toast.success('Assessment submitted successfully!');
    } catch (err: any) {
      console.error('Submission error:', err);
      toast.error('Submission failed due to network error. Please click Submit again.');
    } finally {
      setIsSubmitting(false);
      exitFullscreenSafely();
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const answeredCount = answers.filter((a) => a && a.trim() !== '').length;
  const progressPercent = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;
  const currentQ = questions[currentIdx];
  const levels = regConfig.academicLevels || [
    'High School (8th - 10th)',
    '1st PUC / 11th Grade',
    '2nd PUC / 12th Grade',
    'Diploma',
    'Undergraduate - 1st Year',
    'Undergraduate - 2nd Year',
    'Undergraduate - 3rd Year',
    'Undergraduate - 4th Year',
    'Postgraduate / Masters',
    'Other'
  ];

  // ==========================================
  // RENDER: Loading
  // ==========================================
  if (phase === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 gap-4">
        <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Loading Examination...</p>
      </div>
    );
  }

  // ==========================================
  // RENDER: Error
  // ==========================================
  if (phase === 'error') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full bg-white border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900">Assessment Unavailable</h2>
          <p className="text-sm text-slate-600 font-medium">{errorMessage}</p>
        </Card>
      </div>
    );
  }

  // ==========================================
  // RENDER: Blocked (3 Strikes)
  // ==========================================
  if (phase === 'blocked') {
    return (
      <div className="min-h-screen bg-rose-50/40 flex items-center justify-center p-4">
        <Card className="max-w-md w-full bg-white border-rose-200 rounded-3xl p-8 text-center space-y-5 shadow-xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-black text-rose-700">Examination Terminated</h2>
            <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Security Strikes Exceeded (3/3)</p>
          </div>
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
            {lastViolationReason || 'Multiple proctoring violations detected.'}
          </div>
          <p className="text-xs text-slate-600">
            Your answers up to this point have been recorded. Contact your instructor if you need a reset.
          </p>
          <Button onClick={() => window.close()} className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs">
            Close Window
          </Button>
        </Card>
      </div>
    );
  }

  // ==========================================
  // RENDER: Completed
  // ==========================================
  if (phase === 'completed') {
    const detailedResults = Array.isArray(submissionResult?.detailedResults) ? submissionResult.detailedResults : [];
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className={cn("w-full space-y-6", detailedResults.length > 0 ? "max-w-2xl" : "max-w-md")}
        >
          <Card className="bg-white border-slate-200 rounded-3xl p-8 text-center space-y-5 shadow-xl">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto border border-indigo-200">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl font-black text-slate-900">Exam Submitted Successfully!</h2>
              <p className="text-xs text-slate-500 font-medium">
                Your answers for "{quizInfo?.title}" have been recorded.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-left">
              <div>
                <p className="text-sm font-black text-slate-900">{studentName}</p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {studentRollNo ? `Roll No: ${studentRollNo}` : ''}{academicLevel ? ` • ${academicLevel}` : ''}
                </p>
              </div>
              <Badge className="bg-indigo-100 text-indigo-700 border-indigo-200 text-[10px] font-bold">
                Submitted
              </Badge>
            </div>

            {submissionResult && typeof submissionResult.score !== 'undefined' ? (
              <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">Your Score</p>
                <p className="text-3xl font-black text-emerald-700">
                  {submissionResult.score} / {submissionResult.maxMarks}
                </p>
                <p className="text-xs font-bold text-emerald-800">
                  {Number(submissionResult.percentage || 0).toFixed(1)}%
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100 text-xs text-slate-600 font-medium">
                Detailed evaluation and answers will be published by your instructor.
              </div>
            )}

            {detailedResults.length > 0 && (
              <div className="space-y-4 text-left pt-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Answer Review ({detailedResults.filter((r: any) => r.isCorrect).length} / {detailedResults.length} Correct)
                </h3>
                <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                  {detailedResults.map((item: any, idx: number) => (
                    <div
                      key={idx}
                      className={cn(
                        "p-4 rounded-2xl border space-y-2.5",
                        item.isCorrect ? "border-emerald-200 bg-emerald-50/30" : "border-rose-200 bg-rose-50/30"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 leading-relaxed">
                          {idx + 1}. {item.question}
                        </p>
                        <Badge
                          className={cn(
                            "text-[10px] font-bold shrink-0",
                            item.isCorrect ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"
                          )}
                        >
                          {item.isCorrect ? 'Correct' : 'Incorrect'}
                        </Badge>
                      </div>

                      <div className="space-y-1 text-xs">
                        <p className="font-medium text-slate-700">
                          <span className="font-bold text-slate-500">Your Option: </span>
                          <span className={item.isCorrect ? "text-emerald-700 font-bold" : "text-rose-700 font-bold"}>
                            {item.studentAnswer || 'Not Answered'}
                          </span>
                        </p>
                        {!item.isCorrect && item.correctAnswer && (
                          <p className="font-medium text-slate-700">
                            <span className="font-bold text-slate-500">Correct Answer: </span>
                            <span className="text-emerald-700 font-bold">{item.correctAnswer}</span>
                          </p>
                        )}
                        {item.explanation && (
                          <p className="text-[11px] text-slate-600 italic pt-1 border-t border-slate-200/70">
                            {item.explanation}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Button
              onClick={() => window.close()}
              className="w-full h-12 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs"
            >
              Close Window
            </Button>
          </Card>
        </motion.div>
      </div>
    );
  }

  // ==========================================
  // RENDER: Phase 2 — Pre-Exam Proctoring Rules
  // ==========================================
  if (phase === 'rules') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl w-full">
          <Card className="bg-white border-slate-200 text-slate-900 shadow-xl rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-200 shrink-0">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900">Exam Instructions & Rules</h2>
                <p className="text-xs text-slate-500 font-medium">{quizInfo?.title}</p>
              </div>
            </div>

            <div className="space-y-3 bg-slate-50 p-5 rounded-2xl border border-slate-200 text-xs text-slate-700 leading-relaxed">
              <p className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                <Maximize2 className="w-4 h-4 text-indigo-600" /> Fullscreen & Anti-Copy Mode Required
              </p>
              <ul className="space-y-2 list-disc list-inside text-slate-600 pl-1 font-medium">
                <li>This exam must be taken without leaving the screen or switching apps/tabs.</li>
                <li><strong>Do not switch tabs, minimize, or open other windows</strong> — doing so triggers a warning.</li>
                <li>You are allowed up to <strong>3 strikes</strong> before the exam auto-submits.</li>
                <li><strong>Copying, text selection, and right-clicking</strong> are disabled on both desktop and mobile.</li>
                <li>Your answers are <strong>automatically saved</strong> as you select them.</li>
                {(quizInfo?.timerMode === 'per-question' || timerMode === 'per-question') && (
                  <li className="text-indigo-700 font-bold">
                    <strong>Per-Question Timer ({quizInfo?.perQuestionDuration || perQuestionDuration || 60}s/question):</strong> Each question auto-advances when its timer ends, and <strong>you cannot go back</strong> to previous questions.
                  </li>
                )}
              </ul>
            </div>

            <div className="p-4 bg-indigo-50/70 border border-indigo-200/80 rounded-2xl flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-indigo-950">{studentName}</p>
                <p className="text-xs text-indigo-700 font-mono mt-0.5">
                  {studentRollNo ? `Roll No: ${studentRollNo} • ` : ''}{academicLevel}
                </p>
              </div>
              <Badge className="bg-indigo-600 text-white text-[10px] font-bold">Verified</Badge>
            </div>

            <label className="flex items-start gap-3 cursor-pointer p-2">
              <input
                type="checkbox"
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs text-slate-700 font-medium leading-relaxed">
                I agree to abide by the examination rules and understand that leaving the exam window will trigger proctoring strikes.
              </span>
            </label>

            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPhase('register')}
                className="h-12 px-5 rounded-xl font-bold text-xs"
              >
                Back
              </Button>
              <Button
                type="button"
                disabled={isStarting || !agreedToTerms}
                onClick={handleStartExam}
                className="flex-1 h-12 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow-md"
              >
                {isStarting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <FileCheck2 className="w-4 h-4 mr-2" />}
                {isStarting ? 'Starting Exam...' : 'Start Examination'}
              </Button>
            </div>
          </Card>
        </motion.div>
      </div>
    );
  }

  // ==========================================
  // RENDER: Phase 1 — Student Registration
  // ==========================================
  if (phase === 'register') {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 flex items-center justify-center">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl w-full space-y-5">
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-md text-slate-900 space-y-3">
            <div className="flex items-center gap-2 text-indigo-600 text-xs font-black uppercase tracking-wider">
              <GraduationCap className="w-4 h-4" />
              Online College Assessment
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                {quizInfo?.title}
              </h1>
              {quizInfo?.description && (
                <p className="text-slate-600 text-xs sm:text-sm mt-1 leading-relaxed font-medium">
                  {quizInfo.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 px-3 py-1 font-bold text-xs gap-1.5 shadow-xs">
                <Clock className="w-3.5 h-3.5" />
                {quizInfo?.timerMode === 'per-question'
                  ? `${quizInfo?.perQuestionDuration || 60}s / Question (No Back)`
                  : `${quizInfo?.duration} Minutes Duration`}
              </Badge>
              <Badge className="bg-purple-50 text-purple-700 border-purple-200 px-3 py-1 font-bold text-xs gap-1.5 shadow-xs">
                <BookOpen className="w-3.5 h-3.5" />
                {quizInfo?.numQuestions} Questions
              </Badge>
              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 px-3 py-1 font-bold text-xs gap-1.5 shadow-xs">
                <Award className="w-3.5 h-3.5" />
                {quizInfo?.totalMarks} Marks
              </Badge>
            </div>
          </div>

          <Card className="bg-white border-slate-200 text-slate-900 rounded-3xl shadow-xl overflow-hidden p-6 sm:p-8">
            <form onSubmit={handleProceedToRules} className="space-y-5">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
                  <span>{regConfig.nameLabel || 'Full Name'}</span>
                  <span className="text-rose-500 text-[10px] font-bold">* Required</span>
                </Label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <Input
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Enter your first and last name"
                    className="pl-10 h-12 bg-white border-slate-300 text-slate-900 rounded-xl font-medium focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>
              </div>

              {regConfig.requireRollNo !== false && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
                    <span>{regConfig.rollNoLabel || 'Roll Number / USN'}</span>
                    <span className="text-rose-500 text-[10px] font-bold">* Required</span>
                  </Label>
                  <div className="relative">
                    <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <Input
                      required
                      value={studentRollNo}
                      onChange={(e) => setStudentRollNo(e.target.value.toUpperCase())}
                      placeholder="e.g. 4SO21CS001 or ROLL-24"
                      className="pl-10 h-12 bg-white border-slate-300 text-slate-900 rounded-xl font-mono font-bold tracking-wider focus:ring-indigo-500 focus:border-indigo-500"
                    />
                  </div>
                </div>
              )}

              {regConfig.requireAcademicLevel !== false && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
                    <span>{regConfig.academicLevelLabel || 'Class / Academic Level'}</span>
                    <span className="text-rose-500 text-[10px] font-bold">* Required</span>
                  </Label>
                  <Select value={academicLevel} onValueChange={setAcademicLevel}>
                    <SelectTrigger className="h-12 bg-white border-slate-300 text-slate-900 rounded-xl font-medium">
                      <SelectValue placeholder="Select class / year" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-slate-200 text-slate-900">
                      {levels.map((lvl) => (
                        <SelectItem key={lvl} value={lvl} className="font-medium text-xs focus:bg-indigo-50 focus:text-indigo-900">
                          {lvl}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {regConfig.requireBranch && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {regConfig.branchLabel || 'Department / Branch'}
                    </Label>
                    <Input
                      value={studentBranch}
                      onChange={(e) => setStudentBranch(e.target.value)}
                      placeholder="e.g. Science / CS"
                      className="h-12 bg-white border-slate-300 text-slate-900 rounded-xl font-medium"
                    />
                  </div>
                )}

                {regConfig.requireSection && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {regConfig.sectionLabel || 'Section / Division'}
                    </Label>
                    <Input
                      value={studentSection}
                      onChange={(e) => setStudentSection(e.target.value.toUpperCase())}
                      placeholder="e.g. A"
                      className="h-12 bg-white border-slate-300 text-slate-900 rounded-xl font-medium"
                    />
                  </div>
                )}
              </div>

              {regConfig.requireEmail && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-slate-700">Email Address</Label>
                  <Input
                    type="email"
                    required
                    value={studentEmail}
                    onChange={(e) => setStudentEmail(e.target.value)}
                    placeholder="student@college.edu"
                    className="h-12 bg-white border-slate-300 text-slate-900 rounded-xl font-medium"
                  />
                </div>
              )}

              <Button
                type="submit"
                className="w-full h-12 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow-md gap-2"
              >
                <span>Proceed to Exam Rules</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </form>
          </Card>
        </motion.div>
      </div>
    );
  }

  // ==========================================
  // RENDER: Phase 3 — Active Examination (Anti-Copy Desktop + Android)
  // ==========================================
  return (
    <div
      className={cn(
        "min-h-screen bg-slate-50 flex flex-col select-none transition-all",
        isOutsideApp && "blur-md"
      )}
      style={{
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none'
      }}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onPaste={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-black text-slate-900 truncate max-w-[200px] sm:max-w-md">
              {quizInfo?.title}
            </h1>
            <p className="text-[11px] text-slate-500 font-mono font-medium truncate max-w-[200px] sm:max-w-md">
              {studentName} {studentRollNo ? `• ${studentRollNo}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Proctoring Active</span>
          </div>

          {warningCount > 0 && (
            <Badge className="bg-rose-50 text-rose-700 border-rose-200 text-xs font-bold gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> Strike {warningCount}/3
            </Badge>
          )}

          <div
            className={cn(
              "flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-mono font-bold text-sm shadow-xs",
              (timerMode === 'per-question' ? timeLeft <= 10 : timeLeft < 300)
                ? "bg-rose-50 border-rose-300 text-rose-700 animate-pulse"
                : "bg-indigo-50 border-indigo-200 text-indigo-700"
            )}
          >
            <Clock className="w-4 h-4 text-indigo-600" />
            {timerMode === 'per-question' && (
              <span className="text-[10px] uppercase tracking-wider font-black opacity-80">
                Q{currentIdx + 1}
              </span>
            )}
            <span>{formatTime(timeLeft)}</span>
          </div>
        </div>
      </header>

      <Progress value={progressPercent} className="h-1 bg-slate-200 rounded-none" />

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col justify-center">
        {currentQ ? (
          <motion.div
            key={currentQ.id}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2 }}
            className="space-y-6"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-600">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <span className="text-xs text-slate-500 font-bold">
                Answered: {answeredCount} / {questions.length}
              </span>
            </div>

            <Card className="bg-white border border-slate-200 text-slate-900 rounded-3xl p-6 sm:p-8 shadow-md space-y-6">
              <div className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
                <AcademicTextRenderer content={currentQ.question} isQuestion imageUrl={currentQ.imageUrl} />
              </div>

              {currentQ.type !== 'short-answer' && Array.isArray(currentQ.options) && currentQ.options.length > 0 ? (
                <div className="space-y-3">
                  {currentQ.options.map((opt, idx) => {
                    const isSelected = answers[currentIdx] === opt;
                    const letter = String.fromCharCode(65 + idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectAnswer(opt)}
                        className={cn(
                          "w-full p-4 rounded-2xl border-2 text-left transition-all flex items-center gap-3.5",
                          isSelected
                            ? "border-indigo-600 bg-indigo-50/70 shadow-sm"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        )}
                      >
                        <div
                          className={cn(
                            "w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0",
                            isSelected ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                          )}
                        >
                          {letter}
                        </div>
                        <span className={cn("text-sm font-semibold", isSelected ? "text-indigo-950 font-bold" : "text-slate-700")}>
                          {opt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Your Answer</Label>
                  <Textarea
                    rows={5}
                    value={answers[currentIdx] || ''}
                    onChange={(e) => handleSelectAnswer(e.target.value)}
                    onCopy={(e) => e.preventDefault()}
                    onCut={(e) => e.preventDefault()}
                    onPaste={(e) => {
                      e.preventDefault();
                      toast.warning('Pasting is disabled during the exam.');
                    }}
                    placeholder="Type your answer here..."
                    className="rounded-2xl border-slate-300 bg-slate-50 focus:bg-white text-slate-900 font-medium select-text"
                    style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
                  />
                </div>
              )}
            </Card>

            {/* Navigation Bar */}
            <div className="flex items-center justify-between gap-3 pt-2">
              {timerMode !== 'per-question' ? (
                <Button
                  variant="outline"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((prev) => prev - 1)}
                  className="h-12 px-6 rounded-xl border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs gap-1.5"
                >
                  <ChevronLeft className="w-4 h-4" /> Previous
                </Button>
              ) : (
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>No going back • Per-question timer</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                {currentIdx < questions.length - 1 ? (
                  <Button
                    onClick={() => {
                      const nextIdx = currentIdx + 1;
                      setCurrentIdx(nextIdx);
                      if (timerMode === 'per-question') {
                        setTimeLeft(questions[nextIdx]?.timeLimit || perQuestionDuration || 60);
                      }
                    }}
                    className="h-12 px-8 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5 shadow-md"
                  >
                    <span>Next</span> <ChevronRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button
                    disabled={isSubmitting}
                    onClick={handleSubmitQuiz}
                    className="h-12 px-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs gap-1.5 shadow-md"
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Submit Exam</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Question Grid */}
            <div className="pt-4 border-t border-slate-200">
              <div className="flex flex-wrap gap-2 justify-center">
                {questions.map((_, idx) => {
                  const isCurrent = idx === currentIdx;
                  const isAnswered = answers[idx] && answers[idx].trim() !== '';
                  const isLockedByMode = timerMode === 'per-question';

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isLockedByMode}
                      onClick={() => {
                        if (!isLockedByMode) setCurrentIdx(idx);
                      }}
                      className={cn(
                        "w-9 h-9 rounded-xl font-bold text-xs transition-all flex items-center justify-center",
                        isLockedByMode ? "cursor-default" : "cursor-pointer",
                        isCurrent
                          ? "ring-4 ring-indigo-200 bg-indigo-600 text-white font-black scale-105 shadow-sm"
                          : isAnswered
                            ? "bg-emerald-600 text-white font-bold shadow-xs"
                            : "bg-white border border-slate-300 text-slate-700",
                        !isLockedByMode && !isCurrent && !isAnswered && "hover:bg-slate-100"
                      )}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        ) : null}
      </main>

      {/* Proctoring Warning Modal */}
      <Dialog
        open={showWarningModal}
        onOpenChange={(open) => {
          if (!open) {
            isSecurityPaused.current = false;
            setShowWarningModal(false);
          }
        }}
      >
        <DialogContent className="rounded-3xl max-w-sm p-6 text-center space-y-4">
          <DialogHeader>
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200 mb-2">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <DialogTitle className="text-xl font-black text-rose-600 text-center">Security Warning</DialogTitle>
            <DialogDescription className="text-xs font-bold uppercase tracking-wider text-slate-500 text-center">
              Strike {warningCount} of 3
            </DialogDescription>
          </DialogHeader>
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
            {lastViolationReason}
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                isSecurityPaused.current = false;
                setShowWarningModal(false);
                enterFullscreenSafely();
              }}
              className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs"
            >
              Return to Examination
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
