/**
 * Mock-бэкенд для разработки и демо (npm run dev:mock).
 * Подменяет axios-адаптер и повторяет контракты lms-microservices, включая известные особенности
 * (completedLessonIds = null, тест закрыт до 100% прогресса и т.д.). Данные живут в localStorage.
 */
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { http } from '../api/http';
import type * as T from '../api/types';
import { seed, type Db, type DbLesson } from './seed';

/**
 * Постоянный ключ: данные (зарегистрированные пользователи, курсы, попытки) НЕ сбрасываются при обновлении кода.
 * Раньше ключ менялся с каждой версией демо-данных (-v1…-v6) и всё стиралось — не возвращайте версию в ключ.
 * Новые демо-данные подмешиваются в upgrade(); полностью свежие демо-данные — window.__resetMock().
 * Данные живут в localStorage конкретного адреса: localhost:5173, IP:5173 и телефон — это разные базы.
 */
const KEY = 'kursor-mock-db';
const LEGACY_KEYS = ['kursor-mock-db-v6', 'kursor-mock-db-v5', 'kursor-mock-db-v4', 'kursor-mock-db-v3', 'kursor-mock-db-v2', 'kursor-mock-db-v1'];
let db: Db = load();

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY) ?? LEGACY_KEYS.map((k) => localStorage.getItem(k)).find(Boolean);
    if (raw) {
      const upgraded = upgrade(JSON.parse(raw));
      localStorage.setItem(KEY, JSON.stringify(upgraded));
      return upgraded;
    }
  } catch {
    /* повреждённые данные — начинаем с демо */
  }
  return seed();
}

/**
 * Дополняет сохранённую базу тем, чего в ней ещё нет, ничего не удаляя и не перезаписывая:
 *  - новые таблицы демо-данных (например, submissions) — целиком;
 *  - демо-аккаунты (student/teacher/admin@demo.ru), профили и категории — если их нет.
 * Содержимое курсов не трогаем: у пользователя могут быть свои правки.
 */
function upgrade(saved: Partial<Db>): Db {
  const fresh = seed();
  const out = { ...fresh, ...saved } as Db;
  for (const key of Object.keys(fresh) as (keyof Db)[]) {
    if (!Array.isArray(saved[key])) (out as Record<keyof Db, unknown>)[key] = fresh[key];
  }
  for (const u of fresh.users) {
    if (out.users.some((x) => x.email.toLowerCase() === u.email.toLowerCase())) continue;
    const id = out.users.some((x) => x.id === u.id) ? nextId(out.users) : u.id;
    out.users.push({ ...u, id });
  }
  for (const s of fresh.students) if (!out.students.some((x) => x.id === s.id)) out.students.push(s);
  for (const t of fresh.teachers) if (!out.teachers.some((x) => x.id === t.id)) out.teachers.push(t);
  for (const c of fresh.categories) if (!out.categories.some((x) => x.name === c.name)) out.categories.push({ ...c, id: out.categories.some((x) => x.id === c.id) ? nextId(out.categories) : c.id });
  // Демо-задачи, которые получили «Найди ошибку у ИИ» (и нужные для него скрытые тесты) после сохранения
  for (const f of fresh.lessons) {
    const l = out.lessons.find((x) => x.id === f.id && x.title === f.title);
    if (l && f.buggyCode && !l.buggyCode) Object.assign(l, { buggyCode: f.buggyCode, bugLines: f.bugLines, bugExplanation: f.bugExplanation, tests: f.tests, reference: f.reference });
  }
  return out;
}
const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* ignore */
  }
};
// function, а не const: нужен уже в load()/upgrade(), которые вызываются при загрузке модуля
function nextId(arr: { id: number }[]) {
  return arr.reduce((m, x) => Math.max(m, x.id), 0) + 1;
}

class HttpError {
  constructor(public status: number, public message = '') {}
}
const err = (status: number, message: string) => new HttpError(status, message);

/* ---------- fake JWT ---------- */
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const makeToken = (u: Db['users'][number]) =>
  `${b64({ alg: 'none' })}.${b64({ sub: u.email, id: u.id, role: u.role, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 86400 })}.mock`;
