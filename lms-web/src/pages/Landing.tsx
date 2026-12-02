import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Code2,
  EyeOff,
  FlaskConical,
  GraduationCap,
  Lightbulb,
  MonitorSmartphone,
  MousePointer2,
  Play,
  Presentation,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { Brand, ThemeToggle } from '../components/AppShell';
import { ButtonLink, cx } from '../components/ui';
import { useSession } from '../lib/auth';

/* ============================================================
   Лендинг «Курсора» — тренажёра программирования для самостоятельного обучения.
   Главная мысль: пишете код → тесты сразу показывают, где он работает,
   подсказки ведут к решению, но не решают за вас.
   Иллюстрации собраны из интерфейса самого продукта, без выдуманных цифр и отзывов.
   ============================================================ */

const TOPICS = ['Python', 'Java', 'JavaScript', 'Алгоритмы', 'Хеш-таблицы', 'Стек', 'Бинарный поиск', 'Строки', 'Массивы', 'Словари', 'Рекурсия', 'Задачи с собеседований'];

const STUDENT_STEPS = [
  { title: 'Выберите курс', text: 'Python, Java или JavaScript — с нуля или подготовка к собеседованию. Запись одной кнопкой.' },
  { title: 'Разберите тему', text: 'Короткая теория с примерами кода перед каждой серией задач. Ничего лишнего.' },
  { title: 'Решайте задачи', text: 'Пишете функцию прямо в браузере, тесты отвечают за секунду: что прошло, что нет и почему.' },
  { title: 'Подтвердите навык', text: 'Итоговый тест по курсу и сертификат с номером, который можно проверить онлайн.' },
];

const TEACHER_STEPS = [
  { title: 'Создайте курс', text: 'Название, описание и язык. Бесплатный курс — просто поставьте цену 0.' },
  { title: 'Добавьте теорию', text: 'Редактор как в Word: заголовки, код, таблицы, картинки. Или загрузите готовый .docx.' },
  { title: 'Соберите задачу', text: 'Стартовый код, тесты и скрытые тесты. Вставьте эталон — он сам заполнит ответы.' },
  { title: 'Напишите подсказки', text: 'Три ступени: направление, идея, псевдокод. Ученик открывает их по одной, когда застрял.' },
];

const FAQ = [
  { q: 'Какие языки поддерживаются?', a: 'Python, JavaScript и Java. Python и JavaScript выполняются прямо в вашем браузере, Java компилируется и запускается на сервере.' },
  { q: 'Нужно что-то устанавливать?', a: 'Нет. Редактор кода и запуск тестов работают в браузере: открыли задачу — и пишете. Прогресс и код сохраняются автоматически.' },
  { q: 'Что делать, если застрял?', a: 'Откройте подсказку. Их три, от общего направления до псевдокода, и каждая учитывает тест, на котором упало решение. Готового кода в подсказках нет — решаете вы.' },
  { q: 'Зачем скрытые тесты?', a: 'Чтобы решение работало не только на примерах из условия. Скрытые тесты проверяют граничные случаи и скорость: перебор за O(n²) на большом входе не уложится в лимит времени.' },
  { q: 'Сколько стоит?', a: 'Цену назначает автор курса. Курсы для самообучения в демо бесплатные — они отмечены в каталоге.' },
  { q: 'Как проверить сертификат?', a: 'У каждого сертификата есть уникальный номер. Введите его на этой странице — система покажет, кому и за какой курс он выдан.' },
];

