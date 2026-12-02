import { http } from './http';
import type * as T from './types';

const d = <R>(p: Promise<{ data: R }>) => p.then((r) => r.data);

export const api = {
  auth: {
    login: (body: T.LoginRequest) => d(http.post<string>('/api/auth/login', body)),
    register: (body: T.RegisterRequest) => d(http.post<string>('/api/auth/register', body)),
  },

  courses: {
    search: (p: { query?: string; categoryId?: number; page?: number; size?: number }) =>
      d(http.get<T.Page<T.Course>>('/api/courses', { params: { ...p, query: p.query || undefined } })),
    byId: (id: number) => d(http.get<T.Course>(`/api/courses/${id}`)),
    mine: () => d(http.get<T.Course[]>('/api/courses/my-courses')),
    create: (body: T.CourseRequest) => d(http.post<T.Course>('/api/courses', body)),
    update: (id: number, body: T.CourseRequest) => d(http.put<T.Course>(`/api/courses/${id}`, body)),
    remove: (id: number) => d(http.delete<void>(`/api/courses/${id}`)),
  },

  categories: {
    all: () => d(http.get<T.Category[]>('/api/categories')),
    create: (name: string) => d(http.post<T.Category>('/api/categories', { name })),
  },

  lessons: {
    byCourse: (courseId: number) => d(http.get<T.Lesson[]>(`/api/lessons/course/${courseId}`)),
    create: (body: T.LessonRequest) => d(http.post<T.Lesson>('/api/lessons', body)),
    update: (id: number, body: T.LessonRequest) => d(http.put<T.Lesson>(`/api/lessons/${id}`, body)),
    remove: (id: number) => d(http.delete<void>(`/api/lessons/${id}`)),
  },

  progress: {
    course: (courseId: number) => d(http.get<T.CourseProgress>(`/api/progress/courses/${courseId}`)),
    complete: (lessonId: number) => d(http.post<number>(`/api/progress/lessons/${lessonId}/complete`)),
  },

  practice: {
    submit: (lessonId: number, body: T.SubmissionRequest) =>
      d(http.post<T.Submission>(`/api/practice/lessons/${lessonId}/submissions`, body)),
    mine: (lessonId: number) => d(http.get<T.Submission[]>(`/api/practice/lessons/${lessonId}/submissions`)),
    run: (body: T.RunRequest) => d(http.post<T.RunResponse>('/api/practice/run', body, { timeout: 120_000 })),
    review: () => d(http.get<T.ReviewResponse>('/api/practice/review')),
    skills: () => d(http.get<T.SkillProfile>('/api/practice/me/skills')),
    courseStats: (courseId: number) => d(http.get<T.CourseStats>(`/api/practice/courses/${courseId}/stats`)),
    hint: (lessonId: number, body: T.HintRequest) => d(http.post<T.HintResponse>(`/api/practice/lessons/${lessonId}/hint`, body)),
  },

  reviews: {
    byCourse: (courseId: number, page = 0, size = 5) =>
      d(http.get<T.Page<T.Review>>(`/api/review/courses/${courseId}`, { params: { page, size, sort: 'createdAt,desc' } })),
    create: (courseId: number, body: T.ReviewRequest) => d(http.post<T.Review>(`/api/review/courses/${courseId}`, body)),
  },

  quiz: {
    forStudent: (courseId: number) => d(http.get<T.StudentQuiz>(`/api/courses/${courseId}/quiz`)),
    submit: (courseId: number, body: T.SubmitQuizRequest) =>
      d(http.post<T.QuizResult>(`/api/courses/${courseId}/quiz/submit`, body)),
    attempts: (courseId: number) => d(http.get<T.QuizAttempt[]>(`/api/courses/${courseId}/quiz/attempts`)),
    manage: (courseId: number) => d(http.get<T.QuizAdmin>(`/api/courses/${courseId}/quiz/manage`)),
    create: (courseId: number, body: T.QuizUpsertRequest) => d(http.post<T.QuizInfo>(`/api/courses/${courseId}/quiz`, body)),
    update: (courseId: number, body: T.QuizUpsertRequest) => d(http.put<T.QuizInfo>(`/api/courses/${courseId}/quiz`, body)),
    remove: (courseId: number) => d(http.delete<void>(`/api/courses/${courseId}/quiz`)),
  },

  enrollments: {
    enroll: (courseId: number) => d(http.post<T.Enrollment>('/api/enrollments', { courseId })),
  },

  students: {
    me: () => d(http.get<T.StudentProfile>('/api/students/me')),
    updateMe: (body: T.StudentProfileRequest) => d(http.put<T.StudentProfile>('/api/students/me', body)),
  },

  teachers: {
    me: () => d(http.get<T.TeacherProfile>('/api/teachers/me')),
    updateMe: (body: T.TeacherProfileRequest) => d(http.put<T.TeacherProfile>('/api/teachers/me', body)),
  },

  certificates: {
    mine: () => d(http.get<T.Certificate[]>('/api/certificates/my')),
    download: (id: number) => d(http.get<Blob>(`/api/certificates/${id}/download`, { responseType: 'blob' })),
    verify: (num: string) => d(http.get<T.CertificateVerification>(`/api/certificates/verify/${encodeURIComponent(num)}`)),
  },
};