function who(cfg: InternalAxiosRequestConfig) {
  const h = String(cfg.headers?.Authorization ?? '');
  if (!h.startsWith('Bearer ')) throw err(401, '');
  try {
    const p = JSON.parse(atob(h.slice(7).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const u = db.users.find((x) => x.id === p.id);
    if (!u) throw 0;
    return u;
  } catch {
    throw err(401, '');
  }
}
const need = (u: { role: string }, ...roles: string[]) => {
  if (!roles.some((r) => u.role === `ROLE_${r}`)) throw err(403, 'Доступ запрещен! У вас недостаточно прав для выполнения этой операции.');
};

/* ---------- mappers ---------- */
const teacherShort = (id: number): T.TeacherShort | null => {
  const t = db.teachers.find((x) => x.id === id);
  return t ? { id: t.id, fullName: t.fullName ?? '', qualification: t.qualification, experienceYears: t.experienceYears } : null;
};
const progressOf = (studentId: number, courseId: number) => {
  const ls = db.lessons.filter((l) => l.courseId === courseId);
  if (!ls.length) return 0;
  const done = db.progress.filter((p) => p.studentId === studentId && ls.some((l) => l.id === p.lessonId)).length;
  return Math.floor((done * 100) / ls.length);
};
const toCourse = (c: Db['courses'][number], progress: number | null = null): T.Course => ({
  id: c.id,
  title: c.title,
  description: c.description,
  price: c.price,
  teacher: teacherShort(c.teacherId),
  category: db.categories.find((x) => x.id === c.categoryId) ?? null,
  progressPercentage: progress,
});
const page = <X,>(all: X[], p: number, size: number): T.Page<X> => ({
  content: all.slice(p * size, p * size + size),
  totalElements: all.length,
  totalPages: Math.max(1, Math.ceil(all.length / size)),
  number: p,
  size,
  first: p === 0,
  last: (p + 1) * size >= all.length,
});

/* ---------- routes ---------- */
type Ctx = { cfg: InternalAxiosRequestConfig; params: Record<string, string>; query: URLSearchParams; body: any };
type Handler = (c: Ctx) => unknown;
const routes: [string, RegExp, string[], Handler][] = [];
const on = (method: string, path: string, h: Handler) => {
  const names: string[] = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, n) => (names.push(n), '([^/]+)')) + '$');
  routes.push([method, re, names, h]);
};

// auth
on('post', '/api/auth/login', ({ body }) => {
  const u = db.users.find((x) => x.email.toLowerCase() === String(body.email).toLowerCase());
  if (!u) throw err(500, 'Произошла непредвиденная ошибка на сервере'); // как на реальном бэке
  if (u.password !== body.password) throw err(401, 'Неверный email или пароль');
  return makeToken(u);
});
on('post', '/api/auth/register', ({ body }) => {
  if (db.users.some((x) => x.email.toLowerCase() === String(body.email).toLowerCase())) throw err(409, 'Пользователь с таким email уже существует');
  const id = nextId(db.users);
  db.users.push({ id, email: body.email, password: body.password, role: body.role });
  const prof = { id, fullName: body.fullName, phone: body.phoneNumber ?? null, birthDate: null };
  if (body.role === 'ROLE_TEACHER') db.teachers.push({ ...prof, bio: null, qualification: null, experienceYears: null });
  else db.students.push(prof);
  return 'Пользователь успешно зарегистрирован';
});

