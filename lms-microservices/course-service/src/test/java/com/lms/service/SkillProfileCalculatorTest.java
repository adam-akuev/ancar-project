package com.lms.service;

import com.lms.dto.practice.PracticeDtos.CourseSkill;
import com.lms.dto.practice.PracticeDtos.SkillProfile;
import com.lms.model.Course;
import com.lms.model.Lesson;
import com.lms.model.LessonType;
import com.lms.model.Submission;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class SkillProfileCalculatorTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 10);
    private final Course python = Course.builder().id(1L).title("Python").build();
    private final Course java = Course.builder().id(2L).title("Java").build();
    private final List<Submission> subs = new ArrayList<>();

    private static Lesson task(long id, String lang) {
        return Lesson.builder().id(id).title("Задача " + id).type(LessonType.PRACTICE).language(lang).build();
    }

    private void attempt(long lesson, int passed, int total, int hints, int daysAgo) {
        Submission s = new Submission();
        s.setStudentId(1L);
        s.setLessonId(lesson);
        s.setPassed(passed);
        s.setTotal(total);
        s.setHintsUsed(hints);
        s.setCreatedAt(TODAY.minusDays(daysAgo).atTime(12, subs.size()));
        subs.add(s);
    }

    private SkillProfile run() {
        Map<Long, List<Lesson>> tasks = Map.of(
                1L, List.of(task(11, "python"), task(12, "python"), task(13, "python")),
                2L, List.of(task(21, "java"), task(22, "java")));
        return SkillProfileCalculator.compute(List.of(python, java), tasks, subs, TODAY);
    }

    @Test
    void classifiesTasksPerCourseAndLanguage() {
        attempt(11, 4, 4, 0, 3);                                            // уверенно
        attempt(12, 1, 4, 0, 2); attempt(12, 2, 4, 1, 2); attempt(12, 4, 4, 1, 1); // с трудом
        attempt(21, 1, 3, 0, 0);                                            // не решена
        SkillProfile p = run();

        assertEquals(2, p.solvedTasks());
        assertEquals(5, p.submissions());
        CourseSkill py = p.courses().get(0);
        assertEquals(3, py.tasks());
        assertEquals(1, py.confident());
        assertEquals(1, py.struggled());
        assertEquals(0, py.unsolved());
        CourseSkill jv = p.courses().get(1);
        assertEquals(1, jv.unsolved());
        assertEquals("python", p.languages().get(0).language());
        assertEquals(2, p.languages().get(0).solved());
        assertEquals(1, p.languages().get(1).attempted());
    }

    @Test
    void streaksAndActivity() {
        attempt(11, 1, 4, 0, 6);
        attempt(11, 1, 4, 0, 5);  // серия 2 дня в прошлом
        attempt(11, 2, 4, 0, 2);
        attempt(11, 3, 4, 0, 1);
        attempt(11, 4, 4, 0, 0);  // текущая серия 3 дня
        SkillProfile p = run();
        assertEquals(3, p.streakDays());
        assertEquals(3, p.bestStreak());
        assertEquals(5, p.activeDays());
        assertEquals(SkillProfileCalculator.ACTIVITY_DAYS, p.activity().size());
        assertEquals(TODAY, p.activity().get(p.activity().size() - 1).date());
        assertEquals(1, p.activity().get(p.activity().size() - 1).solved());
    }

    @Test
    void yesterdayKeepsStreakAndEmptyProfileIsZero() {
        assertEquals(0, run().streakDays());
        attempt(11, 1, 4, 0, 1);
        assertEquals(1, run().streakDays(), "вчерашняя серия ещё не потеряна");
    }
}
