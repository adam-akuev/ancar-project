package com.lms.service;

import com.lms.dto.practice.PracticeDtos.*;
import com.lms.model.Course;
import com.lms.model.Lesson;
import com.lms.model.Submission;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Профиль навыков ученика по его попыткам. Чистая функция без БД (правила продублированы в mock:
 * /api/practice/me/skills в lms-web/src/mock/server.ts).
 *
 *  - задача решена «уверенно»: решена с 1–2 попытки без подсказок; «с трудом»: ≥ 3 попыток или подсказка;
 *  - серия — подряд идущие дни с попытками, заканчивающиеся сегодня или вчера (вчерашняя ещё не потеряна);
 *  - календарь — последние ACTIVITY_DAYS дней, включая сегодня.
 */
public final class SkillProfileCalculator {

    static final int ACTIVITY_DAYS = 84; // 12 недель

    private SkillProfileCalculator() {}

    /**
     * @param courses     курсы ученика (записан или пробовал задачи) в нужном порядке
     * @param courseTasks задачи по каждому курсу
     */
    public static SkillProfile compute(List<Course> courses, Map<Long, List<Lesson>> courseTasks, List<Submission> submissions, LocalDate today) {
        Map<Long, Lesson> lessonById = courseTasks.values().stream().flatMap(List::stream)
                .collect(Collectors.toMap(Lesson::getId, l -> l, (a, b) -> a));
        Map<Long, List<Submission>> byLesson = submissions.stream()
                .sorted(Comparator.comparing(Submission::getCreatedAt))
                .collect(Collectors.groupingBy(Submission::getLessonId, LinkedHashMap::new, Collectors.toList()));

        // Итог по каждой задаче: 0 — не решена, 1 — уверенно, 2 — с трудом
        Map<Long, Integer> outcome = new HashMap<>();
        for (var e : byLesson.entrySet()) {
            List<Submission> own = e.getValue();
            int first = -1;
            for (int i = 0; i < own.size(); i++) if (PracticeStatsCalculator.isSolved(own.get(i))) { first = i; break; }
            if (first < 0) { outcome.put(e.getKey(), 0); continue; }
            int hints = own.subList(0, first + 1).stream().mapToInt(Submission::getHintsUsed).max().orElse(0);
            outcome.put(e.getKey(), first + 1 >= ReviewScheduler.HARD_ATTEMPTS || hints > 0 ? 2 : 1);
        }

        int solved = (int) outcome.values().stream().filter(v -> v > 0).count();

        // Курсы
        List<CourseSkill> courseSkills = new ArrayList<>();
        for (Course c : courses) {
            List<Lesson> tasks = courseTasks.getOrDefault(c.getId(), List.of());
            int confident = 0, struggled = 0, unsolved = 0;
            for (Lesson t : tasks) {
                Integer o = outcome.get(t.getId());
                if (o == null) continue;
                if (o == 1) confident++; else if (o == 2) struggled++; else unsolved++;
            }
            courseSkills.add(new CourseSkill(c.getId(), c.getTitle(), tasks.size(), confident, struggled, unsolved));
        }

        // Языки
        Map<String, int[]> lang = new TreeMap<>();
        for (var e : outcome.entrySet()) {
            Lesson l = lessonById.get(e.getKey());
            if (l == null || l.getLanguage() == null) continue;
            int[] v = lang.computeIfAbsent(l.getLanguage(), k -> new int[2]);
            v[1]++;
            if (e.getValue() > 0) v[0]++;
        }
        List<LanguageSkill> languages = lang.entrySet().stream()
                .map(e -> new LanguageSkill(e.getKey(), e.getValue()[0], e.getValue()[1]))
                .sorted(Comparator.comparingInt(LanguageSkill::solved).reversed())
                .toList();

        // Календарь и серии
        Map<LocalDate, int[]> perDay = new TreeMap<>();
        for (Submission s : submissions) {
            int[] v = perDay.computeIfAbsent(s.getCreatedAt().toLocalDate(), d -> new int[2]);
            v[0]++;
            if (PracticeStatsCalculator.isSolved(s)) v[1]++;
        }
        List<DayActivity> activity = new ArrayList<>();
        for (int i = ACTIVITY_DAYS - 1; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            int[] v = perDay.getOrDefault(d, new int[2]);
            activity.add(new DayActivity(d, v[0], v[1]));
        }
        int best = 0, run = 0;
        LocalDate prev = null;
        for (LocalDate d : perDay.keySet()) {
            run = prev != null && prev.plusDays(1).equals(d) ? run + 1 : 1;
            best = Math.max(best, run);
            prev = d;
        }
        int streak = 0;
        LocalDate cursor = perDay.containsKey(today) ? today : today.minusDays(1);
        while (perDay.containsKey(cursor)) {
            streak++;
            cursor = cursor.minusDays(1);
        }

        return new SkillProfile(solved, submissions.size(), perDay.size(), streak, best, activity, languages, courseSkills);
    }
}
