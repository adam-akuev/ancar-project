package com.lms.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Попытка решения задачи: сколько тестов прошло и сколько подсказок взято */
@Entity
@Table(name = "submissions", indexes = @Index(columnList = "student_id, lesson_id"))
@Getter
@Setter
@NoArgsConstructor
public class Submission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "student_id", nullable = false)
    private Long studentId;

    @Column(name = "lesson_id", nullable = false)
    private Long lessonId;

    @Column(columnDefinition = "TEXT")
    private String code;

    private int passed;
    private int total;
    private int hintsUsed;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}
