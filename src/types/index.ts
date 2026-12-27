export interface Student {
  id: string;
  name: string;
  usn: string;
  email: string;
  branch: string;
  year: string;
  semester: string;
  section?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Question {
  id: string;
  type: 'mcq' | 'short-answer' | 'mixed';
  question: string;
  options?: string[];
  answer: string;
  explanation?: string;
  marks?: number;
  difficulty?: 'easy' | 'medium' | 'hard' | 'mixed';
  imageUrl?: string;
  timeLimit?: number | null;
  isBookmarked?: boolean;
  isSelected?: boolean;
}

export interface Quiz {
  id: string;
  title: string;
  description?: string;
  questions: Question[];
  createdAt: string;
  updatedAt?: string;
  numQuestions: number;
  questionType: string;
  duration?: number; // in minutes
  timerMode?: 'overall' | 'per-question';
  perQuestionDuration?: number; // in seconds
  difficulty?: 'easy' | 'medium' | 'hard' | 'mixed';
}

export interface QuizShare {
  quizId: string;
  studentEmails: string[];
  links: Array<{
    email: string;
    link: string;
    token: string;
  }>;
}
