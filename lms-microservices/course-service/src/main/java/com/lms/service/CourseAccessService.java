package com.lms.service;

import com.lms.client.EnrollmentClient;
import com.lms.common.exception.BaseException;
import com.lms.common.exception.ResourceNotFoundException;
import com.lms.model.Course;
import com.lms.repository.CourseRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;

/**
 * Проверки доступа к конкретному курсу, которых нельзя выразить через @PreAuthorize по роли:
 * владелец курса (преподаватель) и запись студента на курс.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CourseAccessService {

    private final CourseRepository courseRepository;
    private final EnrollmentClient enrollmentClient;

    /** Загружает курс и проверяет, что текущий пользователь — его преподаватель или администратор */
    public Course requireManageable(Long courseId) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Курс с id " + courseId + " не найден!"));
        assertCanManage(course);
        return course;
    }

    public void assertCanManage(Course course) {
        if (hasRole("ROLE_ADMIN")) {
            return;
        }
        if (hasRole("ROLE_TEACHER") && Objects.equals(course.getTeacherId(), currentUserId())) {
            return;
        }
        throw new BaseException("Вы можете изменять только свои курсы", HttpStatus.FORBIDDEN);
    }

    /** Преподаватели и админы видят материалы любого курса, студенты — только тех, на которые записаны */
    public void assertCanRead(Long courseId) {
        if (hasRole("ROLE_TEACHER") || hasRole("ROLE_ADMIN")) {
            return;
        }
        assertEnrolled(currentUserId(), courseId);
    }

    public void assertEnrolled(Long studentId, Long courseId) {
        if (!enrollmentClient.checkEnrollment(studentId, courseId)) {
            throw new BaseException("У вас нет доступа к этому курсу. Сначала запишитесь!", HttpStatus.FORBIDDEN);
        }
    }

    public static boolean hasRole(String role) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> role.equals(a.getAuthority()));
    }

    public static Long currentUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof Long id ? id : null;
    }
}
