package com.lms.service;

import com.lms.dto.practice.PracticeDtos.CourseStats;
import com.lms.dto.practice.PracticeDtos.TaskStats;
import com.lms.model.Lesson;
import com.lms.model.LessonType;
import com.lms.model.Submission;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class PracticeStatsCalculatorTest {

    private static final LocalDateTime T0 = LocalDateTime.of(2026, 12, 1, 10, 0);
    private final List<Submission> subs = new ArrayList<>();
    private int minute = 0;

    private void attempt(long student, long lesson, int passed, int total, int hints) {
        Submission s = new Submission();
        s.setStudentId(student);
        s.setLessonId(lesson);
        s.setPassed(passed);
        s.setTotal(total);
        s.setHintsUsed(hints);
        s.setCode("код " + minute);
        s.setCreatedAt(T0.plusMinutes(minute++));
        subs.add(s);
    }

    private static Lesson task(long id, String title) {
        return Lesson.builder().id(id).title(title).type(LessonType.PRACTICE).language("python").build();
    }

    @Test
    void countsSolvedAttemptsHintsAndStuck() {
        // Задача 1: ученик 1 решил со 2-й попытки (и потом ещё раз отправил), ученик 2 застрял после 3 попыток
        attempt(1, 1, 2, 4, 0);
        attempt(1, 1, 4, 4, 1);
        attempt(1, 1, 4, 4, 1);
        attempt(2, 1, 1, 4, 0);
        attempt(2, 1, 3, 4, 2);
        attempt(2, 1, 3, 4, 3);
        // Задача 2: ученик 2 решил с первого раза
        attempt(2, 2, 3, 3, 0);

        CourseStats stats = PracticeStatsCalculator.compute(
                List.of(task(1, "Сумма двух"), task(2, "Палиндром"), task(3, "Скобки")),
                subs, Map.of(2L, "Анна Смирнова"));

        assertEquals(2, stats.activeStudents());
        assertEquals(7, stats.submissions());

        TaskStats t1 = stats.tasks().get(0);
        assertEquals(2, t1.students());
        assertEquals(1, t1.solved());
        assertEquals(2.5, t1.avgAttempts()); // (2 до успеха + 3) / 2
        assertEquals(2.0, t1.avgHints());    // (1 + 3) / 2

        TaskStats t2 = stats.tasks().get(1);
        assertEquals(1, t2.solved());
        assertEquals(1.0, t2.avgAttempts());

        TaskStats t3 = stats.tasks().get(2);
        assertEquals(0, t3.students());
        assertEquals(0.0, t3.avgAttempts());

        assertEquals(1, stats.stuck().size());
        var stuck = stats.stuck().get(0);
        assertEquals("Анна Смирнова", stuck.name());
        assertEquals("Сумма двух", stuck.lessonTitle());
        assertEquals(3, stuck.attempts());
        assertEquals(3, stuck.bestPassed());
        assertEquals("код 5", stuck.lastCode());
    }

    @Test
    void unknownNameFallsBackToId() {
        attempt(7, 1, 0, 2, 0);
        attempt(7, 1, 1, 2, 0);
        CourseStats stats = PracticeStatsCalculator.compute(List.of(task(1, "Задача")), subs, Map.of());
        assertEquals("Ученик №7", stats.stuck().get(0).name());
    }

    @Test
    void singleFailedAttemptIsNotStuck() {
        attempt(1, 1, 0, 2, 0);
        CourseStats stats = PracticeStatsCalculator.compute(List.of(task(1, "Задача")), subs, Map.of());
        assertTrue(stats.stuck().isEmpty());
        assertEquals(0, stats.tasks().get(0).solved());
    }
}
