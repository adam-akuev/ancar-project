package com.lms.service.ai;

import com.lms.model.Lesson;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.Collections;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * ИИ-наставник: персональная подсказка по коду ученика, которая никогда не содержит готового решения.
 *
 *  1. Промпт: уровни 1 направление → 2 идея → 3 псевдокод словами; подсказка преподавателя — ориентир для модели.
 *  2. Защита: ответ с кодом (HintGuard) не показывается — модель переспрашиваем один раз строже,
 *     затем отдаём подсказку преподавателя.
 *  3. Экономия бесплатного лимита: кэш по «задача + уровень + код + упавший тест» и лимит подсказок ИИ на ученика в день.
 *
 * Метрики (Grafana): kursor_ai_hints_total{outcome=ok|cache|rejected|unavailable|quota|disabled} — чем закончился
 * запрос подсказки ИИ; kursor_ai_code_blocked_total — сколько ответов модели HintGuard не пропустил из-за кода.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AiHintService {

    private static final String[] LEVEL_NAMES = {"направление", "идея", "псевдокод"};
    private static final int CACHE_SIZE = 500;

    private static final String SYSTEM = """
            Вы — наставник в тренажёре программирования. Ваша цель — чтобы ученик решил задачу САМ.
            Жёсткие правила:
            1. Никогда не пишите код: ни решения целиком, ни отдельных строк, ни на каком языке. Никаких блоков кода и markdown.
            2. Пишите по-русски, обращайтесь к ученику на «вы». 2–4 коротких предложения.
            3. Уровень подсказки:
               1 — направление: на что посмотреть и где ошибка, без способа решения;
               2 — идея: какой подход или структура данных помогут;
               3 — псевдокод: до 5 шагов обычными русскими словами, без синтаксиса языка программирования.
            4. Опирайтесь на код ученика: если видна конкретная ошибка, назовите её место словами («в условии цикла», «в начальном значении»).
            5. Не выдавайте ответы на тесты и не раскрывайте подсказки следующих уровней.
            """;

    private static final String STRICT = "\n\nВ прошлый раз в ответе был код — это запрещено. Ответьте только словами, без единой строки кода.";

    private final LlmClient llm;
    private final MeterRegistry meters;

    @Value("${app.llm.daily-limit:20}")
    private int dailyLimit;

    private final Map<String, String> cache = Collections.synchronizedMap(new LinkedHashMap<>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, String> e) {
            return size() > CACHE_SIZE;
        }
    });
    /** studentId → [день, сколько запросов к ИИ] */
    private final Map<Long, long[]> usage = new ConcurrentHashMap<>();

    /** Ряды счётчиков с нулём заранее — чтобы increase() в Grafana видел первое событие */
    @jakarta.annotation.PostConstruct
    void registerMetrics() {
        for (String outcome : new String[]{"ok", "cache", "rejected", "unavailable", "quota", "disabled"}) {
            meters.counter("kursor.ai.hints", "outcome", outcome);
        }
        meters.counter("kursor.ai.code.blocked");
    }

    /**
     * @param checkResult текстовый разбор упавшего теста (тот же, что видит ученик)
     * @param teacherHint подсказка преподавателя этого уровня
     * @return текст подсказки ИИ или пусто — тогда показываем подсказку преподавателя
     */
    public Optional<String> hint(Long userId, Lesson lesson, int level, String code, String checkResult, String teacherHint) {
        if (!llm.enabled()) return outcome("disabled", null);

        String student = code == null ? "" : code.strip();
        String key = lesson.getId() + "|" + level + "|" + sha(student + "\u0000" + checkResult);
        String cached = cache.get(key);
        if (cached != null) return outcome("cache", cached);

        if (!takeQuota(userId)) {
            log.info("Ученик {} исчерпал дневной лимит подсказок ИИ ({})", userId, dailyLimit);
            return outcome("quota", null);
        }

        String prompt = prompt(lesson, level, student, checkResult, teacherHint);
        for (int attempt = 0; attempt < 2; attempt++) {
            Optional<String> answer = llm.chat(SYSTEM + (attempt > 0 ? STRICT : ""), prompt);
            if (answer.isEmpty()) return outcome("unavailable", null); // API недоступно — повтор не поможет
            String text = HintGuard.tidy(answer.get());
            if (!HintGuard.leaksCode(text, lesson.getFunctionName())) {
                cache.put(key, text);
                return outcome("ok", text);
            }
            meters.counter("kursor.ai.code.blocked").increment();
            log.info("Подсказка ИИ к уроку {} содержала код и отклонена (попытка {})", lesson.getId(), attempt + 1);
        }
        return outcome("rejected", null);
    }

    private Optional<String> outcome(String outcome, String text) {
        meters.counter("kursor.ai.hints", "outcome", outcome).increment();
        return Optional.ofNullable(text);
    }

    private String prompt(Lesson lesson, int level, String code, String checkResult, String teacherHint) {
        return """
                Задача «%s» (язык: %s, функция %s):
                %s

                Код ученика:
                %s

                Результат проверки: %s

                Подсказка преподавателя для этого уровня (ориентир, перескажите своими словами применительно к коду ученика):
                %s

                Нужна подсказка уровня %d — %s.
                """.formatted(
                lesson.getTitle(), lesson.getLanguage(), lesson.getFunctionName(),
                truncate(lesson.getContent(), 3000),
                code.isEmpty() ? "(пока пусто)" : truncate(code, 6000),
                checkResult.isBlank() ? "код ещё не запускали" : checkResult.strip(),
                teacherHint,
                level, LEVEL_NAMES[level - 1]);
    }

    private boolean takeQuota(Long userId) {
        long today = LocalDate.now().toEpochDay();
        long[] u = usage.compute(userId == null ? -1L : userId, (k, v) -> v == null || v[0] != today ? new long[]{today, 0} : v);
        synchronized (u) {
            if (u[1] >= dailyLimit) return false;
            u[1]++;
            return true;
        }
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "\n…";
    }

    private static String sha(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return Integer.toHexString(s.hashCode());
        }
    }
}
