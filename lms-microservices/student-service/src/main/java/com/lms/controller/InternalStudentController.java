package com.lms.controller;

import com.lms.model.Student;
import com.lms.repository.StudentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Внутренний API для других сервисов (снаружи закрыт: gateway запрещает /api/*\/internal/**).
 * course-service берёт отсюда имена учеников для аналитики преподавателя.
 */
@RestController
@RequestMapping("/api/students/internal")
@RequiredArgsConstructor
public class InternalStudentController {

    private final StudentRepository studentRepository;

    /** id → ФИО; ученики без профиля просто отсутствуют в ответе */
    @GetMapping("/names")
    public Map<Long, String> names(@RequestParam("ids") List<Long> ids) {
        Map<Long, String> result = new LinkedHashMap<>();
        for (Student s : studentRepository.findAllById(ids.stream().limit(500).toList())) {
            if (s.getFullName() != null && !s.getFullName().isBlank()) result.put(s.getId(), s.getFullName());
        }
        return result;
    }
}
