// Демо-данные для mock-режима
import type { PracticeFields } from '../api/types';

export type DbLesson = { id: number; courseId: number; title: string; content: string } & PracticeFields & {
  /** Эталонное решение — только в mock и для validate-tasks, ученику не отдаётся */
  reference?: string;
};

export interface Db {
  users: { id: number; email: string; password: string; role: string }[];
  students: { id: number; fullName: string | null; phone: string | null; birthDate: string | null }[];
  teachers: { id: number; fullName: string | null; phone: string | null; birthDate: string | null; bio: string | null; qualification: string | null; experienceYears: number | null }[];
  categories: { id: number; name: string; slug: string }[];
  courses: { id: number; title: string; description: string; price: number; teacherId: number; categoryId: number | null }[];
  lessons: DbLesson[];
  progress: { id: number; studentId: number; lessonId: number }[];
  enrollments: { id: number; studentId: number; courseId: number; enrolledAt: string }[];
  reviews: { id: number; courseId: number; studentId: number; rating: number; text: string; createdAt: string }[];
  quizzes: { id: number; courseId: number; title: string; passScore: number; questions: { id: number; text: string; options: { id: number; text: string; isCorrect: boolean }[] }[] }[];
  attempts: { id: number; quizId: number; userId: number; score: number; isPassed: boolean; createdAt: string }[];
  certificates: { id: number; userId: number; courseId: number; courseTitle: string; studentName: string; certificateNumber: string; score: number; issuedAt: string }[];
  submissions: { id: number; userId: number; lessonId: number; code: string; passed: number; total: number; hintsUsed: number; createdAt: string }[];
}

const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();

type LessonSeed = Omit<DbLesson, 'id'>;

const theory = (courseId: number, title: string, content: string): LessonSeed => ({ courseId, title, content, type: 'THEORY' });

const task = (courseId: number, title: string, content: string, p: Required<Pick<PracticeFields, 'language' | 'functionName' | 'starterCode' | 'tests' | 'hints'>> & { reference: string }): LessonSeed => ({
  courseId,
  title,
  content,
  type: 'PRACTICE',
  ...p,
});

