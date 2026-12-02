package com.lms.dto.lesson;

import com.lms.model.LessonType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

@Schema(description = "Запрос на создание или обновление урока")
public record LessonRequest(
        @NotBlank(message = "Название урока не может быть пустым")
        @Size(min = 3, max = 150, message = "Название урока должно быть от 3 до 150 символов")
        @Schema(description = "Название урока", example = "Введение в Spring Security", requiredMode = Schema.RequiredMode.REQUIRED)
        String title,

        @NotBlank(message = "Контент урока не может быть пустым")
        @Schema(description = "Содержимое урока или условие задачи", example = "В этом уроке мы разберем базовые принципы аутентификации...", requiredMode = Schema.RequiredMode.REQUIRED)
        String content,

        @NotNull(message = "ID курса должен быть обязательно указан")
        @Schema(description = "Идентификатор курса", example = "101", requiredMode = Schema.RequiredMode.REQUIRED)
        Long courseId,

        @Schema(description = "Тип урока: теория или задача с автопроверкой", example = "PRACTICE")
        LessonType type,

        @Pattern(regexp = "python|javascript|java", message = "Язык: python, javascript или java")
        @Schema(description = "Язык задачи", example = "java")
        String language,

        @Pattern(regexp = "[A-Za-z_$][\\w$]*", message = "Имя функции — латиница, цифры и _")
        @Schema(description = "Функция/метод, который вызывают тесты", example = "twoSum")
        String functionName,

        @Schema(description = "Стартовый код для ученика")
        String starterCode,

        @Schema(description = "Тесты задачи")
        List<TaskTest> tests,

        @Schema(description = "Подсказки преподавателя: направление, идея, псевдокод")
        List<String> hints,

        @Size(max = 50_000)
        @Schema(description = "«Найди ошибку у ИИ»: решение с незаметной ошибкой (необязательно)")
        String buggyCode,

        @Schema(description = "Номера строк с ошибкой в buggyCode", example = "[4]")
        List<Integer> bugLines,

        @Size(max = 5_000)
        @Schema(description = "Разбор ошибки — ученик видит его в конце")
        String bugExplanation
) {
    /** Урок-теория (старый контракт) */
    public LessonRequest(String title, String content, Long courseId) {
        this(title, content, courseId, LessonType.THEORY, null, null, null, null, null, null, null, null);
    }
}
