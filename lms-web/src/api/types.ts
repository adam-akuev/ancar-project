// Типы 1-в-1 соответствуют Java-record'ам в lms-microservices.
// Если меняете DTO на бэке — меняйте и здесь.

export type Role = 'STUDENT' | 'TEACHER' | 'ADMIN';

export interface Page<T> {
  content: T[];
  totalPages: number;
  totalElements: number;
  number: number;
  size: number;
  first?: boolean;
  last?: boolean;
}

/* ---------- auth-service ---------- */
export interface LoginRequest {
  email: string;
  password: string;
}
export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  phoneNumber?: string;
  role: 'ROLE_STUDENT' | 'ROLE_TEACHER';
}

/* ---------- course-service ---------- */
export interface Category {
  id: number;
  name: string;
  slug: string;
}

export interface TeacherShort {
  id: number;
  fullName: string;
  qualification?: string | null;
  experienceYears?: number | null;
}

export interface Course {
  id: number;
  title: string;
  description: string | null;
  price: number | null;
  teacher: TeacherShort | null;
  category: Category | null;
  progressPercentage: number | null;
  /** На бэке есть в сущности, но пока не отдаётся в CourseResponse */
  averageRating?: number;
  reviewCount?: number;
}

export interface CourseRequest {
  title: string;
  description: string;
  price: number;
  teacherId?: number | null;
  categoryId?: number | null;
}

export type LessonType = 'THEORY' | 'PRACTICE';
/** python и javascript исполняются в браузере, java — на сервере (course-service) */
export type CodeLanguage = 'python' | 'javascript' | 'java';

export interface TaskTest {
  args: unknown[];
  expected: unknown;
  hidden?: boolean;
}

/** Поля урока-задачи. У теории они отсутствуют или null. */
export interface PracticeFields {
  type?: LessonType;
  language?: CodeLanguage | null;
  functionName?: string | null;
  starterCode?: string | null;
  tests?: TaskTest[] | null;
  /** Подсказки преподавателя: направление, идея, псевдокод */
  hints?: string[] | null;
  /** «Найди ошибку у ИИ»: решение с незаметной ошибкой (необязательно) */
  buggyCode?: string | null;
  /** Номера строк (с 1) с ошибкой в buggyCode */
  bugLines?: number[] | null;
  /** Разбор ошибки от преподавателя — показывается в конце */
  bugExplanation?: string | null;
}

export interface Lesson extends PracticeFields {
  id: number;
  title: string;
  content: string;
}
export interface LessonRequest extends PracticeFields {
  title: string;
  content: string;
  courseId: number;
}

/* ---------- practice ---------- */
export interface SubmissionRequest {
  code: string;
  passed: number;
  total: number;
  hintsUsed: number;
}
export interface Submission extends SubmissionRequest {
  id: number;
  lessonId: number;
  createdAt: string;
}

/** POST /api/practice/run — запуск кода на сервере (Java) */
export interface RunRequest {
  language: CodeLanguage;
  code: string;
  functionName: string;
  /** Аргументы каждого теста; ожидаемые ответы сервер не получает */
  args: unknown[][];
}
export interface RunResult {
  ok: boolean;
  actual?: unknown;
  error?: string | null;
  line?: number | null;
  stdout?: string;
  ms?: number | null;
  timeout?: boolean;
}
export interface RunResponse {
  results: RunResult[];
}

/* ---------- аналитика преподавателя (GET /api/practice/courses/{id}/stats) ---------- */
export interface TaskStats {
  lessonId: number;
  title: string;
  language: CodeLanguage | null;
  /** Сколько учеников пробовали */
  students: number;
  /** Сколько решили (все тесты хотя бы раз) */
  solved: number;
  /** Попыток на ученика: у решивших — до первого успеха */
  avgAttempts: number;
  avgHints: number;
  submissions: number;
}
export interface StuckStudent {
  studentId: number;
  name: string;
  lessonId: number;
  lessonTitle: string;
  attempts: number;
  bestPassed: number;
  total: number;
  hintsUsed: number;
  lastAt: string;
  lastCode: string;
}
export interface CourseStats {
  activeStudents: number;
  submissions: number;
  tasks: TaskStats[];
  stuck: StuckStudent[];
}