// courses
on('get', '/api/courses', ({ cfg, query }) => {
  who(cfg);
  const q = (query.get('query') ?? '').toLowerCase();
  const cat = query.get('categoryId');
  const list = db.courses
    .filter((c) => (!q || c.title.toLowerCase().includes(q) || (c.description ?? '').toLowerCase().includes(q)) && (!cat || c.categoryId === Number(cat)))
    .sort((a, b) => b.id - a.id)
    .map((c) => toCourse(c));
  return page(list, Number(query.get('page') ?? 0), Number(query.get('size') ?? 10));
});
on('get', '/api/courses/my-courses', ({ cfg }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  return db.enrollments.filter((e) => e.studentId === u.id).map((e) => toCourse(db.courses.find((c) => c.id === e.courseId)!, progressOf(u.id, e.courseId)));
});
on('get', '/api/courses/:id', ({ cfg, params }) => {
  const u = who(cfg);
  const c = db.courses.find((x) => x.id === Number(params.id));
  if (!c) throw err(404, 'Курс не найден!');
  return toCourse(c, u.role === 'ROLE_STUDENT' ? progressOf(u.id, c.id) : null);
});
on('post', '/api/courses', ({ cfg, body }) => {
  const u = who(cfg);
  need(u, 'TEACHER', 'ADMIN');
  const c = { id: nextId(db.courses), title: body.title, description: body.description ?? '', price: body.price, teacherId: u.role === 'ROLE_TEACHER' ? u.id : body.teacherId, categoryId: body.categoryId ?? null };
  db.courses.push(c);
  return toCourse(c);
});
on('put', '/api/courses/:id', ({ cfg, params, body }) => {
  need(who(cfg), 'TEACHER', 'ADMIN');
  const c = db.courses.find((x) => x.id === Number(params.id));
  if (!c) throw err(404, 'Курс не найден!');
  if (body.teacherId == null) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  Object.assign(c, { title: body.title, description: body.description, price: body.price, categoryId: body.categoryId ?? null, teacherId: body.teacherId });
  return toCourse(c);
});
on('delete', '/api/courses/:id', ({ cfg, params }) => {
  need(who(cfg), 'ADMIN');
  db.courses = db.courses.filter((c) => c.id !== Number(params.id));
  return null;
});

// categories
on('get', '/api/categories', ({ cfg }) => (who(cfg), db.categories));
on('post', '/api/categories', ({ cfg, body }) => {
  need(who(cfg), 'TEACHER');
  if (db.categories.some((c) => c.name.toLowerCase() === String(body.name).trim().toLowerCase())) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  const c = { id: nextId(db.categories), name: String(body.name).trim(), slug: String(body.name).trim().toLowerCase().replace(/\s+/g, '-') };
  db.categories.push(c);
  return c;
});

// lessons
const lessonDto = ({ courseId: _c, reference: _r, ...l }: DbLesson): T.Lesson => ({ type: 'THEORY', ...l });
const practiceOf = (b: T.LessonRequest): T.PracticeFields => ({
  type: b.type ?? 'THEORY',
  language: b.language ?? null,
  functionName: b.functionName ?? null,
  starterCode: b.starterCode ?? null,
  tests: b.tests ?? null,
  hints: b.hints ?? null,
  buggyCode: b.type === 'PRACTICE' && b.buggyCode?.trim() ? b.buggyCode : null,
  bugLines: b.type === 'PRACTICE' && b.buggyCode?.trim() ? (b.bugLines ?? []) : null,
  bugExplanation: b.type === 'PRACTICE' && b.buggyCode?.trim() ? (b.bugExplanation ?? null) : null,
});
on('get', '/api/lessons/course/:id', ({ cfg, params }) => {
  const u = who(cfg);
  const cid = Number(params.id);
  if (u.role === 'ROLE_STUDENT' && !db.enrollments.some((e) => e.studentId === u.id && e.courseId === cid)) throw err(403, 'Доступ запрещен!');
  return db.lessons.filter((l) => l.courseId === cid).map(lessonDto);
});
on('post', '/api/lessons', ({ cfg, body }) => {
  need(who(cfg), 'TEACHER', 'ADMIN');
  const l = { id: nextId(db.lessons), title: body.title, content: body.content, courseId: body.courseId, ...practiceOf(body) };
  db.lessons.push(l);
  return lessonDto(l);
});
on('put', '/api/lessons/:id', ({ cfg, params, body }) => {
  need(who(cfg), 'TEACHER', 'ADMIN');
  const l = db.lessons.find((x) => x.id === Number(params.id));
  if (!l) throw err(404, 'Урок не найден');
  Object.assign(l, { title: body.title, content: body.content, ...practiceOf(body) });
  return lessonDto(l);
});
on('delete', '/api/lessons/:id', ({ cfg, params }) => {
  need(who(cfg), 'TEACHER', 'ADMIN');
  db.lessons = db.lessons.filter((l) => l.id !== Number(params.id));
  return null;
});

