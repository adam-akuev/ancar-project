package com.lms.service;

import com.lms.dto.practice.PracticeDtos.CourseStats;
import com.lms.dto.practice.PracticeDtos.StuckStudent;
import com.lms.dto.practice.PracticeDtos.TaskStats;
import com.lms.model.Lesson;
import com.lms.model.Submission;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Метрики задач курса по попыткам учеников. Чистая функция без БД — удобно тестировать.
 *
 * Правила:
 *  - задача решена учеником, если хотя бы в одной попытке пройдены все тесты (passed == total > 0);
 *  - попытки у решивших считаются до первого успеха включительно, у остальных — все;
 *  - подсказки — максимум hintsUsed по попыткам ученика (счётчик растёт внутри сессии);
 *  - «застрял» — не решил и сделал не меньше STUCK_MIN_ATTEMPTS попыток.
 */
public final class PracticeStatsCalculator {

    static final int STUCK_MIN_ATTEMPTS = 2;
    static final int STUCK_LIMIT = 20;

    private PracticeStatsCalculator() {}

    /**
     * @param tasks       задачи курса в порядке курса
     * @param submissions попытки по этим задачам, в порядке времени
     * @param names       id ученика → имя (может быть неполным)
     */
    public static CourseStats compute(List<Lesson> tasks, List<Submission> submissions, Map<Long, String> names) {
        Map<Long, List<Submission>> byLesson = submissions.stream()
                .sorted(Comparator.comparing(Submission::getCreatedAt))
                .collect(Collectors.groupingBy(Submission::getLessonId, LinkedHashMap::new, Collectors.toList()));

        List<TaskStats> taskStats = new ArrayList<>();
        List<StuckStudent> stuck = new ArrayList<>();

        for (Lesson task : tasks) {
            List<Submission> subs = byLesson.getOrDefault(task.getId(), List.of());
            Map<Long, List<Submission>> byStudent = subs.stream()
                    .collect(Collectors.groupingBy(Submission::getStudentId, LinkedHashMap::new, Collectors.toList()));

            int solved = 0;
            double attemptsSum = 0;
            double hintsSum = 0;
            for (var e : byStudent.entrySet()) {
                List<Submission> own = e.getValue();
                int firstSolved = -1;
                for (int i = 0; i < own.size(); i++) {
                    if (isSolved(own.get(i))) { firstSolved = i; break; }
                }
                int attempts = firstSolved >= 0 ? firstSolved + 1 : own.size();
                int hints = own.stream().mapToInt(Submission::getHintsUsed).max().orElse(0);
                attemptsSum += attempts;
                hintsSum += hints;
                if (firstSolved >= 0) {
                    solved++;
                } else if (own.size() >= STUCK_MIN_ATTEMPTS) {
                    Submission last = own.get(own.size() - 1);
                    int best = own.stream().mapToInt(Submission::getPassed).max().orElse(0);
                    stuck.add(new StuckStudent(e.getKey(), names.getOrDefault(e.getKey(), "Ученик №" + e.getKey()),
                            task.getId(), task.getTitle(), own.size(), best, last.getTotal(), hints, last.getCreatedAt(), last.getCode()));
                }
            }
            int students = byStudent.size();
            taskStats.add(new TaskStats(task.getId(), task.getTitle(), task.getLanguage(), students, solved,
                    students == 0 ? 0 : round1(attemptsSum / students),
                    students == 0 ? 0 : round1(hintsSum / students),
                    subs.size()));
        }

        stuck.sort(Comparator.comparingInt(StuckStudent::attempts).reversed().thenComparing(StuckStudent::lastAt, Comparator.reverseOrder()));
        int active = (int) submissions.stream().map(Submission::getStudentId).distinct().count();
        return new CourseStats(active, submissions.size(), taskStats, stuck.stream().limit(STUCK_LIMIT).toList());
    }

    static boolean isSolved(Submission s) {
        return s.getTotal() > 0 && s.getPassed() >= s.getTotal();
    }

    private static double round1(double v) {
        return Math.round(v * 10) / 10.0;
    }
}
