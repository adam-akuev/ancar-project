package com.lms.service;

import com.lms.client.CourseClient;
import com.lms.client.UserClient;
import com.lms.common.exception.BaseException;
import com.lms.common.exception.ResourceNotFoundException;
import com.lms.common.exception.StudentAlreadyEnrolledException;
import com.lms.dto.enrollment.EnrollmentResponse;
import com.lms.dto.event.EnrollmentCreatedEvent;
import com.lms.dto.internal.CourseInternalResponse;
import com.lms.dto.internal.UserInternalResponse;
import com.lms.model.Enrollment;
import com.lms.repository.EnrollmentRepository;
import feign.FeignException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class EnrollmentService {

    private final StudentService studentService;
    private final EnrollmentRepository enrollmentRepository;
    private final UserClient userClient;
    private final CourseClient courseClient;
    private final RabbitTemplate rabbitTemplate;

    @Value("${app.rabbit.notification-exchange}")
    private String notificationExchange;

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public EnrollmentResponse enroll(Long studentId, Long courseId) {
        studentService.validateStudentExists(studentId);

        if (enrollmentRepository.existsByStudentIdAndCourseId(studentId, courseId)) {
            throw new StudentAlreadyEnrolledException("Студент уже записан на этот курс");
        }

        CourseInternalResponse course;
        UserInternalResponse user;
        try {
            course = courseClient.getCourseById(courseId);
            user = userClient.getUserById(studentId);
        } catch (FeignException.NotFound e) {
            throw new ResourceNotFoundException("Курс или пользователь не найден");
        } catch (Exception e) {
            log.error("Запись не выполнена, сервис недоступен: studentId={}, courseId={}", studentId, courseId, e);
            throw new BaseException("Сервис временно недоступен, повторите позже", HttpStatus.SERVICE_UNAVAILABLE);
        }

        Enrollment saved = enrollmentRepository.save(Enrollment.builder()
                .studentId(studentId)
                .courseId(courseId)
                .enrolledAt(LocalDateTime.now())
                .build());

        try {
            publishEnrollmentCreatedEvent(studentId, user, courseId, course);
        } catch (Exception e) {
            log.error("Событие не отправлено, компенсация: удаляем запись id={}", saved.getId(), e);
            try {
                enrollmentRepository.deleteById(saved.getId());
            } catch (Exception compensationError) {
                log.error("КОМПЕНСАЦИЯ НЕ ВЫПОЛНЕНА, запись id={} требует ручной проверки", saved.getId(), compensationError);
            }
            throw new BaseException("Не удалось завершить запись, повторите позже", HttpStatus.SERVICE_UNAVAILABLE);
        }

        return EnrollmentResponse.fromEntity(saved);
    }

    private void publishEnrollmentCreatedEvent(Long studentId, UserInternalResponse user,
                                               Long courseId, CourseInternalResponse course) {
        EnrollmentCreatedEvent event = new EnrollmentCreatedEvent(
                UUID.randomUUID().toString(),
                studentId,
                user.email(),
                user.fullName(),
                courseId,
                course.title()
        );
        rabbitTemplate.convertAndSend(notificationExchange, "enrollment.created", event);
    }

    private void publishEnrollmentCreatedEvent(Long studentId, Long courseId) {
        try {
            UserInternalResponse user = userClient.getUserById(studentId);
            CourseInternalResponse course = courseClient.getCourseById(courseId);

            EnrollmentCreatedEvent event = new EnrollmentCreatedEvent(
                    UUID.randomUUID().toString(),
                    studentId,
                    user.email(),
                    user.fullName(),
                    courseId,
                    course.title()
            );

            rabbitTemplate.convertAndSend(notificationExchange, "enrollment.created", event);
        } catch (Exception e) {
            // Публикация события не должна ронять запись на курс —
            // студент обязан быть зачислен, даже если Rabbit/auth-service/course-service недоступны
            log.error("Не удалось опубликовать EnrollmentCreatedEvent для studentId={}, courseId={}", studentId, courseId, e);
        }
    }

    public boolean isStudentEnrolled(Long studentId, Long courseId) {
        studentService.validateStudentExists(studentId);
        return enrollmentRepository.existsByStudentIdAndCourseId(studentId, courseId);
    }

    public List<Long> getStudentCourseIds(Long studentId) {
        studentService.validateStudentExists(studentId);
        List<Enrollment> enrollments = enrollmentRepository.findByStudentId(studentId);
        return enrollments.stream().map(Enrollment::getCourseId).toList();
    }

    @Transactional
    public void cascadeDeleteEnrollments(Long courseId) {
        enrollmentRepository.deleteByCourseId(courseId);
    }
}