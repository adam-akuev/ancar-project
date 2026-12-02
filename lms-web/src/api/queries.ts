import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from './endpoints';
import { useSession } from '../lib/auth';

export const qk = {
  courses: (p: object) => ['courses', p] as const,
  course: (id: number) => ['course', id] as const,
  myCourses: ['my-courses'] as const,
  categories: ['categories'] as const,
  lessons: (courseId: number) => ['lessons', courseId] as const,
  progress: (courseId: number) => ['progress', courseId] as const,
  reviews: (courseId: number, page: number) => ['reviews', courseId, page] as const,
  attempts: (courseId: number) => ['attempts', courseId] as const,
  quizManage: (courseId: number) => ['quiz-manage', courseId] as const,
  me: (role: string) => ['me', role] as const,
  certificates: ['certificates'] as const,
};

export const useCategories = () =>
  useQuery({ queryKey: qk.categories, queryFn: api.categories.all, staleTime: 5 * 60_000 });

export const useCourseSearch = (p: { query?: string; categoryId?: number; page: number; size: number }) =>
  useQuery({ queryKey: qk.courses(p), queryFn: () => api.courses.search(p), placeholderData: keepPreviousData });

export const useCourse = (id: number) => useQuery({ queryKey: qk.course(id), queryFn: () => api.courses.byId(id) });

/** Курсы, на которые записан студент (у не-студентов запрос не делается) */
export const useMyCourses = () => {
  const s = useSession();
  return useQuery({ queryKey: qk.myCourses, queryFn: api.courses.mine, enabled: s?.role === 'STUDENT' });
};

export const useLessons = (courseId: number, enabled = true) =>
  useQuery({
    queryKey: qk.lessons(courseId),
    // Порядок уроков бэк не гарантирует (нет поля position) — сортируем по id
    queryFn: () => api.lessons.byCourse(courseId).then((l) => [...l].sort((a, b) => a.id - b.id)),
    enabled,
  });

export const useProgress = (courseId: number, enabled = true) =>
  useQuery({ queryKey: qk.progress(courseId), queryFn: () => api.progress.course(courseId), enabled });

export const useProfile = () => {
  const s = useSession();
  return useQuery({
    queryKey: qk.me(s?.role ?? 'none'),
    queryFn: async () => {
      if (s?.role === 'TEACHER') return { kind: 'teacher' as const, data: await api.teachers.me() };
      return { kind: 'student' as const, data: await api.students.me() };
    },
    enabled: !!s && s.role !== 'ADMIN',
    staleTime: 60_000,
  });
};

/** Записан ли текущий студент на курс */
export const useIsEnrolled = (courseId: number) => {
  const my = useMyCourses();
  return { enrolled: !!my.data?.some((c) => c.id === courseId), isLoading: my.isLoading };
};