export function LandingPage() {
  const session = useSession();
  const learnTo = session ? (session.role === 'STUDENT' ? '/learning' : '/courses') : '/register';
  const teachTo = session ? (session.role === 'TEACHER' ? '/teaching' : '/courses') : '/register?role=teacher';

  return (
    <div className="min-h-screen overflow-x-clip">
      <Header />

      {/* ===================== HERO ===================== */}
      <section className="relative">
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_70%_30%,black,transparent_70%)]" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-8 pt-10 sm:pt-20 pb-20 sm:pb-28 grid lg:grid-cols-[1.05fr_1fr] gap-14 lg:gap-10 items-center">
          <div className="animate-rise">
            <div className="inline-flex items-center gap-2 h-8 pl-1.5 pr-3.5 rounded-full border border-line bg-surface text-[13px] font-semibold shadow-card">
              <span className="grid place-items-center h-5 px-2 rounded-full bg-highlight text-on-highlight text-[11px] font-bold">код</span>
              Тренажёр программирования для самообучения
            </div>

            <h1 className="mt-7 text-[40px] sm:text-[60px] lg:text-[66px] leading-[1.02] font-bold tracking-[-0.04em]">
              Пишите код. Тесты <span className="mark">ответят</span> сразу
              <span className="animate-caret text-accent">_</span>
            </h1>

            <p className="mt-6 text-lg sm:text-xl text-muted max-w-xl leading-relaxed">
              Учите Python, JavaScript и Java на задачах с автопроверкой. Вы сразу видите, на каких примерах программа работает, а подсказки ведут к решению — но не решают за вас.
            </p>

            <div className="mt-9 grid sm:grid-cols-2 gap-3 max-w-xl">
              <AudienceCta to={learnTo} icon={<GraduationCap className="size-5" />} title="Решать задачи" text={session ? 'Продолжить обучение' : 'Бесплатно, без установки'} primary />
              <AudienceCta to={teachTo} icon={<Presentation className="size-5" />} title="Преподавать" text="Курс с автопроверкой" />
            </div>

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-muted">
              {['Код запускается в браузере', 'Скрытые тесты и лимит времени', 'Подсказки в три шага'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 text-accent" strokeWidth={3} /> {t}
                </li>
              ))}
            </ul>
          </div>

          <HeroCollage />
        </div>
      </section>

      {/* ===================== MARQUEE ===================== */}
      <section className="border-y border-line bg-surface py-5 overflow-hidden" aria-label="Темы задач">
        <div className="flex w-max animate-marquee gap-3 motion-reduce:animate-none">
          {[...TOPICS, ...TOPICS].map((t, i) => (
            <span key={i} className="inline-flex items-center gap-3 font-display text-lg sm:text-xl font-semibold tracking-[-0.02em] whitespace-nowrap" aria-hidden={i >= TOPICS.length}>
              {t}
              <MousePointer2 className="size-4 text-accent fill-accent" />
            </span>
          ))}
        </div>
      </section>

      {/* ===================== HOW IT WORKS ===================== */}
      <HowItWorks />

      {/* ===================== BENTO ===================== */}
      <section id="features" className="mx-auto max-w-6xl px-4 sm:px-8 py-20 sm:py-28 scroll-mt-20">
        <SectionHead eyebrow="Возможности" title={<>Учитесь на <span className="mark">ошибках</span>, а не на готовых ответах</>} />
        <div className="mt-12 grid md:grid-cols-6 gap-4">
          <Bento className="md:col-span-4 md:row-span-2 bg-ink text-bg border-ink" dark>
            <BentoIcon dark><Play className="size-5" /></BentoIcon>
            <h3 className="mt-5 font-display text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] leading-tight">Ответ за секунду —<br />на каждом тесте отдельно</h3>
            <p className="mt-3 opacity-70 max-w-md">Не «неверно», а конкретно: с какими входными данными, что ожидалось и что вернула ваша функция. Ошибка подсвечивается прямо в строке кода.</p>
            <div className="mt-8 space-y-2 font-mono text-[13px]" aria-hidden>
              {[
                ['two_sum([2,7,11,15], 9)', 'ok'],
                ['two_sum([3,2,4], 6)', 'ok'],
                ['two_sum([3,3], 6)', 'ожидалось [0,1] · получено None'],
              ].map(([call, res], i) => (
                <div key={call} className={cx('flex items-center gap-3 rounded-xl px-4 py-2.5 border', i < 2 ? 'border-bg/15' : 'border-danger/60 bg-danger/10')}>
                  <span className={cx('grid place-items-center size-5 rounded-full shrink-0', i < 2 ? 'bg-highlight text-on-highlight' : 'bg-danger text-bg')}>
                    {i < 2 ? <Check className="size-3" strokeWidth={3} /> : <X className="size-3" strokeWidth={3} />}
                  </span>
                  <span className="truncate">{call}</span>
                  {i === 2 && <span className="ml-auto text-[12px] opacity-80 hidden sm:inline">{res}</span>}
                </div>
              ))}
            </div>
          </Bento>

          <Bento className="md:col-span-2">
            <BentoIcon><Clock className="size-5" /></BentoIcon>
            <h3 className="mt-5 font-bold text-lg">Скрытые тесты</h3>
            <p className="mt-1.5 text-sm text-muted leading-relaxed">Граничные случаи и большие входы. Перебор за O(n²) не уложится в лимит — придётся придумать быстрее.</p>
            <div className="mt-5 inline-flex items-center gap-2 h-8 px-3 rounded-full bg-danger-soft text-danger text-xs font-bold" aria-hidden>
              <EyeOff className="size-3.5" /> Скрытый тест №4 · 2,5 с
            </div>
          </Bento>

          <Bento className="md:col-span-2">
            <BentoIcon><Lightbulb className="size-5" /></BentoIcon>
            <h3 className="mt-5 font-bold text-lg">Подсказки, а не решения</h3>
            <p className="mt-1.5 text-sm text-muted leading-relaxed">Направление → идея → псевдокод. Каждая подсказка учитывает тест, на котором вы упали.</p>
          </Bento>

          <Bento className="md:col-span-3">
            <BentoIcon><Code2 className="size-5" /></BentoIcon>
            <h3 className="mt-5 font-bold text-lg">Три языка, ноль установки</h3>
            <p className="mt-1.5 text-sm text-muted leading-relaxed">Python и JavaScript выполняются прямо в браузере, Java компилируется на сервере. Код сохраняется сам — закрыли вкладку и продолжили с того же места.</p>
            <div className="mt-5 flex flex-wrap gap-2" aria-hidden>
              {['Python', 'JavaScript', 'Java'].map((t, i) => (
                <span key={t} className={cx('h-8 px-3 inline-flex items-center rounded-full text-xs font-semibold border', i === 0 ? 'bg-ink text-bg border-ink' : 'border-line text-muted')}>{t}</span>
              ))}
            </div>
          </Bento>

          <Bento className="md:col-span-3">
            <BentoIcon><ShieldCheck className="size-5" /></BentoIcon>
            <h3 className="mt-5 font-bold text-lg">Сертификат, который можно проверить</h3>
            <p className="mt-1.5 text-sm text-muted leading-relaxed">Итоговый тест по курсу — и сертификат с уникальным номером. Любой может проверить его здесь.</p>
            <VerifyForm className="mt-5" />
          </Bento>

          <Bento className="md:col-span-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <BentoIcon><MonitorSmartphone className="size-5" /></BentoIcon>
              <div className="flex-1">
                <h3 className="font-bold text-lg">Теорию — с телефона, код — с ноутбука</h3>
                <p className="mt-1 text-sm text-muted leading-relaxed">Интерфейс работает от 375 px: прочитайте тему в дороге и решите задачу дома. Светлая и тёмная тема.</p>
              </div>
            </div>
          </Bento>
        </div>
      </section>

      {/* ===================== FOR TEACHERS ===================== */}
      <section id="teachers" className="px-3 sm:px-6 scroll-mt-20">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[32px] sm:rounded-[44px] bg-accent text-on-accent">
          <div className="absolute -right-24 -top-24 size-[420px] rounded-full border-[56px] border-on-accent/10" aria-hidden />
          <div className="absolute right-40 bottom-[-120px] size-[260px] rounded-full bg-highlight/25 blur-3xl" aria-hidden />
          <div className="relative grid lg:grid-cols-[1fr_1.1fr] gap-12 px-6 sm:px-14 py-14 sm:py-20 items-center">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.16em] opacity-80">Преподавателям</div>
              <h2 className="mt-4 text-[32px] sm:text-[44px] leading-[1.05] font-bold tracking-[-0.04em]">Задача с автопроверкой —<br />за 10 минут</h2>
              <p className="mt-5 text-lg opacity-85 max-w-md leading-relaxed">Опишите условие и входные данные тестов. Ответы подставит ваше эталонное решение, а проверку домашек возьмёт на себя платформа.</p>
              <ul className="mt-8 space-y-3">
                {['Python, JavaScript или Java — на выбор для каждой задачи', 'Открытые и скрытые тесты, лимит времени', 'Эталон проверяет тесты и сам заполняет ответы', 'Три подсказки вместо разбора одной и той же ошибки'].map((t) => (
                  <li key={t} className="flex gap-3 font-medium">
                    <span className="grid place-items-center size-6 rounded-full bg-highlight text-on-highlight shrink-0 mt-0.5"><Check className="size-3.5" strokeWidth={3} /></span>
                    {t}
                  </li>
                ))}
              </ul>
              <ButtonLink to={teachTo} variant="highlight" size="lg" className="mt-10">
                Создать курс <ArrowRight className="size-4" />
              </ButtonLink>
            </div>
            <TaskEditorMock />
          </div>
        </div>
      </section>

      {/* ===================== FAQ ===================== */}
      <section id="faq" className="mx-auto max-w-3xl px-4 sm:px-8 py-20 sm:py-28 scroll-mt-20">
        <SectionHead eyebrow="Вопросы" title="Коротко о главном" center />
        <div className="mt-10 divide-y divide-line border-y border-line">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex items-center justify-between gap-6 cursor-pointer list-none font-bold text-[17px] rounded-lg">
                {q}
                <span className="grid place-items-center size-8 rounded-full border border-line shrink-0 transition group-open:rotate-180 group-open:bg-ink group-open:text-bg group-open:border-ink">
                  <ChevronDown className="size-4" />
                </span>
              </summary>
              <p className="mt-3 pr-14 text-muted leading-relaxed">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ===================== FINAL CTA ===================== */}
      <section className="px-3 sm:px-6 pb-6">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[32px] sm:rounded-[44px] bg-highlight text-on-highlight px-6 sm:px-14 py-14 sm:py-20">
          <div className="absolute inset-0 opacity-[0.12] [background-image:radial-gradient(#121117_1.2px,transparent_1.2px)] [background-size:18px_18px]" aria-hidden />
          <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-10">
            <h2 className="text-[36px] sm:text-[56px] leading-[1.02] font-bold tracking-[-0.045em] max-w-2xl">
              Наведите курсор.<br />Решите первую задачу.
            </h2>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link to={learnTo} className="inline-flex items-center justify-center gap-2 h-14 px-7 rounded-2xl bg-ink text-bg font-bold transition hover:-translate-y-0.5">
                Начать решать <ArrowRight className="size-4" />
              </Link>
              <Link to={teachTo} className="inline-flex items-center justify-center gap-2 h-14 px-7 rounded-2xl border-2 border-ink font-bold transition hover:bg-ink hover:text-bg">
                Стать автором
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer>
        <div className="mx-auto max-w-6xl px-4 sm:px-8 py-10 flex flex-col sm:flex-row gap-6 sm:items-center justify-between text-sm text-muted">
          <div className="flex items-center gap-4">
            <Brand />
            <span>© {new Date().getFullYear()}</span>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 font-semibold" aria-label="Подвал">
            <Link to="/courses" className="hover:text-ink">Каталог</Link>
            <a href="#teachers" className="hover:text-ink">Преподавателям</a>
            <Link to="/verify" className="hover:text-ink">Проверка сертификата</Link>
            <a href="#faq" className="hover:text-ink">Вопросы</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/* ---------------- Header ---------------- */