// progress
on('post', '/api/progress/lessons/:id/complete', ({ cfg, params }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  const l = db.lessons.find((x) => x.id === Number(params.id));
  if (!l) throw err(404, 'Урок не найден!');
  if (!db.progress.some((p) => p.studentId === u.id && p.lessonId === l.id)) db.progress.push({ id: nextId(db.progress), studentId: u.id, lessonId: l.id });
  return progressOf(u.id, l.courseId);
});
on('get', '/api/progress/courses/:id', ({ cfg, params }) => {
  const u = who(cfg);
  const cid = Number(params.id);
  const mine = db.progress.filter((p) => p.studentId === u.id && db.lessons.some((l) => l.id === p.lessonId && l.courseId === cid));
  // Как на исправленном бэке (раньше completedLessonIds всегда был null)
  return { progressPercent: progressOf(u.id, cid), completedLessonIds: mine.map((p) => p.lessonId), lastCompletedLessonId: mine.sort((a, b) => b.id - a.id)[0]?.lessonId ?? null };
});

// practice: попытки решения задач
on('post', '/api/practice/lessons/:id/submissions', ({ cfg, params, body }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  const l = db.lessons.find((x) => x.id === Number(params.id));
  if (!l || l.type !== 'PRACTICE') throw err(404, 'Задача не найдена');
  const b = body as T.SubmissionRequest;
  const s = { id: nextId(db.submissions), userId: u.id, lessonId: l.id, code: b.code, passed: b.passed, total: b.total, hintsUsed: b.hintsUsed, createdAt: new Date().toISOString() };
  db.submissions.push(s);
  const { userId: _u, ...dto } = s;
  return dto;
});
on('get', '/api/practice/lessons/:id/submissions', ({ cfg, params }) => {
  const u = who(cfg);
  return db.submissions
    .filter((s) => s.userId === u.id && s.lessonId === Number(params.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ userId: _u, ...s }) => s);
});

