import { useState, useEffect } from 'react';
import {
  Upload, FileText, Sparkles, Download, Copy, Save, Share2, Clock, FolderPlus, X, Bookmark, RefreshCw, ChevronRight, Lock,
  Target,
  Trophy,
  Zap,
  CalendarClock,
  Plus,
  PlusCircle,
  FileCode,
  Smartphone,
  Globe,
  Mail,
  Workflow,
  Scissors,
  Check,
  Settings,
  ExternalLink,
  FileSpreadsheet
} from 'lucide-react';
import { QuestionDocImportModal } from '@/components/QuestionDocImportModal';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { QuestionEditor } from '@/components/QuestionEditor';
import { PDFVisualSnipModal } from '@/components/PDFVisualSnipModal';
import { AIChatInterface } from '@/components/AIChatInterface';
import { generateQuestions } from '@/services/gemini';
import { extractTextFromPDF, isPDFFile } from '@/services/pdfService';
import { quizAPI, studentsAPI, bookmarksAPI, foldersAPI, teacherAuthAPI, publicQuizAPI } from '@/services/api';
import { Question, Quiz, Student } from '@/types';
import { toast } from 'sonner';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, Variants } from 'framer-motion';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { StudentTable } from '@/components/StudentTable';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface UploadedFile {
  id: string;
  name: string;
  content: string;
  type: string;
  rawFile?: File;
}

interface NormalizedQuestion {
  id: string;
  question: string;
  options: string[];
  answer: string;
  explanation: string;
  marks: number;
  type: 'mcq' | 'short-answer' | 'mixed';
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  imageUrl?: string;
  timeLimit?: number | null;
}