function Header() {
  const session = useSession();
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-bg/75 backdrop-blur-xl supports-[backdrop-filter]:bg-bg/60">
      <div className="mx-auto max-w-6xl flex items-center justify-between gap-4 px-4 sm:px-8 h-16">
        <Brand />
        <nav className="hidden md:flex items-center gap-1 text-sm font-semibold text-muted" aria-label="Разделы">
          {[
            ['#how', 'Как это работает'],
            ['#features', 'Возможности'],
            ['#teachers', 'Преподавателям'],
            ['#faq', 'Вопросы'],
          ].map(([href, label]) => (
            <a key={href} href={href} className="h-9 px-3 inline-flex items-center rounded-xl hover:text-ink hover:bg-surface-2 transition">
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          {session ? (
            <ButtonLink to={session.role === 'STUDENT' ? '/learning' : session.role === 'TEACHER' ? '/teaching' : '/courses'} size="sm">Мой кабинет</ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost" size="sm" className="hidden sm:inline-flex">Войти</ButtonLink>
              <ButtonLink to="/register" size="sm">Начать</ButtonLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/* ---------------- Hero pieces ---------------- */
function AudienceCta({ to, icon, title, text, primary }: { to: string; icon: ReactNode; title: string; text: string; primary?: boolean }) {
  return (
    <Link
      to={to}
      className={cx(
        'group flex items-center gap-4 rounded-2xl p-4 pr-5 border transition duration-300 hover:-translate-y-0.5',
        primary ? 'bg-ink text-bg border-ink hover:shadow-pop' : 'bg-surface border-line hover:border-ink shadow-card',
      )}
    >
      <span className={cx('grid place-items-center size-11 rounded-xl shrink-0', primary ? 'bg-highlight text-on-highlight' : 'bg-accent-soft text-accent')}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block font-bold text-[16px]">{title}</span>
        <span className={cx('block text-sm', primary ? 'opacity-70' : 'text-muted')}>{text}</span>
      </span>
      <ArrowUpRight className="size-5 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
    </Link>
  );
}

/** Коллаж из интерфейса тренажёра: редактор с тестами, подсказка и «живой» курсор. */
function HeroCollage() {
  const code: [string, string][] = [
    ['def', ' two_sum(nums, target):'],
    ['', '    for i in range(len(nums)):'],
    ['', '        for j in range(i + 1, len(nums)):'],
    ['', '            if nums[i] + nums[j] == target:'],
    ['', '                return [i, j]'],
  ];
  const tests: { label: string; ok: boolean; note?: string; hidden?: boolean }[] = [
    { label: 'two_sum([2,7,11,15], 9)', ok: true },
    { label: 'two_sum([3,2,4], 6)', ok: true },
    { label: 'two_sum([3,3], 6)', ok: true },
    { label: 'Скрытый тест №4', ok: false, note: 'Лимит 2,5 с', hidden: true },
  ];
  return (
    <div className="relative h-[480px] sm:h-[560px] animate-rise [animation-delay:120ms]" aria-hidden>
      {/* Редактор + тесты */}
      <div className="absolute right-0 top-6 w-full sm:w-[450px] rounded-3xl bg-surface border border-line shadow-pop overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-line">
          <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-accent-soft text-accent text-[11px] font-bold">Python</span>
          <span className="font-mono text-xs text-muted">two_sum()</span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <span className="size-2 rounded-full bg-success" /> Среда готова
          </span>
        </div>
        <div className="bg-surface-2 px-4 py-4 font-mono text-[12.5px] leading-[1.7] text-ink overflow-hidden">
          {code.map(([kw, rest], i) => (
            <div key={i} className="flex gap-4 whitespace-pre">
              <span className="w-3 text-right text-faint select-none">{i + 1}</span>
              <span>
                {kw && <span className="text-accent font-semibold">{kw}</span>}
                {rest}
              </span>
            </div>
          ))}
        </div>
        <div className="p-4 space-y-1.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-extrabold">Пройдено 3 из 4</span>
            <span className="flex gap-1">
              {tests.map((t, i) => (
                <span key={i} className={cx('h-1.5 w-8 rounded-full', t.ok ? 'bg-success' : 'bg-danger')} />
              ))}
            </span>
          </div>
          {tests.map((t) => (
            <div key={t.label} className={cx('flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-[12px]', t.ok ? 'border-line' : 'border-danger/40 bg-danger-soft/50')}>
              <span className={cx('grid place-items-center size-5 rounded-full shrink-0', t.ok ? 'bg-success text-on-success' : 'bg-danger text-bg')}>
                {t.ok ? <Check className="size-3" strokeWidth={3} /> : <Clock className="size-3" />}
              </span>
              {t.hidden ? (
                <span className="inline-flex items-center gap-1 font-semibold text-muted"><EyeOff className="size-3" /> {t.label}</span>
              ) : (
                <span className="font-mono truncate">{t.label}</span>
              )}
              {t.note && <span className="ml-auto font-bold text-danger">{t.note}</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Подсказка */}
      <div className="hidden sm:block absolute -left-4 bottom-0 w-[250px] rounded-2xl bg-surface border border-line shadow-pop p-4 animate-float motion-reduce:animate-none">
        <div className="flex items-center gap-2">
          <span className="grid place-items-center size-7 rounded-lg bg-highlight text-on-highlight"><Lightbulb className="size-3.5" /></span>
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Подсказка 1 · направление</span>
        </div>
        <div className="mt-2.5 text-[13px] leading-snug">Для каждого числа нужна пара target − x. Как быстро проверить, встречалось ли оно раньше?</div>
      </div>

      {/* Решено */}
      <div className="absolute right-3 bottom-2 sm:right-auto sm:bottom-auto sm:-left-2 sm:top-0 w-[210px] rounded-2xl bg-highlight text-on-highlight p-4 shadow-pop rotate-[-4deg] animate-float [animation-delay:-3s] motion-reduce:animate-none">
        <div className="flex items-center gap-2 font-display text-sm font-bold">
          <Award className="size-5" /> Задача решена
        </div>
        <div className="mt-2 font-mono text-[11px] opacity-75">4/4 теста · O(n) · 1 подсказка</div>
      </div>

      {/* «Живой» курсор */}
      <div className="hidden sm:block absolute right-[10%] top-[58%] animate-pointer motion-reduce:animate-none">
        <MousePointer2 className="size-7 fill-ink text-bg drop-shadow-lg" strokeWidth={1.5} />
        <span className="ml-5 -mt-1 inline-block h-6 px-2.5 leading-6 rounded-full bg-ink text-bg text-[11px] font-bold whitespace-nowrap">Вы</span>
      </div>
    </div>
  );
}

/* ---------------- How it works: две вкладки ---------------- */
function HowItWorks() {
  const [tab, setTab] = useState<'learn' | 'teach'>('learn');
  const steps = tab === 'learn' ? STUDENT_STEPS : TEACHER_STEPS;
  const tabs = [
    { id: 'learn' as const, label: 'Я учусь', icon: BookOpen },
    { id: 'teach' as const, label: 'Я преподаю', icon: Sparkles },
  ];
  return (
    <section id="how" className="mx-auto max-w-6xl px-4 sm:px-8 pt-20 sm:pt-28 scroll-mt-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
        <SectionHead eyebrow="Как это работает" title="От теории до решённой задачи" />
        <div role="tablist" aria-label="Для кого" className="inline-flex p-1 rounded-2xl bg-surface-2 self-start lg:self-auto">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls="how-panel"
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  const next = tab === 'learn' ? 'teach' : 'learn';
                  setTab(next);
                  document.getElementById(`tab-${next}`)?.focus();
                }
              }}
              className={cx('inline-flex items-center gap-2 h-11 px-5 rounded-xl text-sm font-bold transition', tab === id ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink')}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      <ol id="how-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-rise">
        {steps.map(({ title, text }, i) => (
          <li key={title} className="relative rounded-3xl border border-line bg-surface p-6 shadow-card">
            <div className="flex items-center justify-between">
              <span className={cx('grid place-items-center size-11 rounded-2xl font-display text-lg font-bold', i === 2 ? 'bg-highlight text-on-highlight' : 'bg-ink text-bg')}>{i + 1}</span>
              {i < 3 && <ArrowRight className="hidden lg:block size-5 text-faint" />}
            </div>
            <h3 className="mt-8 font-bold text-lg">{title}</h3>
            <p className="mt-2 text-sm text-muted leading-relaxed">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------------- Teachers: макет редактора задачи ---------------- */
function TaskEditorMock() {
  const rows = [
    ['[2, 7, 11, 15], 9', '[0, 1]', false],
    ['[3, 2, 4], 6', '[1, 2]', false],
    ['[3, 3], 6', '[0, 1]', true],
  ] as const;
  return (
    <div className="relative" aria-hidden>
      <div className="rounded-3xl bg-surface text-ink border border-line shadow-pop overflow-hidden rotate-[1.5deg]">
        <div className="flex items-center gap-1 p-1.5 m-3 rounded-xl bg-surface-2 w-max text-sm font-semibold">
          <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-muted"><BookOpen className="size-3.5" /> Теория</span>
          <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-surface shadow-card"><Code2 className="size-3.5" /> Задача с автопроверкой</span>
        </div>
        <div className="px-5 sm:px-6 pb-6 space-y-4">
          <div className="font-display text-lg font-semibold tracking-[-0.02em]">Задача: сумма двух</div>
          <div>
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-[10px] font-bold uppercase tracking-wide text-faint mb-1.5">
              <span>Аргументы</span>
              <span>Ожидается</span>
              <span>Скрыт</span>
            </div>
            <div className="space-y-1.5">
              {rows.map(([a, e, h]) => (
                <div key={a} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                  <span className="h-8 px-2.5 inline-flex items-center rounded-lg border border-line font-mono text-[12px] truncate">{a}</span>
                  <span className="h-8 px-2.5 inline-flex items-center rounded-lg border border-line font-mono text-[12px] bg-highlight/25">{e}</span>
                  <span className={cx('grid place-items-center size-5 rounded border', h ? 'bg-accent border-accent text-on-accent' : 'border-line')}>{h && <Check className="size-3" strokeWidth={3} />}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-surface-2 border border-line p-3.5">
            <div className="flex items-center gap-2 text-sm font-extrabold"><FlaskConical className="size-4 text-accent" /> Эталонное решение</div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-highlight text-on-highlight text-xs font-bold"><Wand2 className="size-3.5" /> Подставить ответы эталона</span>
              <span className="text-xs font-bold text-success">Совпало 3 из 3</span>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute -left-4 sm:-left-8 -bottom-6 rounded-2xl bg-ink text-bg px-4 py-3 shadow-pop -rotate-3 flex items-center gap-3">
        <span className="grid place-items-center size-9 rounded-xl bg-highlight text-on-highlight"><AlertTriangle className="size-4" /></span>
        <span className="text-sm font-bold">Ошибка в тесте найдена до публикации</span>
      </div>
    </div>
  );
}

/* ---------------- Мелкие блоки ---------------- */
function SectionHead({ eyebrow, title, center }: { eyebrow: string; title: ReactNode; center?: boolean }) {
  return (
    <div className={cx(center && 'text-center')}>
      <div className={cx('inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-accent', center && 'justify-center')}>
        <MousePointer2 className="size-3.5 fill-accent" /> {eyebrow}
      </div>
      <h2 className="mt-4 text-[30px] sm:text-[44px] leading-[1.06] font-bold tracking-[-0.04em] max-w-3xl">{title}</h2>
    </div>
  );
}

function Bento({ className, children, dark }: { className?: string; children: ReactNode; dark?: boolean }) {
  return (
    <div className={cx('relative rounded-3xl border p-6 sm:p-8 overflow-hidden transition duration-300 hover:-translate-y-0.5', dark ? '' : 'bg-surface border-line shadow-card hover:shadow-pop', className)}>
      {children}
    </div>
  );
}

const BentoIcon = ({ children, dark }: { children: ReactNode; dark?: boolean }) => (
  <span className={cx('grid place-items-center size-11 rounded-2xl shrink-0', dark ? 'bg-highlight text-on-highlight' : 'bg-accent-soft text-accent')}>{children}</span>
);

/** Проверка сертификата прямо с лендинга — ведёт на /verify/:номер */
function VerifyForm({ className }: { className?: string }) {
  const navigate = useNavigate();
  const [num, setNum] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = num.trim().toUpperCase();
    navigate(v ? `/verify/${encodeURIComponent(v)}` : '/verify');
  };
  return (
    <form onSubmit={submit} className={cx('flex gap-2', className)}>
      <label htmlFor="landing-verify" className="sr-only">Номер сертификата</label>
      <input
        id="landing-verify"
        value={num}
        onChange={(e) => setNum(e.target.value)}
        placeholder="CERT-XXXXXXXXXXXX"
        className="flex-1 min-w-0 h-11 px-4 rounded-xl bg-bg border border-line font-mono text-sm placeholder:font-sans placeholder:text-faint focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15"
      />
      <button type="submit" className="h-11 px-4 rounded-xl bg-ink text-bg text-sm font-bold hover:bg-accent hover:text-on-accent transition shrink-0">
        Проверить
      </button>
    </form>
  );
}
