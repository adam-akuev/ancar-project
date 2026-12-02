package com.lms.service;

import com.lms.common.exception.BaseException;
import com.lms.common.exception.ResourceNotFoundException;
import com.lms.common.exception.UserAlreadyExistsException;
import com.lms.dto.RegisterRequest;
import com.lms.dto.UserResponse;
import com.lms.model.Role;
import com.lms.model.User;
import com.lms.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserResponse getById(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Пользователь не найден!"));
        return UserResponse.fromEntity(user);
    }

    @Transactional
    public User saveNewUser(RegisterRequest request) {
        if (request.role() != Role.ROLE_STUDENT && request.role() != Role.ROLE_TEACHER) {
            throw new BaseException("Можно зарегистрироваться только как студент или преподаватель", HttpStatus.BAD_REQUEST);
        }
        String email = request.email().trim();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new UserAlreadyExistsException("Пользователь с таким email уже существует");
        }
        String phone = request.phoneNumber() == null || request.phoneNumber().isBlank() ? null : request.phoneNumber().trim();
        if (phone != null && userRepository.existsByPhoneNumber(phone)) {
            throw new UserAlreadyExistsException("Этот номер телефона уже привязан к другому аккаунту");
        }

        User user = new User();
        user.setEmail(email);
        user.setFullName(request.fullName());
        user.setPhoneNumber(phone);
        user.setRole(request.role());

        user.setPassword(passwordEncoder.encode(request.password()));

        return userRepository.save(user);
    }
}
