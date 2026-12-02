/**
 * Загружает демо-курсы и задачи из src/mock/seed.ts в настоящий бэкенд через его API
 * (та же валидация, что у интерфейса). Повторный запуск безопасен: существующие курсы пропускаются.
 *
 *   npm run seed:backend                      # http://localhost (nginx из docker-compose)
 *   SEED_API_URL=http://localhost:8080 npm run seed:backend
 *
 * SEED_API_URL и SEED_DEMO_PASSWORD читаются из lms-microservices/.env (по умолчанию http://localhost и demo123).
 * Запускается Node 22.6+ (TypeScript без сборки).
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { seed } from '../src/mock/seed.ts';

// Настройки берём из общего lms-microservices/.env (переменные окружения важнее)
const envFile = fileURLToPath(new URL('../../lms-microservices/.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const API = (process.env.SEED_API_URL ?? 'http://localhost').replace(/\/$/, '');
const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'demo123';
const db = seed();

type Json = Record<string, unknown>;

async function call<T = unknown>(method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; data: T }> {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* ответ-строка (например, JWT) */
  }
  return { status: res.status, data: data as T };
}

async function must<T = unknown>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const r = await call<T>(method, path, body, token);
  if (r.status >= 400) throw new Error(`${method} ${path} → ${r.status}: ${JSON.stringify(r.data)}`);
  return r.data;
}

async function account(email: string, role: string, fullName: string): Promise<string> {
  const reg = await call('POST', '/api/auth/register', { email, password: PASSWORD, fullName, role });
  console.log(`  ${email}: ${reg.status < 300 ? 'зарегистрирован' : 'уже есть'}`);
  const token = await call<string>('POST', '/api/auth/login', { email, password: PASSWORD });
  if (token.status >= 400 || typeof token.data !== 'string') {
    throw new Error(`Не удалось войти как ${email} (${token.status}). Пароль в базе отличается от SEED_DEMO_PASSWORD?`);
  }
  return token.data;
}

async function main() {
  console.log(`Бэкенд: ${API}`);
  const ping = await call('GET', '/api/courses').catch((e) => {
    throw new Error(`Бэкенд недоступен (${e.message}). Запустите: cd lms-microservices && docker compose up -d`);
  });
  if (ping.status >= 500) throw new Error(`Бэкенд отвечает ${ping.status} — сервисы ещё стартуют? Подождите минуту.`);

  console.log('Аккаунты:');
  const tokens = new Map<number, string>();
  for (const u of db.users) {
    if (u.role === 'ROLE_ADMIN') {
      // Роль администратора через API не выдаётся — только в БД (см. CLAUDE.md)
      console.log(`  ${u.email}: пропускаю — администратора создают вручную в БД`);
      continue;
    }
    if (u.role === 'ROLE_TEACHER') {
      const t = db.teachers.find((x) => x.id === u.id)!;
      const token = await account(u.email, u.role, t.fullName ?? u.email);
      tokens.set(u.id, token);
      await call('PUT', '/api/teachers/me', { bio: t.bio, qualification: t.qualification, experienceYears: t.experienceYears }, token);
    } else {
      const s = db.students.find((x) => x.id === u.id);
      await account(u.email, u.role, s?.fullName ?? u.email);
    }
  }

  const anyTeacher = [...tokens.values()][0];
  type Cat = { id: number; name: string; slug?: string };
  let categories = await must<Cat[]>('GET', '/api/categories', undefined, anyTeacher);
  const categoryId = async (seedId: number | null) => {
    const want = db.categories.find((c) => c.id === seedId);
    if (!want) return null;
    const match = () => categories.find((x) => x.name.toLowerCase() === want.name.toLowerCase() || x.slug === want.slug);
    if (match()) return match()!.id;
    const r = await call<Cat>('POST', '/api/categories', { name: want.name }, anyTeacher);
    if (r.status < 300) {
      categories.push(r.data);
      return r.data.id;
    }
    // Конфликт: такая категория уже есть (иное написание) — перечитываем список
    categories = await must<Cat[]>('GET', '/api/categories', undefined, anyTeacher);
    return match()?.id ?? null;
  };

  /** Загружает итоговый тест курса из seed; у существующего курса — только если теста ещё нет. */
  const uploadQuiz = async (seedCourseId: number, courseId: number, token: string, onlyIfMissing: boolean) => {
    const quiz = db.quizzes.find((q) => q.courseId === seedCourseId);
    if (!quiz) return false;
    if (onlyIfMissing && (await call('GET', `/api/courses/${courseId}/quiz/manage`, undefined, token)).status !== 404) return false;
    await must('POST', `/api/courses/${courseId}/quiz`, {
      title: quiz.title,
      passScore: quiz.passScore,
      questions: quiz.questions.map((q) => ({ text: q.text, options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })) })),
    }, token);
    return true;
  };

  console.log('Курсы:');
  let created = 0;
  for (const course of db.courses) {
    const token = tokens.get(course.teacherId)!;
    const found = await must<{ content: { id: number; title: string }[] }>('GET', `/api/courses?query=${encodeURIComponent(course.title)}&size=50`, undefined, token);
    const existing = found.content.find((c) => c.title === course.title);
    if (existing) {
      // Курс уже загружен — дополняем демо-задачи новыми возможностями («Найди ошибку у ИИ» и её скрытыми тестами)
      const saved = await must<{ id: number; title: string; buggyCode?: string | null }[]>('GET', `/api/lessons/course/${existing.id}`, undefined, token);
      let updated = 0;
      for (const { id: _id, courseId: _c, reference: _r, ...l } of db.lessons.filter((x) => x.courseId === course.id && x.buggyCode)) {
        const s = saved.find((x) => x.title === l.title);
        if (!s || s.buggyCode) continue;
        await must('PUT', `/api/lessons/${s.id}`, { ...l, courseId: existing.id }, token);
        updated++;
      }
      const quizAdded = await uploadQuiz(course.id, existing.id, token, true);
      console.log(`  = ${course.title} — уже есть${updated ? `, обновлено задач: ${updated}` : ''}${quizAdded ? ', добавлен итоговый тест' : ''}`);
      continue;
    }
    const saved = await must<Json>('POST', '/api/courses', { title: course.title, description: course.description, price: course.price, categoryId: await categoryId(course.categoryId) }, token);
    const id = saved.id as number;

    const lessons = db.lessons.filter((l) => l.courseId === course.id);
    for (const { id: _id, courseId: _c, reference: _r, ...l } of lessons) {
      await must('POST', '/api/lessons', { ...l, courseId: id }, token);
    }
    const quiz = await uploadQuiz(course.id, id, token, false);
    const tasks = lessons.filter((l) => l.type === 'PRACTICE').length;
    console.log(`  + ${course.title}: ${lessons.length - tasks} теории, ${tasks} задач${quiz ? ', итоговый тест' : ''}`);
    created++;
  }
  console.log(`\nГотово: создано курсов — ${created}. Вход: ${db.users.filter((u) => u.role !== 'ROLE_ADMIN').map((u) => u.email).join(', ')} (пароль из SEED_DEMO_PASSWORD).`);
}

main().catch((e) => {
  console.error(`\nОшибка: ${e.message}`);
  process.exit(1);
});