export default function CreateQuizPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [moduleText, setModuleText] = useState('');
  const [numQuestions, setNumQuestions] = useState('5');
  const [questionType, setQuestionType] = useState<'mcq' | 'short-answer' | 'mixed'>('mcq');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('medium');
  const [quizDuration, setQuizDuration] = useState('30');
  const [timerMode, setTimerMode] = useState<'overall' | 'per-question'>('overall');
  const [perQuestionDuration, setPerQuestionDuration] = useState('60');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [generating, setGenerating] = useState(false);
  const [quizTitle, setQuizTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [customPrompt, setCustomPrompt] = useState('');
  const [isVisualMode, setIsVisualMode] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [savedQuizId, setSavedQuizId] = useState<string | null>(null);
  const [quizDescription, setQuizDescription] = useState<string>('');
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  // iOS / Browser share dialog state
  const [iosShareOpen, setIosShareOpen] = useState(false);
  const [iosSelectedStudents, setIosSelectedStudents] = useState<string[]>([]);
  const [isIosSharing, setIsIosSharing] = useState(false);
  const [isSendingWebLinks, setIsSendingWebLinks] = useState(false);

  // Scheduling State
  const [isScheduled, setIsScheduled] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  // Bookmark State
  const [bookmarkDialogOpen, setBookmarkDialogOpen] = useState(false);
  const [bookmarkName, setBookmarkName] = useState('');
  const [folders, setFolders] = useState<any[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('none');
  const [isNewFolder, setIsNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // PDF Visual Snip & Crop Tool
  const [selectedSnipPdf, setSelectedSnipPdf] = useState<File | null>(null);
  const [isSnipModalOpen, setIsSnipModalOpen] = useState(false);

  // 📄 Bulk Question Document Importer State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // 🌐 Public Open-Web Proctored Quiz State
  const [shareActiveTab, setShareActiveTab] = useState<'public' | 'cohorts'>('public');
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [isSavingPublicConfig, setIsSavingPublicConfig] = useState(false);
  const [publicRegistrationConfig, setPublicRegistrationConfig] = useState({
    requireName: true,
    nameLabel: 'Full Name',
    requireRollNo: true,
    rollNoLabel: 'Roll Number / USN / Reg No',
    requireAcademicLevel: true,
    academicLevelLabel: 'Class / Academic Level',
    requireBranch: false,
    branchLabel: 'Stream / Department',
    requireSection: false,
    sectionLabel: 'Section / Division',
    requireEmail: false,
    allowInstantResults: true
  });

  useEffect(() => {
    // Handle edit question from bookmarks
    if (location.state?.editQuestion) {
      const editQ = location.state.editQuestion;
      setQuestions([{ ...editQ, isSelected: true }]);
    }

    // Handle edit quiz from bookmarks
    if (location.state?.quizData) {
      const data = location.state.quizData;
      setQuizTitle(data.title || '');
      setQuizDescription(data.description || '');
      setQuestions(data.questions || []);
      setNumQuestions(String(data.numQuestions || data.questions?.length || 5));
      setDifficulty(data.difficulty || 'medium');
      setQuestionType(data.questionType || 'mcq');
      setQuizDuration(String(Math.max(1, parseInt(data.duration) || 30)));
      setTimerMode(data.timerMode === 'per-question' ? 'per-question' : 'overall');
      setPerQuestionDuration(String(Math.max(5, parseInt(data.perQuestionDuration) || 60)));

      if (data.isScheduled) {
        setIsScheduled(true);
        setStartDate(data.startDate || '');
        setStartTime(data.startTime || '');
        setEndDate(data.endDate || '');
        setEndTime(data.endTime || '');
        setTimezone(data.timezone || 'Asia/Kolkata');
      }
    }

    // Fetch students for sharing
    fetchStudents();
    fetchFolders();
  }, [location]);

  const fetchFolders = async () => {
    try {
      const res = await foldersAPI.getAll();
      setFolders(res.data?.folders || res.data || []);
    } catch (error) {
      console.error("Failed to fetch folders", error);
    }
  };

  const fetchStudents = async () => {
    try {
      setIsLoadingStudents(true);
      const response = await studentsAPI.getAll();
      const studentsData = response.data?.students || response.data || response;
      setStudents(studentsData);
    } catch (error) {
      console.error('Error fetching students:', error);
      toast.error('Failed to load students');
    } finally {
      setIsLoadingStudents(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileArray = Array.from(files);
    const newFiles: UploadedFile[] = [];

    for (const file of fileArray) {
      try {
        let content = '';

        if (isPDFFile(file)) {
          toast.info(`Extracting text from ${file.name}...`);
          content = await extractTextFromPDF(file);
        } else {
          // Attempt to read as text for all other file types (txt, word, markdown, etc.)
          // Note: Binary formats like .docx won't read correctly as text here without a parser, 
          // but we will allow the upload flow to proceed for now as requested.
          content = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => resolve(event.target?.result as string);
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.readAsText(file);
          });
        }

        // Check for "500 page" timeout risk:
        // A very rough estimate: 1 page ~= 3000 characters. 500 pages ~= 1,500,000 chars.
        // Gemini flash context window is massive (1M tokens), but processing time can still time out or hit rate limits.
        // We will implement a soft cap for "interactive" speed.
        const CHAR_LIMIT = 500000; // Approx 150-200 pages. Safely processed in one go.

        if (content.length > CHAR_LIMIT) {
          toast.warning(`${file.name} is very large. Truncating to first ~150 pages to prevent AI timeout.`, {
            duration: 6000,
          });
          content = content.substring(0, CHAR_LIMIT);
          content += "\n\n[CONTENT TRUNCATED FOR PERFORMANCE]";
        }

        newFiles.push({
          id: `${Date.now()}-${file.name}`,
          name: file.name,
          content,
          type: file.type,
          rawFile: file,
        });

        toast.success(`${file.name} loaded successfully`);
      } catch (error) {
        toast.error(`Failed to load ${file.name}`);
        console.error(error);
      }
    }

    setUploadedFiles((prev) => [...prev, ...newFiles]);
  };

  const handleAddManualQuestion = () => {
    const newQuestion: Question = {
      id: `manual-${Date.now()}`,
      question: '',
      type: questionType === 'mixed' ? 'mcq' : questionType,
      options: questionType !== 'short-answer' ? ['', '', '', ''] : [],
      answer: '',
      explanation: '',
      marks: 1,
      isSelected: true
    };
    setQuestions([newQuestion, ...questions]);
    toast.success('Manual question entry added');
  };

  const removeFile = (id: string) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== id));
    toast.success('File removed');
  };

  const handleGenerateQuestions = async (aiPrompt?: string) => {
    const combinedText = uploadedFiles.map((f) => f.content).join('\n\n') + '\n\n' + moduleText;

    if (!combinedText.trim()) {
      toast.error('Please upload files or paste notes');
      return;
    }

    const num = parseInt(numQuestions);
    if (isNaN(num) || num < 1 || num > 50) {
      toast.error('Please enter a valid number of questions (1-50)');
      return;
    }

    setGenerating(true);
    try {
      // 🧠 Fetch Faculty's custom AI Settings if configured
      let aiSettings: any = null;
      try {
        const aiRes = await teacherAuthAPI.getAISettings();
        if (aiRes.data?.success && aiRes.data.data) {
          aiSettings = aiRes.data.data;
        }
      } catch (e) {
        console.warn('Using system default AI settings');
      }

      const generatedQuestions = await generateQuestions({
        text: combinedText,
        numQuestions: num,
        type: questionType,
        difficulty,
        customPrompt: aiPrompt || customPrompt,
        aiSettings: aiSettings || undefined,
        isVisualMode
      });

      setQuestions(generatedQuestions);
      setSavedQuizId(null);

      try {
        for (const question of generatedQuestions) {
          await bookmarksAPI.create({ question });
        }
        toast.success(`Generated and auto-bookmarked ${generatedQuestions.length} questions!`);
      } catch (bookmarkError) {
        console.warn('Error auto-bookmarking questions:', bookmarkError);
      }
    } catch (error) {
      console.error('Error generating questions:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to generate questions. Please check your API key.');
    } finally {
      setGenerating(false);
    }
  };

  const handleUpdateQuestion = (updatedQuestion: Question) => {
    setQuestions(questions.map(q => q.id === updatedQuestion.id ? updatedQuestion : q));
    setSavedQuizId(null);
    toast.success('Question updated');
  };

  const handleDeleteQuestion = (id: string) => {
    setQuestions(questions.filter(q => q.id !== id));
    setSavedQuizId(null);
    toast.success('Question deleted');
  };

  const handleToggleBookmark = async (id: string) => {
    const question = questions.find(q => q.id === id);
    if (!question) return;

    const newBookmarked = !question.isBookmarked;

    try {
      if (newBookmarked) {
        await bookmarksAPI.create({ question });
        toast.success('Question bookmarked');
      } else {
        toast.info('Bookmark removed from this session');
      }

      setQuestions(questions.map(q =>
        q.id === id ? { ...q, isBookmarked: newBookmarked } : q
      ));
    } catch (error) {
      console.error('Error toggling bookmark:', error);
      toast.error('Failed to update bookmark');
    }
  };

  const handleToggleSelect = (id: string) => {
    setQuestions(questions.map(q =>
      q.id === id ? { ...q, isSelected: !q.isSelected } : q
    ));
  };

  const handleExportJSON = () => {
    const selectedQuestions = questions.filter(q => q.isSelected);
    const dataStr = JSON.stringify(selectedQuestions, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quiz_export_${Date.now()}.json`;
    link.click();
    toast.success('Questions exported');
  };

  /**
   * Production Optimizer: Compresses large base64 figure strings into lightweight 960px JPEGs (~40-80KB)
   * Guarantees that quizzes with up to 50 questions with figures remain small (<3MB) and never trigger 413 or MongoDB limits
   */
  const optimizeBase64Image = async (base64Str: string): Promise<string> => {
    if (!base64Str || !base64Str.startsWith('data:image')) return base64Str;
    if (base64Str.length < 100000) return base64Str; // Already lightweight

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(base64Str);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(base64Str);
      img.src = base64Str;
    });
  };

  const handleSaveQuiz = async (): Promise<Quiz | null> => {
    const rawSelectedQuestions = questions.filter(q => q.isSelected);

    // Filter out blank placeholder cards (e.g. freshly added blank manual question cards)
    const selectedQuestions = rawSelectedQuestions.filter(q => {
      const hasText = !!(q.question && q.question.trim());
      const hasImage = !!(q.imageUrl && q.imageUrl.trim());
      const hasOptions = Array.isArray(q.options) && q.options.some(o => {
        const text = typeof o === 'object' && o !== null ? (o as any).text : o;
        return !!String(text || '').trim();
      });
      return hasText || hasImage || hasOptions;
    });

    if (selectedQuestions.length === 0) {
      toast.error('Please enter question text or select at least one non-empty question');
      return null;
    }

    if (selectedQuestions.length < rawSelectedQuestions.length) {
      const skippedCount = rawSelectedQuestions.length - selectedQuestions.length;
      toast.info(`Skipped ${skippedCount} empty question placeholder(s)`);
    }

    if (!quizTitle.trim()) {
      toast.error('Please enter a quiz title');
      return null;
    }

    setSaving(true);
    try {
      const normalizedQuestions: NormalizedQuestion[] = await Promise.all(
        selectedQuestions.map(async (q: Question, index: number) => {
          let questionText = q.question?.trim();
          if (!questionText) {
            questionText = q.imageUrl ? `Question ${index + 1} (Refer to figure)` : `Question ${index + 1}`;
          }

          let options: string[] = [];
          if (q.options && Array.isArray(q.options)) {
            options = q.options.map(o => String(typeof o === 'object' && o !== null ? (o as any).text : o).trim()).filter(o => o !== '');
          }

          let finalAnswer = '';
          if ('correctAnswer' in q && q.correctAnswer) {
            finalAnswer = String(typeof q.correctAnswer === 'object' && q.correctAnswer !== null ? (q.correctAnswer as any).text : q.correctAnswer).trim();
          } else if ('answer' in q && q.answer) {
            finalAnswer = String(typeof q.answer === 'object' && q.answer !== null ? (q.answer as any).text : q.answer).trim();
          }
          if (!finalAnswer && options.length > 0) {
            finalAnswer = options[0];
          }

          let qType: 'mcq' | 'short-answer' | 'mixed' = (q.type as any) || 'mcq';
          if (qType === 'mcq' && options.length === 0) {
            qType = 'short-answer';
          }

          let optimizedImageUrl = q.imageUrl || '';
          if (optimizedImageUrl && optimizedImageUrl.startsWith('data:image')) {
            optimizedImageUrl = await optimizeBase64Image(optimizedImageUrl);
          }

          const parsedTimeLimit =
            q.timeLimit !== undefined && q.timeLimit !== null && String(q.timeLimit).trim() !== ''
              ? Math.round(Number(q.timeLimit))
              : null;
          const validTimeLimit =
            parsedTimeLimit !== null && Number.isFinite(parsedTimeLimit) && parsedTimeLimit > 0
              ? Math.max(5, parsedTimeLimit)
              : null;

          return {
            id: q.id || `q_${index}`,
            question: questionText,
            options,
            answer: finalAnswer,
            explanation: q.explanation || '',
            marks: 1,
            type: qType,
            difficulty: (q as any).difficulty || 'medium',
            imageUrl: optimizedImageUrl,
            timeLimit: validTimeLimit
          };
        })
      );

      const safeDuration = Math.max(1, parseInt(quizDuration) || 30);
      const safePerQuestionDuration = Math.max(5, parseInt(perQuestionDuration) || 60);
      const totalPerQuestionSeconds = normalizedQuestions.reduce(
        (sum, q) => sum + (q.timeLimit && q.timeLimit > 0 ? q.timeLimit : safePerQuestionDuration),
        0
      );
      const effectiveDuration =
        timerMode === 'per-question'
          ? Math.max(1, Math.ceil(totalPerQuestionSeconds / 60))
          : safeDuration;

      const quizData = {
        title: quizTitle.trim(),
        description: quizDescription.trim() || `Quiz with ${normalizedQuestions.length} items`,
        questions: normalizedQuestions,
        questionCount: normalizedQuestions.length,
        totalMarks: normalizedQuestions.reduce((sum, q) => sum + (q.marks || 1), 0),
        duration: effectiveDuration,
        timerMode,
        perQuestionDuration: safePerQuestionDuration,
        difficulty,
        questionType,
        isScheduled,
        startDate: isScheduled ? startDate : null,
        startTime: isScheduled ? startTime : null,
        endDate: isScheduled ? endDate : null,
        endTime: isScheduled ? endTime : null,
        timezone: isScheduled ? timezone : 'Asia/Kolkata',
        isPublicLinkEnabled: true,
        publicRegistrationConfig: publicRegistrationConfig
      };

      let response;
      if (savedQuizId) {
        response = await quizAPI.update(savedQuizId, quizData);
      } else {
        response = await quizAPI.save(quizData);
      }

      const result = response.data;
      const quizId = result.quizId || result.quiz?._id;
      setSavedQuizId(quizId);
      toast.success('Quiz saved successfully');

      return {
        ...quizData,
        id: quizId,
        numQuestions: normalizedQuestions.length,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    } catch (error: any) {
      console.error('Save error:', error);
      const message = error.response?.data?.message || error.response?.data?.error || error.message || 'Failed to save quiz';
      toast.error(message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleOpenBookmarkDialog = () => {
    const selectedQuestions = questions.filter(q => q.isSelected);
    if (selectedQuestions.length === 0) {
      toast.error('Please select at least one question');
      return;
    }
    if (!quizTitle.trim()) {
      toast.error('Please enter a quiz title first to use as default');
      // allow opening anyway? User requested "ask name". 
      // Let's just set it to empty if empty.
    }
    setBookmarkName(quizTitle);
    setBookmarkDialogOpen(true);
  };

  const handleBookmarkQuiz = async () => {
    // If saving to a new folder, we need the name.
    if ((isNewFolder || selectedFolderId === 'new') && !bookmarkName.trim()) {
      toast.error('Please enter a name for the new folder');
      return;
    }

    const rawSelectedQuestions = questions.filter(q => q.isSelected);
    const selectedQuestions = rawSelectedQuestions.filter(q => {
      const hasText = !!(q.question && q.question.trim());
      const hasImage = !!(q.imageUrl && q.imageUrl.trim());
      const hasOptions = Array.isArray(q.options) && q.options.some(o => {
        const text = typeof o === 'object' && o !== null ? (o as any).text : o;
        return !!String(text || '').trim();
      });
      return hasText || hasImage || hasOptions;
    });

    if (selectedQuestions.length === 0) {
      toast.error('Please select at least one question to bookmark');
      return;
    }

    try {
      let finalFolderId = selectedFolderId;

      // Create new folder if needed
      if (selectedFolderId === 'new' || isNewFolder) {
        const folderRes = await foldersAPI.create({ name: bookmarkName });
        finalFolderId = folderRes.data?._id || folderRes.data?.folder?._id;

        if (!finalFolderId) throw new Error("Failed to create folder");
      }

      toast.info(`Saving ${selectedQuestions.length} questions to collection...`);

      // Save each question as an individual bookmark into the folder
      const savePromises = selectedQuestions.map(q =>
        bookmarksAPI.create({
          type: 'question',
          folderId: finalFolderId,
          question: q
        })
      );

      await Promise.all(savePromises);

      toast.success('Questions successfully archived!');
      setBookmarkDialogOpen(false);
      setBookmarkName('');
      setIsNewFolder(false);
      setSelectedFolderId('');
      fetchFolders();
    } catch (error) {
      console.error('Bookmark error:', error);
      toast.error('Failed to archive questions');
    }
  };

  const handleShareQuiz = async () => {
    if (selectedStudents.length === 0) {
      toast.error('Select target students first');
      return;
    }

    setIsSharing(true);
    try {
      let quizIdToShare = savedQuizId;
      if (!quizIdToShare) {
        const savedQuiz = await handleSaveQuiz();
        if (!savedQuiz) return;
        quizIdToShare = savedQuiz.id;
      }

      // map IDs to emails if selectedStudents contains IDs from StudentTable
      const studentEmails = selectedStudents
        .map(id => students.find(s => (s.id === id) || ((s as any)._id === id))?.email)
        .filter((email): email is string => !!email);

      if (studentEmails.length === 0) {
        toast.error('Could not resolve student emails');
        return;
      }

      const response = await quizAPI.share({
        quizId: quizIdToShare,
        studentEmails
      });

      if (response.data.warning) {
        toast.warning(response.data.warning, {
          description: response.data.failed?.[0]?.reason || 'Some students could not be processed'
        });
      }

      const emailQueued = response.data.emailQueued ?? 0;
      const totalShared = response.data.shared?.length ?? 0;
      if (totalShared > 0) {
        toast.success(`Quiz shared with ${totalShared} student(s)!`, {
          description: emailQueued > 0
            ? `📧 ${emailQueued} unique email link(s) queued — students will receive their personal quiz link`
            : 'Students added to quiz.'
        });
      }

      setShareDialogOpen(false);
      setSelectedStudents([]);
    } catch (error: any) {
      console.error('Sharing failed:', error);
      const message = error.response?.data?.message || 'Sharing failed';
      toast.error(message);
    } finally {
      setIsSharing(false);
    }
  };

  const handleSendWebLinks = async () => {
    if (selectedStudents.length === 0) {
      toast.error('Select target students first');
      return;
    }

    setIsSendingWebLinks(true);
    try {
      let quizIdToUse = savedQuizId;
      if (!quizIdToUse) {
        const savedQuiz = await handleSaveQuiz();
        if (!savedQuiz) return;
        quizIdToUse = savedQuiz.id;
      }

      const studentEmails = selectedStudents
        .map(id => students.find(s => (s.id === id) || ((s as any)._id === id))?.email)
        .filter((email): email is string => !!email);

      if (studentEmails.length === 0) {
        toast.error('Could not resolve student emails');
        return;
      }

      await quizAPI.sendWebLinks({ quizId: quizIdToUse, studentEmails });

      toast.success(`📧 iPhone/Web link queued for ${studentEmails.length} student(s)!`, {
        description: 'Each student will receive a personal quiz link via email'
      });
      setShareDialogOpen(false);
      setSelectedStudents([]);
    } catch (error: any) {
      console.error('Send web links failed:', error);
      toast.error(error.response?.data?.message || 'Failed to send web links');
    } finally {
      setIsSendingWebLinks(false);
    }
  };

  // 🌐 Public Open-Web Link Handlers
  const getPublicQuizUrl = (id?: string) => {
    const qId = id || savedQuizId;
    if (!qId) return '';
    const isDesktopOrCap = typeof window !== 'undefined' && (
      Boolean((window as any).desktopSecurity) || 
      window.location.pathname.endsWith('.html')
    );
    return isDesktopOrCap 
      ? `${window.location.origin}/#/q/${qId}`
      : `${window.location.origin}/q/${qId}`;
  };

  const handleCopyPublicLink = async (id?: string) => {
    let targetId = id || savedQuizId;
    if (!targetId) {
      const saved = await handleSaveQuiz();
      if (!saved) return;
      targetId = saved.id;
    }
    const link = getPublicQuizUrl(targetId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedPublicLink(true);
      setTimeout(() => setCopiedPublicLink(false), 3000);
      toast.success('🌐 Public Exam Link Copied!', {
        description: 'Share this link anywhere (WhatsApp, Classroom, Teams). Students can register & take the proctored exam in any browser without logging in.'
      });
    } catch (err) {
      toast.info(`Public Link: ${link}`);
    }
  };

  const handleSavePublicConfig = async () => {
    let targetId = savedQuizId;
    if (!targetId) {
      const saved = await handleSaveQuiz();
      if (!saved) return;
      targetId = saved.id;
    }
    setIsSavingPublicConfig(true);
    try {
      await publicQuizAPI.updatePublicConfig(targetId, {
        isPublicLinkEnabled: true,
        publicRegistrationConfig,
        timerMode,
        perQuestionDuration: Math.max(5, parseInt(perQuestionDuration) || 60)
      });
      toast.success('Registration Form settings saved successfully!');
    } catch (err: any) {
      console.error('Save config error:', err);
      toast.error(err.response?.data?.message || 'Failed to update registration form settings');
    } finally {
      setIsSavingPublicConfig(false);
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, scale: 0.95 },
    show: { opacity: 1, scale: 1, transition: { type: 'spring' as const, stiffness: 200 } }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-4 md:p-6 lg:p-8 space-y-8 md:space-y-10 max-w-7xl mx-auto"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-primary font-bold uppercase tracking-[0.2em] text-xs">
            <Sparkles className="w-4 h-4" />
            Quiz Creator
          </div>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-black tracking-tighter">
            Create <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">New Quiz</span>
          </h1>
          <p className="text-muted-foreground text-lg font-medium max-w-3xl">
            Create quizzes for your classes manually or automatically using AI from your syllabus and textbooks.
          </p>
        </div>

        {/* 🌐 Quick Helper Banner for Public Links */}
        <div className="bg-gradient-to-r from-indigo-50 via-purple-50 to-indigo-50 border border-indigo-200/80 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Globe className="w-5 h-5 text-indigo-100" />
            </div>
            <div>
              <p className="text-xs font-black uppercase text-indigo-950 flex items-center gap-2">
                <span>Dedicated Public Web Quiz Creator Available</span>
                <Badge className="bg-indigo-600 text-white text-[9px] font-bold">New Page</Badge>
              </p>
              <p className="text-xs text-indigo-800 font-medium mt-0.5">
                Create open browser exam links from bookmarks or scratch, customize student registration text boxes, and share public links directly.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Button
              type="button"
              onClick={() => navigate('/public-quiz-creator')}
              className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm gap-1.5"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Public Web Quiz Page</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/bookmarks')}
              className="h-9 px-3.5 border-indigo-200 text-indigo-700 hover:bg-indigo-100/60 font-bold text-xs rounded-xl"
            >
              Question Bank
            </Button>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          {/* Module Content */}
          <motion.div variants={itemVariants}>
            <Card className="shadow-elevated border-sidebar-border/50 overflow-hidden relative group backdrop-blur-sm bg-card/95">
              <div className="absolute top-0 left-0 w-1 h-full bg-primary/20 group-hover:bg-primary transition-colors" />
              <CardHeader className="pb-4">
                <CardTitle className="text-xl font-bold flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  Study Material & Textbooks
                </CardTitle>
                <CardDescription>Upload reference textbooks or paste lecture notes.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div
                  className="relative group/upload"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const files = e.dataTransfer.files;
                    if (files.length > 0) {
                      const event = { target: { files } } as any;
                      handleFileUpload(event);
                    }
                  }}
                >
                  <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl cursor-pointer bg-slate-50/70 hover:bg-slate-100/70 transition-all group-hover:border-primary/70">
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover/upload:scale-110 transition-transform">
                        <Upload className="w-6 h-6 text-primary" />
                      </div>
                      <p className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">
                        Upload Textbook or Notes
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold mt-2">
                        PDF, DOCX, TXT, or Markdown supported
                      </p>
                    </div>
                    <input type="file" className="hidden" multiple accept=".pdf,.txt,.md,.doc,.docx" onChange={handleFileUpload} />
                  </label>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900">
                  <div className="flex items-center gap-2 text-xs text-indigo-900 dark:text-indigo-200">
                    <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Already have questions written in a Word doc or Excel sheet?</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsImportModalOpen(true)}
                    className="h-7 text-xs font-bold text-indigo-700 hover:text-indigo-950 hover:bg-indigo-100/60 p-2 gap-1"
                  >
                    <span>Import Questions</span> &rarr;
                  </Button>
                </div>

                <AnimatePresence>
                  {uploadedFiles.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex flex-wrap gap-2"
                    >
                      {uploadedFiles.map(file => {
                        const isPdf = file.rawFile && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'));
                        return (
                          <Badge key={file.id} variant="secondary" className="pl-3 pr-1 py-1.5 rounded-lg border-slate-300 bg-white text-slate-800 flex items-center gap-1.5 shadow-xs">
                            <span className="text-xs font-bold mr-1 truncate max-w-[140px]">{file.name}</span>
                            {isPdf && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setSelectedSnipPdf(file.rawFile || null);
                                  setIsSnipModalOpen(true);
                                }}
                                className="h-6 px-2 text-[10px] font-bold text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900 rounded-md gap-1"
                                title="Snip or crop diagrams from this PDF"
                              >
                                <Scissors className="w-3 h-3" /> Snip Figures
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" className="h-5 w-5 hover:bg-destructive/10 hover:text-destructive" onClick={() => removeFile(file.id)}>
                              <X className="w-3 h-3" />
                            </Button>
                          </Badge>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">Paste Notes or Syllabus Text</Label>
                  <Textarea
                    value={moduleText}
                    onChange={(e) => setModuleText(e.target.value)}
                    placeholder="Paste textbook excerpts, syllabus topics, or lecture notes here..."
                    className="min-h-[160px] bg-slate-50 border-2 border-slate-300 hover:border-slate-400 focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/20 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 font-medium resize-none shadow-sm transition-all"
                  />
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* AI Settings */}
          <motion.div variants={itemVariants}>
            <Card className="shadow-elevated border-sidebar-border/50 overflow-hidden relative group backdrop-blur-sm bg-card/95">
              <div className="absolute top-0 left-0 w-1 h-full bg-secondary/20 group-hover:bg-secondary transition-colors" />
              <CardHeader className="pb-4">
                <CardTitle className="text-xl font-bold flex items-center gap-2">
                  <Zap className="w-5 h-5 text-secondary" />
                  Quiz Settings
                </CardTitle>
                <CardDescription>Configure questions count, difficulty, and duration.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-8">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <div className="space-y-3">
                    <Label className="text-[11px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-300">Questions Count</Label>
                    <Input
                      type="number"
                      min="1"
                      max="50"
                      value={numQuestions}
                      onChange={(e) => {
                        if (e.target.value === '' || Number(e.target.value) >= 0) {
                          setNumQuestions(e.target.value);
                        }
                      }}
                      className="bg-slate-50 border-2 border-slate-300 hover:border-slate-400 text-slate-900 dark:text-slate-100 h-11 font-black focus:bg-white focus:border-secondary focus:ring-4 focus:ring-secondary/20 transition-all shadow-sm"
                    />
                  </div>
                  <div className="space-y-3">
                    <Label className="text-[11px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-300">Difficulty</Label>
                    <Select value={difficulty} onValueChange={(v: any) => setDifficulty(v)}>
                      <SelectTrigger className="bg-slate-50 border-2 border-slate-300 hover:border-slate-400 text-slate-900 dark:text-slate-100 h-11 font-black focus:bg-white focus:border-secondary focus:ring-4 focus:ring-secondary/20 transition-all shadow-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {['easy', 'medium', 'hard', 'mixed'].map(d => (
                          <SelectItem key={d} value={d} className="font-bold uppercase text-[10px]">{d}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-3">
                    <Label className="text-[11px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-300">Question Type</Label>
                    <Select value={questionType} onValueChange={(v: any) => setQuestionType(v)}>
                      <SelectTrigger className="bg-slate-50 border-2 border-slate-300 hover:border-slate-400 text-slate-900 dark:text-slate-100 h-11 font-black focus:bg-white focus:border-secondary focus:ring-4 focus:ring-secondary/20 transition-all shadow-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {['mcq', 'short-answer', 'mixed'].map(t => (
                          <SelectItem key={t} value={t} className="font-bold uppercase text-[10px]">{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Timer Mode Control */}
                <div className="p-4 bg-indigo-50/50 dark:bg-indigo-950/20 border-2 border-indigo-200/80 dark:border-indigo-900 rounded-2xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-600 flex items-center justify-center shrink-0">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">Quiz Timer Mode</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                          {timerMode === 'per-question'
                            ? 'Set a default timer below, or customize each question individually in Questions Preview.'
                            : 'Single countdown shared across the whole quiz.'}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-indigo-200 dark:border-indigo-800 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setTimerMode('overall');
                          setSavedQuizId(null);
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                          timerMode === 'overall'
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800"
                        )}
                      >
                        Overall Quiz
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTimerMode('per-question');
                          setSavedQuizId(null);
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                          timerMode === 'per-question'
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800"
                        )}
                      >
                        Per Question
                      </button>
                    </div>
                  </div>

                  {timerMode === 'overall' ? (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex items-center gap-2">
                        <Label className="text-[11px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          Duration (Minutes)
                        </Label>
                        <Input
                          type="number"
                          min="1"
                          value={quizDuration}
                          onChange={(e) => {
                            if (e.target.value === '' || Number(e.target.value) >= 0) {
                              setQuizDuration(e.target.value);
                              setSavedQuizId(null);
                            }
                          }}
                          placeholder="30"
                          className="w-24 bg-white border-2 border-indigo-200 text-slate-900 dark:text-slate-100 dark:bg-slate-900 h-10 font-black"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '15m', value: '15' },
                          { label: '30m', value: '30' },
                          { label: '45m', value: '45' },
                          { label: '1 hr', value: '60' },
                          { label: '1.5 hr', value: '90' },
                          { label: '2 hr', value: '120' }
                        ].map((preset) => (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => {
                              setQuizDuration(preset.value);
                              setSavedQuizId(null);
                            }}
                            className={cn(
                              "px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border",
                              quizDuration === preset.value
                                ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100/60"
                            )}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex items-center gap-2">
                        <Label className="text-[11px] font-black uppercase tracking-widest text-indigo-800 dark:text-indigo-200 whitespace-nowrap">
                          Default (Seconds)
                        </Label>
                        <Input
                          type="number"
                          min="5"
                          step="5"
                          value={perQuestionDuration}
                          onChange={(e) => {
                            if (e.target.value === '' || Number(e.target.value) >= 0) {
                              setPerQuestionDuration(e.target.value);
                              setSavedQuizId(null);
                            }
                          }}
                          placeholder="60"
                          className="w-24 bg-white border-2 border-indigo-200 text-slate-900 dark:text-slate-100 dark:bg-slate-900 h-10 font-black"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '30s', value: '30' },
                          { label: '45s', value: '45' },
                          { label: '60s', value: '60' },
                          { label: '90s', value: '90' },
                          { label: '2m', value: '120' },
                          { label: '3m', value: '180' }
                        ].map((preset) => (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => {
                              setPerQuestionDuration(preset.value);
                              setSavedQuizId(null);
                            }}
                            className={cn(
                              "px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border",
                              perQuestionDuration === preset.value
                                ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100/60"
                            )}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/60 border-2 border-slate-200 dark:border-slate-700 rounded-2xl">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 flex items-center justify-center shrink-0">
                      <Workflow className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">Include Diagram & Figure Questions</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">Generates questions referencing figures in your uploaded PDF.</p>
                    </div>
                  </div>
                  <Switch
                    checked={isVisualMode}
                    onCheckedChange={setIsVisualMode}
                  />
                </div>

                <div className="space-y-4">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">Additional Instructions (Optional)</Label>
                  <Textarea
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder="e.g. 'Focus on Chapter 3 topics' or 'Include practical calculation questions'..."
                    className="min-h-[80px] bg-slate-50 border-2 border-slate-300 hover:border-slate-400 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 font-medium focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/20 italic shadow-sm transition-all"
                  />
                </div>

                <Button
                  onClick={() => handleGenerateQuestions()}
                  disabled={generating}
                  className="w-full h-14 gradient-primary shadow-glow hover:scale-[1.01] active:scale-[0.99] transition-all font-black uppercase tracking-[0.1em]"
                >
                  {generating ? (
                    <span className="flex items-center gap-3">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      Generating Questions with AI...
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      Generate Questions with AI <ChevronRight className="w-4 h-4" />
                    </span>
                  )}
                </Button>

                <div className="relative py-4">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-sidebar-border/50" />
                  </div>
                  <div className="relative flex justify-center text-[10px] font-black uppercase tracking-widest text-muted-foreground/40 bg-card px-4">
                    Or Add Questions Manually / Import From File
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Button
                    variant="outline"
                    onClick={handleAddManualQuestion}
                    className="h-14 border-sidebar-border/50 hover:bg-muted/30 font-black uppercase tracking-wider transition-all text-xs"
                  >
                    <PlusCircle className="w-5 h-5 mr-2 text-primary shrink-0" />
                    Add Manually
                  </Button>

                  <Button
                    variant="outline"
                    onClick={() => setIsImportModalOpen(true)}
                    className="h-14 border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 hover:bg-indigo-100/60 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300 font-black uppercase tracking-wider transition-all text-xs"
                  >
                    <FileSpreadsheet className="w-5 h-5 mr-2 text-indigo-600 shrink-0" />
                    Import Document / Sheet
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        <div className="lg:col-span-1">
          <motion.div variants={itemVariants} className="h-full">
            <AIChatInterface onPromptSubmit={handleGenerateQuestions} isGenerating={generating} />
          </motion.div>
        </div>
      </div>

      <AnimatePresence>
        {questions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            className="space-y-10"
          >
            <Card className="shadow-elevated border-sidebar-border/50 backdrop-blur-sm bg-card/95">
              <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/20 pb-4 px-8">
                <div className="space-y-1">
                  <CardTitle className="text-2xl font-black italic tracking-tighter uppercase">Questions Preview</CardTitle>
                  <CardDescription className="font-bold flex flex-wrap items-center gap-2">
                    <Target className="w-4 h-4 text-primary" />
                    <span>{questions.filter(q => q.isSelected).length} questions selected for this quiz</span>
                    {timerMode === 'per-question' && (() => {
                      const defaultSec = Math.max(5, parseInt(perQuestionDuration) || 60);
                      const totalSec = questions
                        .filter(q => q.isSelected)
                        .reduce((sum, q) => sum + (q.timeLimit && q.timeLimit > 0 ? Math.max(5, q.timeLimit) : defaultSec), 0);
                      const mins = Math.floor(totalSec / 60);
                      const secs = totalSec % 60;
                      const customCount = questions.filter(q => q.isSelected && q.timeLimit && q.timeLimit > 0).length;
                      return (
                        <Badge variant="outline" className="border-indigo-300 bg-indigo-50 text-indigo-700 text-[10px] font-black gap-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            Total: {mins > 0 ? `${mins}m ` : ''}{secs}s
                            {customCount > 0 ? ` (${customCount} custom)` : ` (${defaultSec}s each)`}
                          </span>
                        </Badge>
                      );
                    })()}
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={handleExportJSON} className="font-bold uppercase text-[10px] tracking-widest h-9 px-4 border-sidebar-border shadow-sm">
                    <Download className="w-3.5 h-3.5 mr-2" /> Export
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => {
                    const allSelected = questions.every(q => q.isSelected);
                    setQuestions(questions.map(q => ({ ...q, isSelected: !allSelected })));
                  }} className="font-bold uppercase text-[10px] tracking-widest h-9 px-4 border-sidebar-border shadow-sm">
                    {questions.every(q => q.isSelected) ? '/ Deselect All' : '/ Select All'}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-8 space-y-8">
                {(() => {
                  const latestPdfFile = uploadedFiles.find(f => f.rawFile && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')))?.rawFile || null;
                  return questions.map((q, idx) => (
                    <motion.div
                      key={q.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.05 }}
                    >
                      <QuestionEditor
                        question={q}
                        index={idx}
                        uploadedPdfFile={latestPdfFile}
                        timerMode={timerMode}
                        defaultTimeLimit={Math.max(5, parseInt(perQuestionDuration) || 60)}
                        onEnablePerQuestionTimer={() => {
                          setTimerMode('per-question');
                          setSavedQuizId(null);
                        }}
                        onUpdate={handleUpdateQuestion}
                        onDelete={handleDeleteQuestion}
                        onToggleBookmark={handleToggleBookmark}
                        onToggleSelect={handleToggleSelect}
                      />
                    </motion.div>
                  ));
                })()}
              </CardContent>
            </Card>

            <Card className="bg-primary text-white shadow-glow border-none overflow-hidden relative group backdrop-blur-none">
              <div className="absolute inset-0 bg-gradient-to-r from-primary via-secondary to-primary opacity-50 group-hover:scale-110 transition-transform duration-700" />
              <CardContent className="p-10 relative z-10">
                <div className="flex flex-col lg:flex-row items-center justify-between gap-10">
                  <div className="flex-1 space-y-6 w-full">
                    <div className="space-y-2">
                      <h3 className="text-4xl font-black tracking-tighter uppercase italic">Publish Quiz to Students</h3>
                      <p className="text-white/70 font-medium">Set the quiz title and schedule before publishing to your students.</p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-3">
                        <Label className="text-[11px] font-black uppercase text-white tracking-widest">Quiz Title</Label>
                        <Input
                          value={quizTitle}
                          onChange={(e) => setQuizTitle(e.target.value)}
                          placeholder="e.g. Unit 1 Midterm Quiz"
                          className="bg-white text-slate-900 placeholder:text-slate-500 h-12 font-bold focus:bg-white border-2 border-white/90 shadow-md"
                        />
                      </div>
                      <div className="space-y-3">
                        <Label className="text-[11px] font-black uppercase text-white tracking-widest">Quiz Description (Optional)</Label>
                        <Input
                          value={quizDescription}
                          onChange={(e) => setQuizDescription(e.target.value)}
                          placeholder="e.g. Covers Chapters 1 to 3..."
                          className="bg-white text-slate-900 placeholder:text-slate-500 h-12 font-bold focus:bg-white border-2 border-white/90 shadow-md"
                        />
                      </div>
                      <div className="space-y-3">
                        <Label className="text-[11px] font-black uppercase text-white tracking-widest flex items-center justify-between">
                          <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> {timerMode === 'per-question' ? 'Seconds Per Question' : 'Duration (Minutes)'}</span>
                          {timerMode === 'overall' && parseInt(quizDuration) >= 60 && (
                            <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">
                              {Math.floor(parseInt(quizDuration) / 60)}h {parseInt(quizDuration) % 60 > 0 ? `${parseInt(quizDuration) % 60}m` : ''}
                            </span>
                          )}
                        </Label>
                        <div className="grid grid-cols-2 gap-1.5 bg-white/15 p-1 rounded-xl border border-white/25">
                          <button
                            type="button"
                            onClick={() => {
                              setTimerMode('overall');
                              setSavedQuizId(null);
                            }}
                            className={cn(
                              "py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                              timerMode === 'overall'
                                ? "bg-white text-primary shadow-sm"
                                : "text-white hover:bg-white/15"
                            )}
                          >
                            Overall Quiz
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTimerMode('per-question');
                              setSavedQuizId(null);
                            }}
                            className={cn(
                              "py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                              timerMode === 'per-question'
                                ? "bg-white text-primary shadow-sm"
                                : "text-white hover:bg-white/15"
                            )}
                          >
                            Per Question
                          </button>
                        </div>
                        {timerMode === 'overall' ? (
                          <>
                            <Input
                              type="number"
                              min="1"
                              value={quizDuration}
                              onChange={(e) => {
                                if (e.target.value === '' || Number(e.target.value) >= 0) {
                                  setQuizDuration(e.target.value);
                                  setSavedQuizId(null);
                                }
                              }}
                              placeholder="30"
                              className="bg-white text-slate-900 placeholder:text-slate-500 h-11 font-bold focus:bg-white border-2 border-white/90 shadow-md"
                            />
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {[
                                { label: '15m', value: '15' },
                                { label: '30m', value: '30' },
                                { label: '45m', value: '45' },
                                { label: '1 hr', value: '60' },
                                { label: '1.5 hr', value: '90' },
                                { label: '2 hr', value: '120' }
                              ].map((preset) => (
                                <button
                                  key={preset.value}
                                  type="button"
                                  onClick={() => {
                                    setQuizDuration(preset.value);
                                    setSavedQuizId(null);
                                  }}
                                  className={cn(
                                    "px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border",
                                    quizDuration === preset.value
                                      ? "bg-white text-primary border-white shadow-sm"
                                      : "bg-white/15 text-white border-white/30 hover:bg-white/25"
                                  )}
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </>
                        ) : (
                          <>
                            <Input
                              type="number"
                              min="5"
                              step="5"
                              value={perQuestionDuration}
                              onChange={(e) => {
                                if (e.target.value === '' || Number(e.target.value) >= 0) {
                                  setPerQuestionDuration(e.target.value);
                                  setSavedQuizId(null);
                                }
                              }}
                              placeholder="60"
                              className="bg-white text-slate-900 placeholder:text-slate-500 h-11 font-bold focus:bg-white border-2 border-white/90 shadow-md"
                            />
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {[
                                { label: '30s', value: '30' },
                                { label: '45s', value: '45' },
                                { label: '60s', value: '60' },
                                { label: '90s', value: '90' },
                                { label: '2m', value: '120' },
                                { label: '3m', value: '180' }
                              ].map((preset) => (
                                <button
                                  key={preset.value}
                                  type="button"
                                  onClick={() => {
                                    setPerQuestionDuration(preset.value);
                                    setSavedQuizId(null);
                                  }}
                                  className={cn(
                                    "px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border",
                                    perQuestionDuration === preset.value
                                      ? "bg-white text-primary border-white shadow-sm"
                                      : "bg-white/15 text-white border-white/30 hover:bg-white/25"
                                  )}
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                            <p className="text-[10px] font-bold text-white/85">
                              Default for questions without a custom timer • Edit each card above • Auto-advances • No back button
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="space-y-6 pt-4 border-t border-white/20">
                      <div className="flex items-center justify-between">
                        <div className="space-y-1">
                          <Label className="text-sm font-black uppercase text-white tracking-widest flex items-center gap-2">
                            <CalendarClock className="w-4 h-4" /> Schedule Quiz Time (Optional)
                          </Label>
                          <p className="text-white/80 text-[11px] font-bold uppercase">Set start and end date/time for students.</p>
                        </div>
                        <Switch
                          checked={isScheduled}
                          onCheckedChange={setIsScheduled}
                          className="data-[state=checked]:bg-white data-[state=unchecked]:bg-white/30"
                        />
                      </div>

                      <AnimatePresence>
                        {isScheduled && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4"
                          >
                            <div className="space-y-4">
                              <Label className="text-[11px] font-black uppercase text-white tracking-widest">Start Window</Label>
                              <div className="grid grid-cols-2 gap-4">
                                <Input
                                  type="date"
                                  value={startDate}
                                  onChange={(e) => setStartDate(e.target.value)}
                                  className="bg-white text-slate-900 h-12 font-bold border-2 border-white/90 shadow-md cursor-pointer"
                                />
                                <Input
                                  type="time"
                                  value={startTime}
                                  onChange={(e) => setStartTime(e.target.value)}
                                  className="bg-white text-slate-900 h-12 font-bold border-2 border-white/90 shadow-md cursor-pointer"
                                />
                              </div>
                            </div>
                            <div className="space-y-4">
                              <Label className="text-[11px] font-black uppercase text-white tracking-widest">End Window</Label>
                              <div className="grid grid-cols-2 gap-4">
                                <Input
                                  type="date"
                                  value={endDate}
                                  onChange={(e) => setEndDate(e.target.value)}
                                  className="bg-white text-slate-900 h-12 font-bold border-2 border-white/90 shadow-md cursor-pointer"
                                />
                                <Input
                                  type="time"
                                  value={endTime}
                                  onChange={(e) => setEndTime(e.target.value)}
                                  className="bg-white text-slate-900 h-12 font-bold border-2 border-white/90 shadow-md cursor-pointer"
                                />
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                  <div className="flex flex-col gap-4 w-full lg:w-auto">
                    <Button
                      onClick={handleSaveQuiz}
                      disabled={saving}
                      className="bg-white text-primary hover:bg-white/90 h-14 px-10 font-bold uppercase tracking-widest shadow-xl active:scale-95 transition-all text-sm"
                    >
                      <Save className="w-5 h-5 mr-3" />
                      {saving ? 'Saving...' : 'Finalize & Save'}
                    </Button>

                    <Button
                      onClick={handleOpenBookmarkDialog}
                      variant="outline"
                      className="bg-white/5 text-secondary hover:bg-white/10 h-14 px-10 font-bold uppercase tracking-widest backdrop-blur-sm border border-secondary/20 active:scale-95 transition-all text-sm"
                    >
                      <Bookmark className="w-5 h-5 mr-3" />
                      Bookmark
                    </Button>

                    <Dialog open={bookmarkDialogOpen} onOpenChange={setBookmarkDialogOpen}>
                      <DialogContent className="bg-background border-border shadow-2xl border-2">
                        <DialogHeader>
                          <DialogTitle className="text-2xl font-black uppercase italic tracking-tighter text-foreground">Archive to Collection</DialogTitle>
                          <DialogDescription className="font-bold text-[10px] mt-2 uppercase tracking-widest text-muted-foreground">Save these questions into a folder.</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-6 py-4">

                          <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Select Destination</Label>
                            <div className="flex gap-2">
                              <Select
                                value={selectedFolderId}
                                onValueChange={(v: string) => {
                                  setSelectedFolderId(v);
                                  if (v === 'new') setIsNewFolder(true);
                                  else setIsNewFolder(false);
                                }}
                              >
                                <SelectTrigger className="h-12 font-bold rounded-xl flex-1">
                                  <SelectValue placeholder="Choose Folder" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="new" className="font-bold border-b text-primary">+ Create New Folder</SelectItem>
                                  {folders.map(f => (
                                    <SelectItem key={f._id} value={f._id} className="font-bold">{f.name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          {(isNewFolder || selectedFolderId === 'new') && (
                            <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">New Folder Name</Label>
                              <Input
                                value={bookmarkName}
                                onChange={(e) => setBookmarkName(e.target.value)}
                                placeholder="e.g. Unit 1 Quiz Questions"
                                className="h-14 font-bold rounded-xl"
                                autoFocus
                              />
                            </div>
                          )}

                          <div className="flex gap-4 pt-2">
                            <Button variant="ghost" onClick={() => setBookmarkDialogOpen(false)} className="flex-1 h-12 font-black uppercase text-[10px] tracking-widest">Cancel</Button>
                            <Button onClick={handleBookmarkQuiz} className="flex-1 h-12 gradient-primary font-black uppercase tracking-widest shadow-glow">
                              Save to Folder
                            </Button>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>

                    {/* 🌐 DIRECT 1-CLICK PUBLIC LINK BUTTON */}
                    <Button
                      type="button"
                      onClick={() => handleCopyPublicLink()}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white h-14 px-7 font-bold uppercase tracking-wider rounded-xl shadow-lg shadow-indigo-600/30 active:scale-95 transition-all text-xs flex items-center gap-2"
                      title="Generate and copy student public web link immediately"
                    >
                      <Globe className="w-4 h-4 text-indigo-200" />
                      <span>{copiedPublicLink ? '✓ Link Copied!' : 'Copy Public Web Link'}</span>
                    </Button>

                    {/* ⚙️ DEDICATED FORM STUDIO LINK */}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={async () => {
                        let targetId = savedQuizId;
                        if (!targetId) {
                          const saved = await handleSaveQuiz();
                          if (!saved) return;
                          targetId = saved.id;
                        }
                        navigate(`/quiz/${targetId}/public-link`);
                      }}
                      className="border-indigo-300 text-indigo-700 bg-white hover:bg-indigo-50 h-14 px-6 font-bold uppercase tracking-wider rounded-xl text-xs flex items-center gap-2 shadow-sm"
                      title="Open dedicated page to edit student entry form text boxes"
                    >
                      <Settings className="w-4 h-4 text-indigo-600" />
                      <span>Edit Student Entry Form</span>
                    </Button>

                    <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
                      <DialogTrigger asChild>
                        <Button variant="secondary" className="bg-black/20 text-white hover:bg-black/30 h-14 px-10 font-bold uppercase tracking-widest backdrop-blur-sm border border-white/10 active:scale-95 transition-all text-sm">
                          <Share2 className="w-5 h-5 mr-3" />
                          Share & Distribution
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-4xl max-h-[92vh] overflow-hidden flex flex-col p-0 bg-background border-sidebar-border shadow-2xl rounded-3xl">
                        <DialogHeader className="p-6 sm:p-8 bg-muted/40 border-b">
                          <DialogTitle className="text-2xl sm:text-3xl font-black tracking-tighter uppercase italic flex items-center gap-3 text-foreground">
                            <Target className="w-7 h-7 text-primary" />
                            Assessment Distribution
                          </DialogTitle>
                          <DialogDescription className="font-bold text-[10px] mt-1.5 uppercase tracking-widest text-foreground/80">
                            Distribute via open public proctored link or targeted student cohorts.
                          </DialogDescription>
                        </DialogHeader>

                        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-muted/5">
                          <Tabs value={shareActiveTab} onValueChange={(val: any) => setShareActiveTab(val)} className="w-full space-y-4">
                            <TabsList className="grid grid-cols-2 bg-muted p-1 rounded-xl h-12 w-full">
                              <TabsTrigger value="public" className="font-bold text-xs rounded-lg gap-2">
                                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                                <span>Public Web Link (Google Forms Mode)</span>
                              </TabsTrigger>
                              <TabsTrigger value="cohorts" className="font-bold text-xs rounded-lg gap-2">
                                <Smartphone className="w-3.5 h-3.5 text-primary" />
                                <span>Enrolled Cohorts (Android / Email)</span>
                              </TabsTrigger>
                            </TabsList>

                            {/* TAB 1: PUBLIC PROCTORED WEB LINK */}
                            <TabsContent value="public" className="space-y-6 pt-2">
                              {/* Shareable Link Banner */}
                              <div className="p-5 rounded-2xl bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-200/80 shadow-xs space-y-3">
                                <div>
                                  <p className="text-xs font-black text-indigo-950 uppercase tracking-wider flex items-center gap-2">
                                    <Globe className="w-4 h-4 text-indigo-600" />
                                    Open Proctored Link (No Login Required)
                                  </p>
                                  <p className="text-xs text-indigo-700 font-medium mt-1 leading-relaxed">
                                    Students can open this link on any desktop, laptop, or mobile browser. They will fill out their name, roll number, and class before taking the proctored exam.
                                  </p>
                                </div>

                                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                  <Input
                                    readOnly
                                    value={getPublicQuizUrl() || 'Please save quiz first to generate link'}
                                    className="h-11 bg-white border-indigo-200 font-mono text-xs font-bold text-slate-800"
                                  />
                                  <Button
                                    type="button"
                                    onClick={() => handleCopyPublicLink()}
                                    className="h-11 px-5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5 shrink-0"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>{copiedPublicLink ? 'Copied!' : 'Copy Link'}</span>
                                  </Button>
                                  {savedQuizId && (
                                    <>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => window.open(getPublicQuizUrl(), '_blank')}
                                        className="h-11 px-4 border-indigo-200 text-indigo-700 hover:bg-indigo-100/60 font-bold text-xs gap-1.5 shrink-0"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                        <span>Test Link</span>
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => {
                                          setShareDialogOpen(false);
                                          navigate(`/quiz/${savedQuizId}/public-link`);
                                        }}
                                        className="h-11 px-4 border-indigo-200 text-indigo-700 hover:bg-indigo-100/60 font-bold text-xs gap-1.5 shrink-0"
                                        title="Open full dedicated page to customize form fields & see real-time preview"
                                      >
                                        <Settings className="w-3.5 h-3.5" />
                                        <span>Open Form Studio</span>
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Student Registration Form Settings */}
                              <div className="p-5 rounded-2xl bg-white border border-sidebar-border shadow-xs space-y-4">
                                <div className="border-b pb-3 flex items-center justify-between">
                                  <div>
                                    <h3 className="text-sm font-black text-foreground flex items-center gap-2">
                                      <Settings className="w-4 h-4 text-primary" />
                                      Student Entry Form Customizer
                                    </h3>
                                    <p className="text-[11px] text-muted-foreground font-medium">
                                      Configure which details students must enter before the exam starts.
                                    </p>
                                  </div>
                                  <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold">
                                    Form Controls
                                  </Badge>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                  {/* Roll No Required */}
                                  <div className="p-3.5 rounded-xl border border-muted bg-muted/20 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-xs font-bold text-foreground">Require Roll No / USN</Label>
                                      <Switch
                                        checked={publicRegistrationConfig.requireRollNo}
                                        onCheckedChange={(checked) => setPublicRegistrationConfig(prev => ({ ...prev, requireRollNo: checked }))}
                                      />
                                    </div>
                                    <Input
                                      value={publicRegistrationConfig.rollNoLabel}
                                      onChange={(e) => setPublicRegistrationConfig(prev => ({ ...prev, rollNoLabel: e.target.value }))}
                                      placeholder="Field Label (e.g. Roll Number / USN)"
                                      className="h-9 text-xs font-medium"
                                    />
                                  </div>

                                  {/* Academic Level Required */}
                                  <div className="p-3.5 rounded-xl border border-muted bg-muted/20 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-xs font-bold text-foreground">Require Academic Level (PUC/School/Degree)</Label>
                                      <Switch
                                        checked={publicRegistrationConfig.requireAcademicLevel}
                                        onCheckedChange={(checked) => setPublicRegistrationConfig(prev => ({ ...prev, requireAcademicLevel: checked }))}
                                      />
                                    </div>
                                    <Input
                                      value={publicRegistrationConfig.academicLevelLabel}
                                      onChange={(e) => setPublicRegistrationConfig(prev => ({ ...prev, academicLevelLabel: e.target.value }))}
                                      placeholder="Field Label (e.g. Class / Year)"
                                      className="h-9 text-xs font-medium"
                                    />
                                  </div>

                                  {/* Branch / Stream Required */}
                                  <div className="p-3.5 rounded-xl border border-muted bg-muted/20 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-xs font-bold text-foreground">Require Stream / Branch</Label>
                                      <Switch
                                        checked={publicRegistrationConfig.requireBranch}
                                        onCheckedChange={(checked) => setPublicRegistrationConfig(prev => ({ ...prev, requireBranch: checked }))}
                                      />
                                    </div>
                                    <Input
                                      value={publicRegistrationConfig.branchLabel}
                                      onChange={(e) => setPublicRegistrationConfig(prev => ({ ...prev, branchLabel: e.target.value }))}
                                      placeholder="Field Label (e.g. Stream / Department)"
                                      className="h-9 text-xs font-medium"
                                    />
                                  </div>

                                  {/* Section Required */}
                                  <div className="p-3.5 rounded-xl border border-muted bg-muted/20 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-xs font-bold text-foreground">Require Section / Division</Label>
                                      <Switch
                                        checked={publicRegistrationConfig.requireSection}
                                        onCheckedChange={(checked) => setPublicRegistrationConfig(prev => ({ ...prev, requireSection: checked }))}
                                      />
                                    </div>
                                    <Input
                                      value={publicRegistrationConfig.sectionLabel}
                                      onChange={(e) => setPublicRegistrationConfig(prev => ({ ...prev, sectionLabel: e.target.value }))}
                                      placeholder="Field Label (e.g. Section)"
                                      className="h-9 text-xs font-medium"
                                    />
                                  </div>

                                  {/* Email Required */}
                                  <div className="p-3.5 rounded-xl border border-muted bg-muted/20 flex items-center justify-between">
                                    <div>
                                      <Label className="text-xs font-bold text-foreground">Require Email Address</Label>
                                      <p className="text-[10px] text-muted-foreground">Ask student for email before test</p>
                                    </div>
                                    <Switch
                                      checked={publicRegistrationConfig.requireEmail}
                                      onCheckedChange={(checked) => setPublicRegistrationConfig(prev => ({ ...prev, requireEmail: checked }))}
                                    />
                                  </div>

                                  {/* Allow Instant Results */}
                                  <div className="p-3.5 rounded-xl border border-muted bg-muted/20 flex items-center justify-between">
                                    <div>
                                      <Label className="text-xs font-bold text-foreground">Show Instant Scores</Label>
                                      <p className="text-[10px] text-muted-foreground">Display marks immediately upon submit</p>
                                    </div>
                                    <Switch
                                      checked={publicRegistrationConfig.allowInstantResults}
                                      onCheckedChange={(checked) => setPublicRegistrationConfig(prev => ({ ...prev, allowInstantResults: checked }))}
                                    />
                                  </div>
                                </div>

                                <div className="pt-2 flex justify-end">
                                  <Button
                                    type="button"
                                    disabled={isSavingPublicConfig}
                                    onClick={handleSavePublicConfig}
                                    className="h-10 px-6 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl"
                                  >
                                    {isSavingPublicConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" /> : <Save className="w-3.5 h-3.5 mr-2" />}
                                    <span>Save Form Settings</span>
                                  </Button>
                                </div>
                              </div>
                            </TabsContent>

                            {/* TAB 2: ENROLLED COHORTS */}
                            <TabsContent value="cohorts" className="space-y-4 pt-2">
                              <div className="bg-white rounded-2xl border border-sidebar-border/60 overflow-hidden shadow-sm">
                                <StudentTable
                                  students={students}
                                  selectedStudents={selectedStudents}
                                  onSelectionChange={(ids) => setSelectedStudents(ids)}
                                  showCheckboxes={true}
                                />
                              </div>

                              <div className="pt-2 flex justify-end gap-3 flex-wrap">
                                <Button
                                  variant="outline"
                                  onClick={handleSendWebLinks}
                                  disabled={isSendingWebLinks || selectedStudents.length === 0}
                                  className="h-11 px-5 font-bold uppercase tracking-wider border-blue-400 text-blue-600 hover:bg-blue-50 text-xs"
                                >
                                  {isSendingWebLinks ? '📧 Sending...' : '📱 Send Email Link to Cohort'}
                                </Button>
                                <Button
                                  onClick={handleShareQuiz}
                                  disabled={isSharing || selectedStudents.length === 0}
                                  className="gradient-primary h-11 px-8 font-black uppercase tracking-wider shadow-glow text-xs"
                                >
                                  {isSharing ? 'Transmitting...' : (
                                    <span className="flex items-center gap-1.5">🤖 Deploy to Android <ChevronRight className="w-4 h-4" /></span>
                                  )}
                                </Button>
                              </div>
                            </TabsContent>
                          </Tabs>
                        </div>

                        <div className="p-4 sm:p-6 border-t bg-muted/30 flex justify-end">
                          <Button variant="ghost" onClick={() => setShareDialogOpen(false)} className="font-bold uppercase text-xs tracking-wider px-6 h-11">
                            Close
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {isSnipModalOpen && (
        <PDFVisualSnipModal
          isOpen={isSnipModalOpen}
          onClose={() => setIsSnipModalOpen(false)}
          pdfFile={selectedSnipPdf || uploadedFiles.find(f => f.rawFile && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')))?.rawFile || null}
          questionText={(questions.find(q => q.isSelected) || questions[0])?.question}
          questionExplanation={(questions.find(q => q.isSelected) || questions[0])?.explanation}
          questionIndex={Math.max(0, questions.findIndex(q => q.isSelected))}
          onAttach={(dataUrl) => {
            if (questions.length === 0) {
              toast.info('Diagram snip saved. Create or generate a question to attach it.');
              return;
            }
            const targetIndex = questions.findIndex(q => q.isSelected);
            const idx = targetIndex !== -1 ? targetIndex : 0;
            const targetQ = questions[idx];
            if (targetQ) {
              handleUpdateQuestion({ ...targetQ, imageUrl: dataUrl });
              toast.success(`Attached figure to Question ${idx + 1}`);
            }
          }}
        />
      )}

      {isImportModalOpen && (
        <QuestionDocImportModal
          open={isImportModalOpen}
          onOpenChange={setIsImportModalOpen}
          onImportQuestions={(newQuestions) => {
            setQuestions(prev => [...prev, ...newQuestions]);
            setSavedQuizId(null);
          }}
        />
      )}
    </motion.div>
  );
}