/** Все задачи и теория. Экспортируется для scripts/validate-tasks. */
export const LESSONS: LessonSeed[] = [
  /* ---------- курс 1: Python с нуля ---------- */
  theory(1, 'Функции и условия', `Функция в Python объявляется через \`def\`, а результат возвращается через \`return\`.

\`\`\`python
def greet(name):
    if name == "":
        return "Привет, незнакомец!"
    return f"Привет, {name}!"
\`\`\`

Остаток от деления — оператор \`%\`. Число чётное, если \`n % 2 == 0\`.

> В задачах ниже вы пишете **только функцию**. Тренажёр сам вызовет её на тестах и покажет, где ответ расходится с ожидаемым.`),
  task(1, 'Задача: чётное или нечётное', 'Напишите функцию `parity(n)`, которая возвращает строку `"чётное"` или `"нечётное"`.\n\nНе забудьте про ноль и отрицательные числа.', {
    language: 'python',
    functionName: 'parity',
    starterCode: 'def parity(n):\n    # верните "чётное" или "нечётное"\n    pass\n',
    tests: [
      { args: [4], expected: 'чётное' },
      { args: [7], expected: 'нечётное' },
      { args: [0], expected: 'чётное' },
      { args: [-3], expected: 'нечётное', hidden: true },
    ],
    hints: ['Какой оператор показывает остаток от деления?', 'Если остаток от деления на 2 равен нулю — число чётное.', 'если n % 2 == 0 → вернуть "чётное", иначе → "нечётное"'],
    reference: 'def parity(n):\n    return "чётное" if n % 2 == 0 else "нечётное"\n',
  }),
  theory(1, 'Списки и циклы', `Список хранит элементы по порядку, а цикл \`for\` проходит по ним.

\`\`\`python
nums = [3, 1, 4]
total = 0
for x in nums:
    total += x
print(total)  # 8
\`\`\`

| Операция | Пример |
|---|---|
| длина | \`len(nums)\` |
| первый элемент | \`nums[0]\` |
| добавить | \`nums.append(5)\` |`),
  task(1, 'Задача: максимум без max()', 'Напишите `find_max(nums)` — верните наибольший элемент непустого списка.\n\nВстроенными `max()` и `sorted()` пользоваться нельзя: цель — потренировать цикл.', {
    language: 'python',
    functionName: 'find_max',
    starterCode: 'def find_max(nums):\n    pass\n',
    tests: [
      { args: [[3, 1, 4, 1, 5]], expected: 5 },
      { args: [[-7, -2, -9]], expected: -2 },
      { args: [[42]], expected: 42 },
      { args: [[0, 0, 0]], expected: 0, hidden: true },
    ],
    hints: [
      'Подумайте, с какого значения начать «лучший результат». Подойдёт ли 0, если все числа отрицательные?',
      'Возьмите первый элемент как текущий максимум и сравнивайте с ним остальные.',
      'best = nums[0]\nдля каждого x в nums: если x > best → best = x\nвернуть best',
    ],
    reference: 'def find_max(nums):\n    best = nums[0]\n    for x in nums:\n        if x > best:\n            best = x\n    return best\n',
  }),
  task(1, 'Задача: гласные в строке', 'Напишите `count_vowels(s)` — сколько в строке английских гласных `a e i o u`. Регистр не важен.', {
    language: 'python',
    functionName: 'count_vowels',
    starterCode: 'def count_vowels(s):\n    pass\n',
    tests: [
      { args: ['hello'], expected: 2 },
      { args: ['Python'], expected: 1 },
      { args: ['AEIOU'], expected: 5 },
      { args: [''], expected: 0, hidden: true },
      { args: ['rhythm'], expected: 0, hidden: true },
    ],
    hints: ['Регистр не важен — как привести всю строку к одному регистру?', 'Пройдите по символам и проверяйте, входит ли символ в строку "aeiou".', 'счётчик = 0\nдля ch в s.lower(): если ch in "aeiou" → счётчик += 1'],
    reference: 'def count_vowels(s):\n    return sum(1 for ch in s.lower() if ch in "aeiou")\n',
  }),
  theory(1, 'Словари', `Словарь хранит пары «ключ → значение» и ищет по ключу за O(1).

\`\`\`python
ages = {"аня": 21}
ages["олег"] = 30
ages.get("макс", 0)  # 0 — если ключа нет
\`\`\`

Частый приём — подсчёт: \`counts[x] = counts.get(x, 0) + 1\`.`),
  task(1, 'Задача: частота слов', 'Напишите `word_count(text)` — словарь «слово → сколько раз встретилось». Слова разделены пробелами, регистр не важен.', {
    language: 'python',
    functionName: 'word_count',
    starterCode: 'def word_count(text):\n    pass\n',
    tests: [
      { args: ['a b a'], expected: { a: 2, b: 1 } },
      { args: ['Кот кот пёс'], expected: { кот: 2, пёс: 1 } },
      { args: [''], expected: {}, hidden: true },
    ],
    hints: ['Как разбить строку на слова? А что вернёт этот способ для пустой строки?', 'Пройдите по словам в нижнем регистре и увеличивайте счётчик в словаре.', 'counts = {}\nдля w в text.lower().split(): counts[w] = counts.get(w, 0) + 1'],
    reference: 'def word_count(text):\n    counts = {}\n    for w in text.lower().split():\n        counts[w] = counts.get(w, 0) + 1\n    return counts\n',
  }),

  /* ---------- курс 5: Java (код проверяет сервер) ---------- */
  theory(5, 'Класс Solution и методы', `В Java любой код живёт внутри класса. В задачах вы пишете метод класса \`Solution\` — тренажёр сам вызовет его на тестах.

\`\`\`java
class Solution {
    public static int square(int x) {
        return x * x;
    }
}
\`\`\`

| Тип | Пример значения |
|---|---|
| \`int\` | \`42\` |
| \`int[]\` | \`new int[]{1, 2, 3}\` |
| \`String\` | \`"привет"\` |
| \`boolean\` | \`true\` |

> Java-код компилируется и запускается на сервере. Ошибка компиляции покажет строку, где её искать.`),
  task(5, 'Задача: сумма массива', 'Напишите метод `sumArray(int[] nums)`, который возвращает сумму элементов массива. Для пустого массива — `0`.', {
    language: 'java',
    functionName: 'sumArray',
    starterCode: 'class Solution {\n    public static int sumArray(int[] nums) {\n        // ваш код\n        return 0;\n    }\n}\n',
    tests: [
      { args: [[1, 2, 3]], expected: 6 },
      { args: [[-5, 5, 10]], expected: 10 },
      { args: [[42]], expected: 42 },
      { args: [[]], expected: 0, hidden: true },
    ],
    hints: ['Нужна переменная, в которой копится результат. С какого значения её начать?', 'Пройдите по массиву циклом for-each и прибавляйте каждый элемент.', 'int sum = 0\nдля каждого x в nums: sum += x\nвернуть sum'],
    reference: 'class Solution {\n    public static int sumArray(int[] nums) {\n        int sum = 0;\n        for (int x : nums) sum += x;\n        return sum;\n    }\n}\n',
  }),
  task(5, 'Задача: перевернуть строку', 'Напишите `reverse(String s)` — строку в обратном порядке.', {
    language: 'java',
    functionName: 'reverse',
    starterCode: 'class Solution {\n    public static String reverse(String s) {\n        // ваш код\n        return s;\n    }\n}\n',
    tests: [
      { args: ['hello'], expected: 'olleh' },
      { args: ['Java'], expected: 'avaJ' },
      { args: [''], expected: '', hidden: true },
    ],
    hints: ['Строки в Java неизменяемы. Какой класс умеет собирать строку по частям?', 'У StringBuilder есть метод, который разворачивает содержимое.', 'вернуть new StringBuilder(s).reverse().toString()'],
    reference: 'class Solution {\n    public static String reverse(String s) {\n        return new StringBuilder(s).reverse().toString();\n    }\n}\n',
  }),
  task(5, 'Задача: простое число', 'Напишите `isPrime(int n)` — `true`, если `n` простое. Числа меньше 2 простыми не считаются.', {
    language: 'java',
    functionName: 'isPrime',
    starterCode: 'class Solution {\n    public static boolean isPrime(int n) {\n        // ваш код\n        return false;\n    }\n}\n',
    tests: [
      { args: [2], expected: true },
      { args: [17], expected: true },
      { args: [18], expected: false },
      { args: [1], expected: false, hidden: true },
      { args: [7919], expected: true, hidden: true },
      { args: [9], expected: false, hidden: true },
    ],
    hints: ['Что значит «простое»? Какие делители нужно проверить?', 'Достаточно проверить делители от 2 до √n: если делитель больше корня, парный ему меньше корня.', 'если n < 2 → false\nдля d от 2 пока d*d <= n: если n % d == 0 → false\nвернуть true'],
    reference: 'class Solution {\n    public static boolean isPrime(int n) {\n        if (n < 2) return false;\n        for (int d = 2; (long) d * d <= n; d++) if (n % d == 0) return false;\n        return true;\n    }\n}\n',
  }),
];

