package com.lms.controller;

import com.lms.dto.practice.PracticeDtos.CourseStats;
import com.lms.dto.practice.PracticeDtos.ReviewResponse;
import com.lms.dto.practice.PracticeDtos.SkillProfile;
import com.lms.dto.practice.PracticeDtos.HintRequest;
import com.lms.dto.practice.PracticeDtos.HintResponse;
import com.lms.dto.practice.PracticeDtos.RunRequest;
import com.lms.dto.practice.PracticeDtos.RunResponse;
import com.lms.dto.practice.PracticeDtos.SubmissionRequest;
import com.lms.dto.practice.PracticeDtos.SubmissionResponse;
import com.lms.service.PracticeService;
import com.lms.service.runner.JavaCodeRunner;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/practice")
@RequiredArgsConstructor
public class PracticeController {

    private final PracticeService practiceService;
    private final JavaCodeRunner javaCodeRunner;

    @PostMapping("/lessons/{lessonId}/submissions")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<SubmissionResponse> submit(
            @AuthenticationPrincipal Long studentId,
            @PathVariable Long lessonId,
            @RequestBody @Valid SubmissionRequest request
    ) {
        return ResponseEntity.ok(practiceService.submit(studentId, lessonId, request));
    }

    @GetMapping("/lessons/{lessonId}/submissions")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<SubmissionResponse>> mine(@AuthenticationPrincipal Long userId, @PathVariable Long lessonId) {
        return ResponseEntity.ok(practiceService.mine(userId, lessonId));
    }

    /** Что ученику пора повторить: нерешённые и решённые с трудом задачи */
    @GetMapping("/review")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<ReviewResponse> review(@AuthenticationPrincipal Long studentId) {
        return ResponseEntity.ok(practiceService.review(studentId));
    }

    /** Профиль навыков ученика: решённые задачи по курсам и языкам, календарь активности, серии дней */
    @GetMapping("/me/skills")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<SkillProfile> skills(@AuthenticationPrincipal Long studentId) {
        return ResponseEntity.ok(practiceService.skills(studentId));
    }

    /** Аналитика для преподавателя: какие задачи не решают и кто застрял */
    @GetMapping("/courses/{courseId}/stats")
    @PreAuthorize("hasAnyRole('TEACHER', 'ADMIN')")
    public ResponseEntity<CourseStats> courseStats(@PathVariable Long courseId) {
        return ResponseEntity.ok(practiceService.courseStats(courseId));
    }

    @PostMapping("/lessons/{lessonId}/hint")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<HintResponse> hint(@AuthenticationPrincipal Long userId, @PathVariable Long lessonId, @RequestBody @Valid HintRequest request) {
        return ResponseEntity.ok(practiceService.hint(userId, lessonId, request));
    }

    /** Python и JS исполняются в браузере; Java — здесь, в отдельном процессе JVM с таймаутом */
    @PostMapping("/run")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RunResponse> run(@RequestBody @Valid RunRequest request) {
        if (!"java".equals(request.language())) {
            throw new IllegalArgumentException("На сервере запускается только Java");
        }
        return ResponseEntity.ok(new RunResponse(javaCodeRunner.run(request.code(), request.functionName(), request.args())));
    }
}