/* ---------- повторение (GET /api/practice/review) ---------- */
export interface ReviewItem {
  lessonId: number;
  lessonTitle: string;
  courseId: number | null;
  courseTitle: string | null;
  language: CodeLanguage | null;
  /** Почему задача в списке — показываем ученику */
  reason: string;
  dueAt: string;
}
export interface ReviewResponse {
  /** Пора повторить сейчас */
  due: ReviewItem[];
  /** Ближайшие повторы (до 5) */
  upcoming: ReviewItem[];
}

/* ---------- профиль навыков (GET /api/practice/me/skills) ---------- */
export interface DayActivity {
  /** YYYY-MM-DD */
  date: string;
  submissions: number;
  solved: number;
}
export interface LanguageSkill {
  language: CodeLanguage;
  solved: number;
  attempted: number;
}
/** confident — решены легко, struggled — с трудом, unsolved — пробовал и не решил; остальное из tasks — не начато */
export interface CourseSkill {
  courseId: number;
  title: string;
  tasks: number;
  confident: number;
  struggled: number;
  unsolved: number;
}
export interface SkillProfile {
  solvedTasks: number;
  submissions: number;
  activeDays: number;
  streakDays: number;
  bestStreak: number;
  /** Последние 84 дня, по порядку, последний — сегодня */
  activity: DayActivity[];
  languages: LanguageSkill[];
  courses: CourseSkill[];
}

/* ---------- подсказки (POST /api/practice/lessons/{id}/hint) ---------- */
export interface HintRequest {
  /** 1 — направление, 2 — идея, 3 — псевдокод */
  level: 1 | 2 | 3;
  failedTest?: { args: unknown[]; expected: unknown; actual?: unknown; error?: string | null } | null;
  /** Текущий код ученика — по нему ИИ-наставник даёт персональную подсказку */
  code?: string;
}
export interface HintResponse {
  level: number;
  text: string;
  /** ai — ИИ-наставник (ответ без кода проверен на сервере), teacher — подсказка из урока */
  source: 'ai' | 'teacher';
}

export interface CourseProgress {
  progressPercent: number;
  /** Сейчас бэк всегда шлёт null — см. фидбек по LessonProgressMapper */
  completedLessonIds: number[] | null;
  lastCompletedLessonId: number | null;
}

export interface Review {
  id: number;
  studentId: number;
  rating: number;
  text: string;
  createdAt: string;
}
export interface ReviewRequest {
  rating: number;
  text: string;
}

/* ---------- quiz ---------- */
export interface StudentQuiz {
  id: number;
  title: string;
  questions: { id: number; text: string; options: { id: number; text: string }[] }[];
}
export interface SubmitQuizRequest {
  answers: { questionId: number; selectedOptionId: number }[];
}
export interface QuizResult {
  quizId: number;
  score: number;
  isPassed: boolean;
  message: string;
}
export interface QuizAttempt {
  id: number;
  quizId: number;
  score: number;
  isPassed: boolean;
  createdAt: string;
}
export interface QuizAdmin {
  id: number;
  title: string;
  passScore: number;
  questions: { id: number; text: string; options: { id: number; text: string; isCorrect: boolean }[] }[];
}
export interface QuizUpsertRequest {
  title: string;
  passScore: number;
  questions: { text: string; options: { text: string; isCorrect: boolean }[] }[];
}
export interface QuizInfo {
  id: number;
  courseId: number;
  title: string;
  passScore: number;
  questionsCount: number;
}

/* ---------- student-service ---------- */
export interface StudentProfile {
  id: number;
  fullName: string | null;
  phone: string | null;
  birthDate: string | null;
}
export interface StudentProfileRequest {
  fullName?: string;
  phone?: string;
  birthDate?: string | null;
}
export interface Enrollment {
  id: number;
  studentId: number;
  courseId: number;
  enrolledAt: string;
}

/* ---------- teacher-service ---------- */
export interface TeacherProfile {
  id: number;
  fullName: string | null;
  phone: string | null;
  birthDate: string | null;
  bio: string | null;
  qualification: string | null;
  experienceYears: number | null;
}
export type TeacherProfileRequest = Partial<Omit<TeacherProfile, 'id'>>;

/* ---------- certificate-service ---------- */
export interface Certificate {
  id: number;
  courseId: number;
  courseTitle: string;
  certificateNumber: string;
  score: number;
  issuedAt: string;
}
export interface CertificateVerification {
  certificateNumber: string;
  studentName: string;
  courseTitle: string;
  score: number;
  issuedAt: string;
  valid: boolean;
}