/**
 * «Найди ошибку у ИИ»: правдоподобные решения с типичной ошибкой (как их выдают нейросети).
 * bugLines — строки с ошибкой (с 1). validate-tasks проверяет, что каждое такое решение
 * действительно не проходит хотя бы один тест задачи.
 */
const BUG_HUNTS: Record<string, Pick<PracticeFields, 'buggyCode' | 'bugLines' | 'bugExplanation'>> = {
  find_max: {
    buggyCode: 'def find_max(nums):\n    best = 0\n    for x in nums:\n        if x > best:\n            best = x\n    return best\n',
    bugLines: [2],
    bugExplanation: 'Максимум начинается с 0, поэтому для списка из одних отрицательных чисел ([-7, -2, -9]) функция вернёт 0, которого в списке нет. Начинать нужно с первого элемента: best = nums[0].',
  },
  isPrime: {
    buggyCode: 'class Solution {\n    public static boolean isPrime(int n) {\n        if (n < 2) return false;\n        for (int d = 2; d * d < n; d++) if (n % d == 0) return false;\n        return true;\n    }\n}\n',
    bugLines: [4],
    bugExplanation: 'Условие d * d < n не проверяет делитель, равный корню: 9, 25, 49 оказываются «простыми». Нужно d * d <= n.',
  },
};
for (const l of LESSONS) if (l.functionName && BUG_HUNTS[l.functionName]) Object.assign(l, BUG_HUNTS[l.functionName]);

