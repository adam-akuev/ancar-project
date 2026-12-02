package com.lms.service;

import com.lms.client.EnrollmentClient;
import com.lms.client.TeacherClient;
import com.lms.common.exception.BaseException;
import com.lms.common.exception.ResourceNotFoundException;
import com.lms.dto.course.CourseRequest;
import com.lms.dto.course.CourseResponse;
import com.lms.dto.internal.teacher.TeacherResponseInternal;
import com.lms.mapper.CourseMapper;
import com.lms.model.Category;
import com.lms.model.Course;
import com.lms.repository.CategoryRepository;
import com.lms.repository.CourseRepository;
import com.lms.repository.CourseSpecification;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CourseService {

    private final CourseRepository courseRepository;
    private final CourseAccessService courseAccessService;
    private final RabbitTemplate rabbitTemplate;
    private final CategoryRepository categoryRepository;
    private final TeacherClient teacherClient;
    private final EnrollmentClient enrollmentClient;
    private final LessonProgressService lessonProgressService;
    private final CourseMapper courseMapper;

    public List<CourseResponse> getAll() {
        List<Course> courses = courseRepository.findAll();

        List<Long> teacherIds = courses.stream()
                .map(Course::getTeacherId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();

        List<TeacherResponseInternal> teachers = teacherClient.getProfilesByIds(teacherIds);

        Map<Long, TeacherResponseInternal> teacherMap = teachers.stream()
                .collect(Collectors.toMap(TeacherResponseInternal::id, t -> t));

        return courses.stream()
                .map(course -> courseMapper.toResponse(course, teacherMap.get(course.getTeacherId())))
                .toList();
    }

    public CourseResponse getById(Long id) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Курс не найден!"));

        TeacherResponseInternal teacher = null;
        if (course.getTeacherId() != null) {
            try {
                teacher = teacherClient.getProfileById(course.getTeacherId());
            } catch (Exception ignored) {
            }
        }

        Integer progressPercentage = getProgressIfCurrentUserIsStudent(id);

        return courseMapper.toResponse(course, teacher, progressPercentage);
    }

    public List<CourseResponse> getStudentCourses(Long studentId) {
        List<Long> myCourseIds = enrollmentClient.getStudentCourseIds(studentId);

        if (myCourseIds.isEmpty()) {
            return List.of();
        }

        List<Course> courses = courseRepository.findAllById(myCourseIds);

        List<Long> teachers = courses.stream()
                .map(Course::getTeacherId)
                .distinct()
                .toList();

        Map<Long, TeacherResponseInternal> teacherMap = teacherClient.getProfilesByIds(teachers)
                .stream()
                .collect(Collectors.toMap(TeacherResponseInternal::id, t -> t));

        return courses.stream()
                .map(course -> {
                    int progressPercentage = lessonProgressService.calculateCourseProgress(studentId, course.getId());
                    return courseMapper.toResponse(course, teacherMap.get(course.getTeacherId()), progressPercentage);
                })
                .toList();
    }

    @Transactional
    public CourseResponse create(CourseRequest request, Long currentUserId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();

        boolean isTeacher = auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_TEACHER"));

        Long targetTeacherId;

        if (isTeacher) {
            targetTeacherId = currentUserId;
        } else {
            if (request.teacherId() == null) {
                throw new BaseException("Администратор должен указать ID преподавателя при создании курса!", HttpStatus.BAD_REQUEST);
            }
            targetTeacherId = request.teacherId();
        }

        boolean teacherExists = teacherClient.existsById(targetTeacherId);
        if (!teacherExists) {
            throw new ResourceNotFoundException("Преподаватель с id " + targetTeacherId + " не найден!");
        }

        Course course = courseMapper.toEntity(request, targetTeacherId);

        if (request.categoryId() != null) {
            Category category = categoryRepository.findById(request.categoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Категория с id " + request.categoryId() + " не найдена!"));
            course.setCategory(category);
        }

        Course saved = courseRepository.save(course);
        TeacherResponseInternal teacher = teacherClient.getProfileById(saved.getTeacherId());

        return courseMapper.toResponse(saved, teacher);
    }

    @Transactional
    public CourseResponse update(Long id, CourseRequest request) {
        Course course = courseAccessService.requireManageable(id);

        // Сменить преподавателя курса может только администратор; поле teacherId от преподавателя игнорируется
        boolean isAdmin = CourseAccessService.hasRole("ROLE_ADMIN");
        if (isAdmin && request.teacherId() != null && !request.teacherId().equals(course.getTeacherId())) {
            boolean teacherExists = teacherClient.existsById(request.teacherId());
            if (!teacherExists) {
                throw new ResourceNotFoundException("Преподаватель с id " + request.teacherId() + " не найден!");
            }
            course.setTeacherId(request.teacherId());
        }

        courseMapper.updateEntityFromDto(request, course);

        if (request.categoryId() != null) {
            Category category = categoryRepository.findById(request.categoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Категория с id " + request.categoryId() + " не найдена!"));
            course.setCategory(category);
        } else {
            course.setCategory(null);
        }

        Course saved = courseRepository.save(course);
        TeacherResponseInternal teacher = teacherClient.getProfileById(saved.getTeacherId());

        return courseMapper.toResponse(saved, teacher);
    }

    @Transactional
    public void delete(Long id) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Курс с id " + id + " не найден!"));

        courseRepository.delete(course);

        rabbitTemplate.convertAndSend(
                "lms-exchange",
                "course.deleted.key",
                id
        );
    }

    public Page<CourseResponse> searchCourses(String query, Long categoryId, Pageable pageable) {
        Specification<Course> specification = Specification
                .where(CourseSpecification.hasSearchQuery(query))
                .and(CourseSpecification.hasCategoryId(categoryId));

        Page<Course> coursesPage = courseRepository.findAll(specification, pageable);

        if (coursesPage.isEmpty()) {
            return Page.empty(pageable);
        }

        List<Long> teacherIds = coursesPage.getContent().stream()
                .map(Course::getTeacherId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();

        Map<Long, TeacherResponseInternal> teacherMap = teacherIds.isEmpty() ? Collections.emptyMap() :
                teacherClient.getProfilesByIds(teacherIds).stream()
                        .collect(Collectors.toMap(TeacherResponseInternal::id, t -> t));

        return coursesPage.map(course -> courseMapper.toResponse(course, teacherMap.get(course.getTeacherId())));
    }

    private Integer getProgressIfCurrentUserIsStudent(Long courseId) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() ||
            authentication instanceof AnonymousAuthenticationToken) {
            return null;
        }

        boolean isStudent = authentication.getAuthorities().stream()
                .anyMatch(grantedAuthority -> grantedAuthority.getAuthority().equals("ROLE_STUDENT"));

        if (isStudent) {
            try {
                Long studentId = (Long) authentication.getPrincipal();
                return lessonProgressService.calculateCourseProgress(studentId, courseId);
            } catch (Exception e) {
                return null;
            }
        }
        return null;
    }
}
