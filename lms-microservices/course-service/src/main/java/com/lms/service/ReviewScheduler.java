package com.lms.service;

import com.lms.dto.practice.PracticeDtos.ReviewItem;
import com.lms.dto.practice.PracticeDtos.ReviewResponse;
import com.lms.model.Lesson;
import com.lms.model.Submission;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Интервальное повторение задач ученика по его попыткам. Чистая функция без БД.
 *
 * Правила (одинаковые с mock: /api/practice/review в lms-web/src/mock/server.ts):
 *  - не решена (есть попытки, но ни одна не прошла все тесты) → повторить сейчас;
 *  - решена легко (1–2 попытки и без подсказок) → не повторяем;
 *  - решена с трудом (≥ 3 попыток или открыта подсказка) → повтор через 1, 3, 7 дней
 *    от последнего успешного решения; успешный повтор — решение не раньше чем через 12 ч после предыдущего;
 *    после трёх успешных повторов задача усвоена;
 *  - последняя попытка после решения провалилась → повторить сейчас.
 */
public final class ReviewScheduler {

    static final int[] INTERVAL_DAYS = {1, 3, 7};
    static final int HARD_ATTEMPTS = 3;
    static final Duration MIN_GAP = Duration.ofHours(12);
    static final int UPCOMING_LIMIT = 5;

    private ReviewScheduler() {}

    public static ReviewResponse compute(Map<Long, Lesson> lessons, List<Submission> submissions, LocalDateTime now) {
        Map<Long, List<Submission>> byLesson = submissions.stream()
                .filter(s -> lessons.containsKey(s.getLessonId()))
                .sorted(Comparator.comparing(Submission::getCreatedAt))
                .collect(Collectors.groupingBy(Submission::getLessonId, LinkedHashMap::new, Collectors.toList()));

        List<ReviewItem> due = new ArrayList<>();
        List<ReviewItem> upcoming = new ArrayList<>();

        for (var e : byLesson.entrySet()) {
            Lesson lesson = lessons.get(e.getKey());
            List<Submission> own = e.getValue();
            Submission last = own.get(own.size() - 1);

            int firstSolved = -1;
            for (int i = 0; i < own.size(); i++) if (PracticeStatsCalculator.isSolved(own.get(i))) { firstSolved = i; break; }

            if (firstSolved < 0) {
                int best = own.stream().mapToInt(Submission::getPassed).max().orElse(0);
                due.add(item(lesson, "Не решена: лучший результат " + best + " из " + last.getTotal(), last.getCreatedAt()));
                continue;
            }

            int attempts = firstSolved + 1;
            int hints = own.subList(0, attempts).stream().mapToInt(Submission::getHintsUsed).max().orElse(0);
            if (attempts < HARD_ATTEMPTS && hints == 0) continue; // решена легко

            // Успешные повторы после первого решения
            LocalDateTime lastSolvedAt = own.get(firstSolved).getCreatedAt();
            int reviews = 0;
            for (int i = firstSolved + 1; i < own.size(); i++) {
                Submission s = own.get(i);
                if (PracticeStatsCalculator.isSolved(s) && !s.getCreatedAt().isBefore(lastSolvedAt.plus(MIN_GAP))) {
                    reviews++;
                    lastSolvedAt = s.getCreatedAt();
                } else if (PracticeStatsCalculator.isSolved(s)) {
                    lastSolvedAt = s.getCreatedAt(); // перерешал в тот же день — интервал считаем от последнего раза
                }
            }

            if (!PracticeStatsCalculator.isSolved(last)) {
                due.add(item(lesson, "Повтор не удался — попробуйте ещё раз", last.getCreatedAt()));
                continue;
            }
            if (reviews >= INTERVAL_DAYS.length) continue; // усвоена

            String why = reviews > 0
                    ? "Повтор " + (reviews + 1) + " из " + INTERVAL_DAYS.length
                    : hints > 0 ? "Решена с подсказкой" : "Решена с " + attempts + "-й попытки";
            LocalDateTime dueAt = lastSolvedAt.plusDays(INTERVAL_DAYS[reviews]);
            (dueAt.isAfter(now) ? upcoming : due).add(item(lesson, why, dueAt));
        }

        due.sort(Comparator.comparing(ReviewItem::dueAt));
        upcoming.sort(Comparator.comparing(ReviewItem::dueAt));
        return new ReviewResponse(due, upcoming.stream().limit(UPCOMING_LIMIT).toList());
    }

    private static ReviewItem item(Lesson l, String reason, LocalDateTime dueAt) {
        Long courseId = l.getCourse() != null ? l.getCourse().getId() : null;
        String courseTitle = l.getCourse() != null ? l.getCourse().getTitle() : null;
        return new ReviewItem(l.getId(), l.getTitle(), courseId, courseTitle, l.getLanguage(), reason, dueAt);
    }
}