// Java исполняет dev-сервер Vite (scripts/vite-java-runner.ts) через локальный JDK — как course-service на бэке
on('post', '/api/practice/run', async ({ cfg, body }) => {
  who(cfg);
  const b = body as T.RunRequest;
  if (b.language !== 'java') throw err(400, 'На сервере запускается только Java');
  try {
    const r = await fetch('/__dev/java-run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as T.RunResponse;
  } catch {
    const res: T.RunResponse = { results: [{ ok: false, error: 'Java в mock-режиме работает только через npm run dev:mock с установленным JDK' }] };
    return res;
  }
});

// повторение — те же правила, что ReviewScheduler на бэке: не решена → сейчас; решена с трудом → 1/3/7 дней
on('get', '/api/practice/review', ({ cfg }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  const DAY = 86400_000;
  const INTERVALS = [1, 3, 7];
  const solved = (s: Db['submissions'][number]) => s.total > 0 && s.passed >= s.total;
  const now = Date.now();
  const due: T.ReviewItem[] = [];
  const upcoming: T.ReviewItem[] = [];
  const mine = db.submissions.filter((s) => s.userId === u.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const lessonId of [...new Set(mine.map((s) => s.lessonId))]) {
    const l = db.lessons.find((x) => x.id === lessonId && x.type === 'PRACTICE');
    if (!l) continue;
    const own = mine.filter((s) => s.lessonId === lessonId);
    const last = own[own.length - 1];
    const course = db.courses.find((c) => c.id === l.courseId);
    const item = (reason: string, at: number): T.ReviewItem => ({ lessonId, lessonTitle: l.title, courseId: l.courseId, courseTitle: course?.title ?? null, language: l.language ?? null, reason, dueAt: new Date(at).toISOString() });
    const first = own.findIndex(solved);
    if (first < 0) {
      due.push(item(`Не решена: лучший результат ${Math.max(...own.map((s) => s.passed))} из ${last.total}`, Date.parse(last.createdAt)));
      continue;
    }
    const attempts = first + 1;
    const hints = Math.max(...own.slice(0, attempts).map((s) => s.hintsUsed));
    if (attempts < 3 && hints === 0) continue;
    let lastSolved = Date.parse(own[first].createdAt);
    let reviews = 0;
    for (const s of own.slice(first + 1)) {
      if (!solved(s)) continue;
      if (Date.parse(s.createdAt) >= lastSolved + DAY / 2) reviews++;
      lastSolved = Date.parse(s.createdAt);
    }
    if (!solved(last)) {
      due.push(item('Повтор не удался — попробуйте ещё раз', Date.parse(last.createdAt)));
      continue;
    }
    if (reviews >= INTERVALS.length) continue;
    const why = reviews > 0 ? `Повтор ${reviews + 1} из ${INTERVALS.length}` : hints > 0 ? 'Решена с подсказкой' : `Решена с ${attempts}-й попытки`;
    const at = lastSolved + INTERVALS[reviews] * DAY;
    (at > now ? upcoming : due).push(item(why, at));
  }
  due.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  upcoming.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const res: T.ReviewResponse = { due, upcoming: upcoming.slice(0, 5) };
  return res;
});

// профиль навыков — те же правила, что SkillProfileCalculator на бэке
on('get', '/api/practice/me/skills', ({ cfg }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  const solvedS = (s: Db['submissions'][number]) => s.total > 0 && s.passed >= s.total;
  const mine = db.submissions.filter((s) => s.userId === u.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const outcome = new Map<number, 0 | 1 | 2>();
  for (const lessonId of new Set(mine.map((s) => s.lessonId))) {
    const own = mine.filter((s) => s.lessonId === lessonId);
    const first = own.findIndex(solvedS);
    if (first < 0) outcome.set(lessonId, 0);
    else outcome.set(lessonId, first + 1 >= 3 || Math.max(...own.slice(0, first + 1).map((s) => s.hintsUsed)) > 0 ? 2 : 1);
  }
  const courseIds = new Set([...db.enrollments.filter((e) => e.studentId === u.id).map((e) => e.courseId), ...mine.map((s) => db.lessons.find((l) => l.id === s.lessonId)?.courseId).filter((x): x is number => x != null)]);
  const courses: T.CourseSkill[] = [...courseIds].sort((a, b) => a - b).map((cid) => {
    const tasks = db.lessons.filter((l) => l.courseId === cid && l.type === 'PRACTICE');
    const o = tasks.map((t) => outcome.get(t.id));
    return { courseId: cid, title: db.courses.find((c) => c.id === cid)?.title ?? `Курс ${cid}`, tasks: tasks.length, confident: o.filter((x) => x === 1).length, struggled: o.filter((x) => x === 2).length, unsolved: o.filter((x) => x === 0).length };
  });
  const langMap = new Map<T.CodeLanguage, { solved: number; attempted: number }>();
  for (const [lessonId, o] of outcome) {
    const lang = db.lessons.find((l) => l.id === lessonId)?.language;
    if (!lang) continue;
    const v = langMap.get(lang) ?? { solved: 0, attempted: 0 };
    v.attempted++;
    if (o > 0) v.solved++;
    langMap.set(lang, v);
  }
  const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const perDay = new Map<string, { submissions: number; solved: number }>();
  for (const s of mine) {
    const k = dayKey(new Date(s.createdAt));
    const v = perDay.get(k) ?? { submissions: 0, solved: 0 };
    v.submissions++;
    if (solvedS(s)) v.solved++;
    perDay.set(k, v);
  }
  const today = new Date();
  const shift = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - n);
  const activity: T.DayActivity[] = Array.from({ length: 84 }, (_, i) => {
    const date = dayKey(shift(83 - i));
    return { date, ...(perDay.get(date) ?? { submissions: 0, solved: 0 }) };
  });
  const days = [...perDay.keys()].sort();
  let best = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && dayKey(new Date(new Date(days[i - 1] + 'T12:00').getTime() + 86400_000)) === d ? run + 1 : 1;
    best = Math.max(best, run);
  });
  let streak = 0;
  for (let n = perDay.has(dayKey(today)) ? 0 : 1; perDay.has(dayKey(shift(n))); n++) streak++;
  const res: T.SkillProfile = {
    solvedTasks: [...outcome.values()].filter((o) => o > 0).length,
    submissions: mine.length,
    activeDays: perDay.size,
    streakDays: streak,
    bestStreak: best,
    activity,
    languages: [...langMap].map(([language, v]) => ({ language, ...v })).sort((a, b) => b.solved - a.solved),
    courses,
  };
  return res;
});

