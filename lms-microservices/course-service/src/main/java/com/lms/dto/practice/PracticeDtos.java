package com.lms.dto.practice;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/** DTO практики. Типы на фронте: lms-web/src/api/types.ts */
public final class PracticeDtos {
    private PracticeDtos() {}

    public record SubmissionRequest(
            @NotNull @Size(max = 100_000) String code,
            @Min(0) int passed,
            @Min(0) int total,
            @Min(0) int hintsUsed
    ) {}

    public record SubmissionResponse(Long id, Long lessonId, String code, int passed, int total, int hintsUsed, LocalDateTime createdAt) {}

    /** Запуск кода на сервере (сейчас только Java): аргументы каждого теста */
    public record RunRequest(
            @NotBlank String language,
            @NotBlank @Size(max = 50_000) String code,
            @NotBlank String functionName,
            @NotNull @Size(max = 100) List<List<Object>> args
    ) {}

    /** Результат одного теста. Ровно один из вариантов: ok / error / timeout */
    public record RunResult(boolean ok, Object actual, String error, Integer line, String stdout, Double ms, boolean timeout) {
        public static RunResult error(String error, Integer line) {
            return new RunResult(false, null, error, line, "", null, false);
        }
    }

    public record RunResponse(List<RunResult> results) {}

    /** Упавший тест, по которому ученик просит подсказку. Для скрытых тестов args пустые */
    public record FailedTest(List<Object> args, Object expected, Object actual, String error) {}

    public record HintRequest(
            @Min(1) @jakarta.validation.constraints.Max(3) int level,
            FailedTest failedTest,
            /** Текущий код ученика — по нему ИИ-наставник даёт персональную подсказку (необязательно) */
            @Size(max = 50_000) String code
    ) {}

    /** source: ai — подсказка ИИ-наставника (проверена HintGuard), teacher — подсказка из урока */
    public record HintResponse(int level, String text, String source) {}

    /* ---------- аналитика преподавателя: GET /api/practice/courses/{id}/stats ---------- */

    /**
     * Статистика по одной задаче. students — сколько учеников пробовали, solved — сколько решили (все тесты),
     * avgAttempts — попыток на ученика (у решивших — до первого успеха), avgHints — открыто подсказок в среднем.
     */
    public record TaskStats(Long lessonId, String title, String language, int students, int solved, double avgAttempts, double avgHints, int submissions) {}

    /** Ученик, который пробовал задачу несколько раз и не решил её */
    public record StuckStudent(Long studentId, String name, Long lessonId, String lessonTitle, int attempts, int bestPassed, int total, int hintsUsed, LocalDateTime lastAt, String lastCode) {}

    public record CourseStats(int activeStudents, int submissions, List<TaskStats> tasks, List<StuckStudent> stuck) {}

    /* ---------- повторение для ученика: GET /api/practice/review ---------- */

    /** Задача к повторению. dueAt — когда пора повторить; reason — почему она в списке (для ученика) */
    public record ReviewItem(Long lessonId, String lessonTitle, Long courseId, String courseTitle, String language, String reason, LocalDateTime dueAt) {}

    /** due — пора повторить сейчас; upcoming — ближайшие повторы (до 5) */
    public record ReviewResponse(List<ReviewItem> due, List<ReviewItem> upcoming) {}

    /* ---------- профиль навыков ученика: GET /api/practice/me/skills ---------- */

    /** Попытки и решения за день (для календаря активности) */
    public record DayActivity(java.time.LocalDate date, int submissions, int solved) {}

    /** Решено задач на языке */
    public record LanguageSkill(String language, int solved, int attempted) {}

    /**
     * Освоение курса: confident — решены легко (1–2 попытки, без подсказок), struggled — решены с трудом,
     * unsolved — пробовал, но не решил; tasks — всего задач в курсе (остальные не начаты).
     */
    public record CourseSkill(Long courseId, String title, int tasks, int confident, int struggled, int unsolved) {}

    public record SkillProfile(int solvedTasks, int submissions, int activeDays, int streakDays, int bestStreak,
                               List<DayActivity> activity, List<LanguageSkill> languages, List<CourseSkill> courses) {}
}
