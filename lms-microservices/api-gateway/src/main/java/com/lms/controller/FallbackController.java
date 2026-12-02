package com.lms.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Ответы circuit breaker'а. @RequestMapping без метода — forward сохраняет исходный HTTP-метод,
 * и с @GetMapping упавший POST/PUT получал бы 405 вместо 503.
 */
@RestController
@RequestMapping("/fallback")
public class FallbackController {

    @RequestMapping("/course-service")
    public ResponseEntity<String> courseServiceFallback() {
        return unavailable("Сервис курсов временно недоступен. Пожалуйста, попробуйте позже.");
    }

    @RequestMapping("/student-service")
    public ResponseEntity<String> studentServiceFallback() {
        return unavailable("Сервис студентов временно недоступен. Пожалуйста, попробуйте позже.");
    }

    @RequestMapping("/teacher-service")
    public ResponseEntity<String> teacherServiceFallback() {
        return unavailable("Сервис преподавателей временно недоступен. Пожалуйста, попробуйте позже.");
    }

    @RequestMapping("/certificate-service")
    public ResponseEntity<String> certificateServiceFallback() {
        return unavailable("Сервис сертификатов временно недоступен. Пожалуйста, попробуйте позже.");
    }

    private ResponseEntity<String> unavailable(String message) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(message);
    }
}
