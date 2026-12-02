/**
 * Временный обход бага бэка: GET /api/progress/courses/{id} всегда возвращает
 * completedLessonIds = null (MapStruct не может смапить List<LessonProgress> → List<Long>).
 * Пока это не исправлено, запоминаем пройденные уроки локально и объединяем с данными сервера.
 * Как только бэк начнёт отдавать список — локальный кеш станет просто избыточным.
 */
const key = (userId: number, courseId: number) => `kursor-done:${userId}:${courseId}`;

export function readCompleted(userId: number, courseId: number): Set<number> {
  try {
    return new Set<number>(JSON.parse(localStorage.getItem(key(userId, courseId)) ?? '[]'));
  } catch {
    return new Set();
  }
}

export function markCompleted(userId: number, courseId: number, lessonId: number) {
  try {
    const s = readCompleted(userId, courseId);
    s.add(lessonId);
    localStorage.setItem(key(userId, courseId), JSON.stringify([...s]));
  } catch {
    /* storage недоступен — не критично */
  }
}