// аналитика преподавателя — те же правила, что PracticeStatsCalculator на бэке
on('get', '/api/practice/courses/:id/stats', ({ cfg, params }) => {
  need(who(cfg), 'TEACHER', 'ADMIN');
  const tasks = db.lessons.filter((l) => l.courseId === Number(params.id) && l.type === 'PRACTICE').sort((a, b) => a.id - b.id);
  const subs = db.submissions.filter((s) => tasks.some((t) => t.id === s.lessonId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const nameOf = (id: number) => db.students.find((s) => s.id === id)?.fullName ?? `Ученик №${id}`;
  const isSolved = (s: Db['submissions'][number]) => s.total > 0 && s.passed >= s.total;
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const stuck: T.StuckStudent[] = [];
  const taskStats: T.TaskStats[] = tasks.map((t) => {
    const own = subs.filter((s) => s.lessonId === t.id);
    const students = [...new Set(own.map((s) => s.userId))];
    let solved = 0;
    let attemptsSum = 0;
    let hintsSum = 0;
    for (const uid of students) {
      const mine = own.filter((s) => s.userId === uid);
      const first = mine.findIndex(isSolved);
      const hints = Math.max(...mine.map((s) => s.hintsUsed));
      attemptsSum += first >= 0 ? first + 1 : mine.length;
      hintsSum += hints;
      if (first >= 0) solved++;
      else if (mine.length >= 2) {
        const last = mine[mine.length - 1];
        stuck.push({ studentId: uid, name: nameOf(uid), lessonId: t.id, lessonTitle: t.title, attempts: mine.length, bestPassed: Math.max(...mine.map((s) => s.passed)), total: last.total, hintsUsed: hints, lastAt: last.createdAt, lastCode: last.code });
      }
    }
    const n = students.length;
    return { lessonId: t.id, title: t.title, language: t.language ?? null, students: n, solved, avgAttempts: n ? round1(attemptsSum / n) : 0, avgHints: n ? round1(hintsSum / n) : 0, submissions: own.length };
  });
  stuck.sort((a, b) => b.attempts - a.attempts || b.lastAt.localeCompare(a.lastAt));
  const res: T.CourseStats = { activeStudents: new Set(subs.map((s) => s.userId)).size, submissions: subs.length, tasks: taskStats, stuck: stuck.slice(0, 20) };
  return res;
});

// подсказки преподавателя + разбор упавшего теста (как PracticeService.hint на бэке)
// ИИ-наставник работает только на бэкенде (ключ LLM в браузер не отдаём) — mock отвечает подсказками преподавателя
on('post', '/api/practice/lessons/:id/hint', ({ cfg, params, body }) => {
  who(cfg);
  const b = body as T.HintRequest;
  const l = db.lessons.find((x) => x.id === Number(params.id));
  if (!l || l.type !== 'PRACTICE') throw err(404, 'Задача не найдена');
  const level = Math.min(Math.max(b.level, 1), 3);
  const base = l.hints?.[level - 1] ?? 'Перечитайте условие и проверьте граничные случаи: пустой ввод, один элемент, отрицательные числа.';
  let lead = '';
  const ft = b.failedTest;
  if (ft?.error?.startsWith('Превышен лимит')) lead = 'Решение верное на маленьких входах, но не укладывается по времени на большом скрытом тесте. Оцените сложность вашего алгоритма.\n\n';
  else if (ft?.error) lead = `Код падает с ошибкой «${ft.error.split('\n').filter(Boolean).pop()}». Сначала разберитесь с ней.\n\n`;
  else if (ft) lead = `Посмотрите на тест с входом ${JSON.stringify(ft.args).slice(1, -1)}: ожидалось ${JSON.stringify(ft.expected)}, а получилось ${JSON.stringify(ft.actual ?? null)}.\n\n`;
  const res: T.HintResponse = { level, text: lead + base, source: 'teacher' };
  return res;
});

// reviews
on('get', '/api/review/courses/:id', ({ cfg, params, query }) => {
  who(cfg);
  const list = db.reviews.filter((r) => r.courseId === Number(params.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return page(list.map(({ courseId: _c, ...r }) => r), Number(query.get('page') ?? 0), Number(query.get('size') ?? 5));
});
on('post', '/api/review/courses/:id', ({ cfg, params, body }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  const cid = Number(params.id);
  if (db.reviews.some((r) => r.studentId === u.id && r.courseId === cid)) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  const r = { id: nextId(db.reviews), courseId: cid, studentId: u.id, rating: body.rating, text: body.text, createdAt: new Date().toISOString() };
  db.reviews.push(r);
  return r;
});

// quiz
const quizOf = (cid: number) => db.quizzes.find((q) => q.courseId === cid);
on('get', '/api/courses/:id/quiz', ({ cfg, params }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  const cid = Number(params.id);
  if (progressOf(u.id, cid) < 100) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  const q = quizOf(cid);
  if (!q) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  return { id: q.id, title: q.title, questions: q.questions.map((qn) => ({ id: qn.id, text: qn.text, options: qn.options.map((o) => ({ id: o.id, text: o.text })) })) };
});
on('get', '/api/courses/:id/quiz/manage', ({ cfg, params }) => {
  need(who(cfg), 'TEACHER', 'ADMIN');
  const q = quizOf(Number(params.id));
  if (!q) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  return { id: q.id, title: q.title, passScore: q.passScore, questions: q.questions };
});
const buildQuiz = (cid: number, body: T.QuizUpsertRequest, id: number) => {
  let qid = Date.now() % 100000;
  return { id, courseId: cid, title: body.title, passScore: body.passScore, questions: body.questions.map((qn) => ({ id: qid++, text: qn.text, options: qn.options.map((o) => ({ id: qid++, ...o })) })) };
};
on('post', '/api/courses/:id/quiz', ({ cfg, params, body }) => {
  need(who(cfg), 'TEACHER', 'ADMIN');
  const cid = Number(params.id);
  if (quizOf(cid)) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  const q = buildQuiz(cid, body, nextId(db.quizzes));
  db.quizzes.push(q);
  return { id: q.id, courseId: cid, title: q.title, passScore: q.passScore, questionsCount: q.questions.length };
});
on('put', '/api/courses/:id/quiz', ({ cfg, params, body }) => {
  need(who(cfg), 'TEACHER', 'ADMIN');
  const cid = Number(params.id);
  const old = quizOf(cid);
  if (!old) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  const q = buildQuiz(cid, body, old.id);
  db.quizzes = db.quizzes.map((x) => (x.id === old.id ? q : x));
  return { id: q.id, courseId: cid, title: q.title, passScore: q.passScore, questionsCount: q.questions.length };
});
on('delete', '/api/courses/:id/quiz', ({ cfg, params }) => {
  need(who(cfg), 'ADMIN');
  db.quizzes = db.quizzes.filter((q) => q.courseId !== Number(params.id));
  return null;
});
on('post', '/api/courses/:id/quiz/submit', ({ cfg, params, body }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  const cid = Number(params.id);
  const q = quizOf(cid);
  if (!q) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  const correct = (body as T.SubmitQuizRequest).answers.filter((a) => q.questions.find((qn) => qn.id === a.questionId)?.options.find((o) => o.isCorrect)?.id === a.selectedOptionId).length;
  const score = q.questions.length ? Math.round((correct / q.questions.length) * 100) : 0;
  const isPassed = score >= q.passScore;
  db.attempts.push({ id: nextId(db.attempts), quizId: q.id, userId: u.id, score, isPassed, createdAt: new Date().toISOString() });
  if (isPassed && !db.certificates.some((c) => c.userId === u.id && c.courseId === cid)) {
    const course = db.courses.find((c) => c.id === cid)!;
    db.certificates.push({
      id: nextId(db.certificates),
      userId: u.id,
      courseId: cid,
      courseTitle: course.title,
      studentName: db.students.find((s) => s.id === u.id)?.fullName ?? u.email,
      // crypto.randomUUID есть только в «безопасном контексте» (https/localhost) — с телефона по http://IP его нет
      certificateNumber: 'CERT-' + Array.from({ length: 16 }, () => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]).join(''),
      score,
      issuedAt: new Date().toISOString(),
    });
  }
  return { quizId: q.id, score, isPassed, message: isPassed ? 'Вы успешно сдали финальный тест! Сертификат скоро появится в вашем профиле.' : 'Тест не сдан. Попробуйте еще раз.' };
});
on('get', '/api/courses/:id/quiz/attempts', ({ cfg, params }) => {
  const u = who(cfg);
  const q = quizOf(Number(params.id));
  if (!q) throw err(500, 'Произошла непредвиденная ошибка на сервере');
  return db.attempts.filter((a) => a.userId === u.id && a.quizId === q.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ userId: _u, ...a }) => a);
});

// enrollments
on('post', '/api/enrollments', ({ cfg, body }) => {
  const u = who(cfg);
  need(u, 'STUDENT');
  if (db.enrollments.some((e) => e.studentId === u.id && e.courseId === body.courseId)) throw err(409, 'Студент уже записан на этот курс');
  const e = { id: nextId(db.enrollments), studentId: u.id, courseId: body.courseId, enrolledAt: new Date().toISOString() };
  db.enrollments.push(e);
  return e;
});

// profiles
on('get', '/api/students/me', ({ cfg }) => {
  const u = who(cfg);
  const s = db.students.find((x) => x.id === u.id);
  if (!s) throw err(404, 'Профиль студента не найден!');
  return s;
});
on('put', '/api/students/me', ({ cfg, body }) => {
  const s = db.students.find((x) => x.id === who(cfg).id)!;
  Object.entries(body).forEach(([k, v]) => v != null && ((s as any)[k] = v));
  return s;
});
on('get', '/api/teachers/me', ({ cfg }) => {
  const u = who(cfg);
  need(u, 'TEACHER');
  return db.teachers.find((x) => x.id === u.id);
});
on('put', '/api/teachers/me', ({ cfg, body }) => {
  const t = db.teachers.find((x) => x.id === who(cfg).id)!;
  Object.entries(body).forEach(([k, v]) => v != null && ((t as any)[k] = v));
  return t;
});

// certificates
const certDto = ({ userId: _u, studentName: _s, ...c }: Db['certificates'][number]) => c;
on('get', '/api/certificates/my', ({ cfg }) => db.certificates.filter((c) => c.userId === who(cfg).id).map(certDto));
on('get', '/api/certificates/:id/download', ({ cfg, params }) => {
  const u = who(cfg);
  const c = db.certificates.find((x) => x.id === Number(params.id));
  if (!c) throw err(404, 'Сертификат не найден');
  if (c.userId !== u.id) throw err(403, 'Этот сертификат принадлежит другому пользователю');
  return new Blob([`%PDF-1.4\n% mock certificate ${c.certificateNumber}\n`], { type: 'application/pdf' });
});
// Публичная проверка подлинности — без входа, как маршрут certificate-verify в api-gateway
on('get', '/api/certificates/verify/:num', ({ params }) => {
  const c = db.certificates.find((x) => x.certificateNumber === decodeURIComponent(params.num));
  if (!c) throw err(404, 'Сертификат с таким номером не найден');
  return { certificateNumber: c.certificateNumber, studentName: c.studentName, courseTitle: c.courseTitle, score: c.score, issuedAt: c.issuedAt, valid: true };
});

/* ---------- adapter ---------- */
const adapter: AxiosAdapter = async (cfg) => {
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 180));
  const url = new URL(cfg.url ?? '', 'http://mock');
  Object.entries(cfg.params ?? {}).forEach(([k, v]) => v != null && url.searchParams.set(k, String(v)));
  const method = (cfg.method ?? 'get').toLowerCase();
  const body = typeof cfg.data === 'string' ? JSON.parse(cfg.data || 'null') : cfg.data;
  const resp = (status: number, data: unknown): AxiosResponse => ({ status, statusText: String(status), data, headers: {}, config: cfg });

  for (const [m, re, names, h] of routes) {
    const match = m === method && url.pathname.match(re);
    if (!match) continue;
    try {
      const params = Object.fromEntries(names.map((n, i) => [n, match[i + 1]]));
      const data = await h({ cfg, params, query: url.searchParams, body });
      if (method !== 'get') persist();
      return resp(data === null ? 204 : 200, data);
    } catch (e) {
      if (e instanceof HttpError) {
        const data = e.status === 401 ? '' : { status: e.status, error: '', message: e.message, timestamp: new Date().toISOString() };
        const r = resp(e.status, data);
        const error = Object.assign(new Error(`Mock ${e.status}`), { isAxiosError: true, response: r, config: cfg, toJSON: () => ({}) });
        throw error;
      }
      throw e;
    }
  }
  const r = resp(404, { message: 'Mock: маршрут не найден' });
  throw Object.assign(new Error('Mock 404'), { isAxiosError: true, response: r, config: cfg, toJSON: () => ({}) });
};

export function installMock() {
  http.defaults.adapter = adapter;
  // Сброс демо-данных: window.__resetMock()
  (window as unknown as { __resetMock: () => void }).__resetMock = () => {
    db = seed();
    persist();
    location.reload();
  };
  console.info('%c[kursor] mock API включён', 'color:#3b37e6;font-weight:bold');
}