export function seed(): Db {
  const courses: Db['courses'] = [
    { id: 1, title: 'Python с нуля: решаем задачи', teacherId: 2, categoryId: 1, price: 0, description: 'Первый язык программирования через практику.\n\n- функции, условия, циклы\n- списки и словари\n- **задачи с автопроверкой** после каждой темы\n\nПодсказки преподавателя наведут на мысль, но решать будете сами.' },
    { id: 5, title: 'Java: первые задачи', teacherId: 2, categoryId: 5, price: 0, description: 'Класс `Solution`, массивы, строки и циклы.\n\nКод **компилируется и проверяется на сервере**: ошибка компиляции подсветит нужную строку.' },
  ];

  const lessons: Db['lessons'] = LESSONS.map((l, i) => ({ id: i + 1, ...l }));
  const idsOf = (courseId: number) => lessons.filter((l) => l.courseId === courseId).map((l) => l.id);

  const q = (id: number, text: string, opts: [string, boolean][]) => ({ id, text, options: opts.map(([t, c], i) => ({ id: id * 10 + i, text: t, isCorrect: c })) });

  // Студент: Python — пройдены 2 урока, Java — пройден целиком с сертификатом
  const done = [...idsOf(1).slice(0, 2), ...idsOf(5)];

  /* Попытки других учеников — чтобы аналитике преподавателя было что показать */
  const lessonIdOf = (title: string) => lessons.find((l) => l.title === title)!.id;
  const subs: Db['submissions'] = [];
  const att = (userId: number, title: string, results: [passed: number, hints: number][], daysBack: number, code = '# решение') => {
    const l = lessons.find((x) => x.id === lessonIdOf(title))!;
    results.forEach(([passed, hintsUsed], i) =>
      subs.push({ id: subs.length + 1, userId, lessonId: l.id, code, passed, total: l.tests!.length, hintsUsed, createdAt: new Date(Date.now() - daysBack * 86400_000 + i * 600_000).toISOString() }),
    );
  };
  att(1, 'Задача: чётное или нечётное', [[4, 0]], 5);
  // Анна: «максимум» решён с 3-й попытки 2 дня назад → пора повторить; «частота слов» не решена; «гласные» — с подсказкой сегодня
  att(1, 'Задача: максимум без max()', [[2, 0], [3, 1], [4, 1]], 2);
  att(1, 'Задача: частота слов', [[1, 1], [2, 2]], 1);
  att(1, 'Задача: гласные в строке', [[5, 1]], 0.1);
  // Java Анна прошла раньше — для календаря активности и освоения курса в профиле навыков
  att(1, 'Задача: сумма массива', [[4, 0]], 17);
  att(1, 'Задача: перевернуть строку', [[2, 0], [3, 0]], 16);
  att(1, 'Задача: простое число', [[5, 1], [6, 1]], 15);
  for (const d of [4, 9, 10, 16, 22, 23, 30, 37, 38]) att(1, 'Задача: чётное или нечётное', [[4, 0]], d);
  att(7, 'Задача: чётное или нечётное', [[3, 0], [4, 0]], 4);
  att(9, 'Задача: чётное или нечётное', [[4, 0]], 4);
  att(11, 'Задача: чётное или нечётное', [[4, 0]], 3);
  att(7, 'Задача: максимум без max()', [[2, 1], [4, 1]], 3);
  att(9, 'Задача: максимум без max()', [[3, 0], [3, 1], [3, 2]], 2, 'def find_max(nums):\n    best = 0\n    for x in nums:\n        if x > best:\n            best = x\n    return best\n');
  att(11, 'Задача: максимум без max()', [[4, 0]], 2);
  att(7, 'Задача: гласные в строке', [[5, 0]], 2);
  att(9, 'Задача: гласные в строке', [[3, 0], [5, 1]], 1);
  att(7, 'Задача: частота слов', [[2, 1], [2, 2], [2, 3]], 1, 'def word_count(text):\n    counts = {}\n    for w in text.split(" "):\n        counts[w.lower()] = counts.get(w.lower(), 0) + 1\n    return counts\n');
  att(11, 'Задача: частота слов', [[2, 0], [3, 1]], 1);

  return {
    users: [
      { id: 1, email: 'student@demo.ru', password: 'demo123', role: 'ROLE_STUDENT' },
      { id: 2, email: 'teacher@demo.ru', password: 'demo123', role: 'ROLE_TEACHER' },
      { id: 3, email: 'olga@demo.ru', password: 'demo123', role: 'ROLE_TEACHER' },
      // В настоящей базе админа через API не создать — см. «Администратор» в CLAUDE.md
      { id: 4, email: 'admin@demo.ru', password: 'demo123', role: 'ROLE_ADMIN' },
    ],
    students: [
      { id: 1, fullName: 'Анна Смирнова', phone: '+79991234567', birthDate: '2001-04-12' },
      // ученики без аккаунтов в демо — только для аналитики преподавателя
      { id: 7, fullName: 'Илья Котов', phone: null, birthDate: null },
      { id: 9, fullName: 'Мария Лебедева', phone: null, birthDate: null },
      { id: 11, fullName: 'Тимур Алиев', phone: null, birthDate: null },
    ],
    teachers: [
      { id: 2, fullName: 'Алексей Петров', phone: null, birthDate: null, bio: 'Backend-разработчик, 12 лет в индустрии. Провёл 300+ технических собеседований.', qualification: 'Senior Python Developer', experienceYears: 12 },
      { id: 3, fullName: 'Ольга Ким', phone: null, birthDate: null, bio: null, qualification: 'Frontend-разработчик', experienceYears: 7 },
    ],
    categories: [
      { id: 1, name: 'Python', slug: 'python' },
      { id: 5, name: 'Java', slug: 'java' },
    ],
    courses,
    lessons,
    enrollments: [
      { id: 1, studentId: 1, courseId: 1, enrolledAt: daysAgo(6) },
      { id: 2, studentId: 1, courseId: 5, enrolledAt: daysAgo(20) },
    ],
    progress: done.map((lessonId, i) => ({ id: i + 1, studentId: 1, lessonId })),
    reviews: [
      { id: 1, courseId: 1, studentId: 7, rating: 5, text: 'Подсказки не дают списать, но и не бросают одного. Решила все задачи сама!', createdAt: daysAgo(3) },
      { id: 2, courseId: 5, studentId: 9, rating: 5, text: 'Ошибка компиляции подсвечивает нужную строку — разобралась с Java без репетитора.', createdAt: daysAgo(9) },
    ],
    quizzes: [
      {
        id: 1, courseId: 1, title: 'Итоговый тест: Python с нуля', passScore: 70,
        questions: [
          q(11, 'Что вернёт 7 % 2?', [['1', true], ['3.5', false], ['0', false]]),
          q(12, 'Как безопасно получить значение из словаря, если ключа может не быть?', [['d.get(key, 0)', true], ['d[key]', false], ['d.find(key)', false]]),
          q(13, 'Какая сложность у поиска в list по значению?', [['O(n)', true], ['O(1)', false], ['O(log n)', false]]),
        ],
      },
      {
        id: 2, courseId: 5, title: 'Итоговый тест: Java', passScore: 70,
        questions: [
          q(51, 'Что выведет System.out.println(7 / 2)?', [['3', true], ['3.5', false], ['4', false]]),
          q(52, 'Как узнать длину массива int[] a?', [['a.length', true], ['a.length()', false], ['a.size()', false]]),
          q(53, 'Как сравнить содержимое строк s и t?', [['s.equals(t)', true], ['s == t', false], ['s = t', false]]),
          q(54, 'Зачем в проверке делителей пишут (long) d * d <= n?', [['Чтобы d * d не переполнил int при больших n', true], ['Чтобы цикл шёл быстрее', false], ['Без этого код не скомпилируется', false]]),
        ],
      },
    ],
    attempts: [{ id: 1, quizId: 2, userId: 1, score: 100, isPassed: true, createdAt: daysAgo(14) }],
    certificates: [
      { id: 1, userId: 1, courseId: 5, courseTitle: courses[1].title, studentName: 'Анна Смирнова', certificateNumber: 'CERT-8F2A7C19D3E441C0', score: 100, issuedAt: daysAgo(14) },
    ],
    submissions: subs,
  };
}
