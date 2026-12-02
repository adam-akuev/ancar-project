package com.lms.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "lessons")
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class Lesson {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;

    /** Для теории — текст урока, для задачи — условие (Markdown) */
    @Column(columnDefinition = "TEXT")
    private String content;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "course_id")
    private Course course;

    /* ---------- урок-задача с автопроверкой ---------- */

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private LessonType type = LessonType.THEORY;

    /** python | javascript | java */
    private String language;

    /** Имя функции (метода класса Solution для Java), которую вызывают тесты */
    private String functionName;

    @Column(columnDefinition = "TEXT")
    private String starterCode;

    /** JSON: [{ "args": [...], "expected": ..., "hidden": bool }] */
    @Column(columnDefinition = "TEXT")
    private String testsJson;

    /** JSON: ["направление", "идея", "псевдокод"] */
    @Column(columnDefinition = "TEXT")
    private String hintsJson;

    /* ---------- режим «Найди ошибку у ИИ» (необязательный) ---------- */

    /** «Решение от ИИ» с незаметной ошибкой — ученик ищет строку, исправляет и пишет ломающий тест */
    @Column(columnDefinition = "TEXT")
    private String buggyCode;

    /** JSON: номера строк с ошибкой, например [4] */
    @Column(columnDefinition = "TEXT")
    private String bugLinesJson;

    /** Разбор ошибки от преподавателя — показывается ученику в конце */
    @Column(columnDefinition = "TEXT")
    private String bugExplanation;
}
