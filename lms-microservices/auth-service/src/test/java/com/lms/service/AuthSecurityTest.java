package com.lms.service;

import com.lms.common.exception.BaseException;
import com.lms.common.exception.InvalidCredentialsException;
import com.lms.common.exception.UserAlreadyExistsException;
import com.lms.dto.LoginRequest;
import com.lms.dto.RegisterRequest;
import com.lms.model.Role;
import com.lms.model.User;
import com.lms.repository.UserRepository;
import com.lms.security.JwtProvider;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthSecurityTest {

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtProvider jwtProvider;
    @Mock private RabbitTemplate rabbitTemplate;

    @InjectMocks private UserService userService;

    private AuthService authService() {
        return new AuthService(userRepository, passwordEncoder, jwtProvider, userService, rabbitTemplate);
    }

    private RegisterRequest register(Role role) {
        return new RegisterRequest("x@demo.ru", "secret1", "Тест Тестов", null, role);
    }

    @Test
    void registerAsAdmin_IsRejected() {
        BaseException e = assertThrows(BaseException.class, () -> userService.saveNewUser(register(Role.ROLE_ADMIN)));
        assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
        verify(userRepository, never()).save(any());
    }

    @Test
    void registerAsStudent_IsAllowed() {
        when(userRepository.existsByEmailIgnoreCase("x@demo.ru")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User saved = userService.saveNewUser(register(Role.ROLE_STUDENT));
        assertEquals(Role.ROLE_STUDENT, saved.getRole());
    }

    @Test
    void registerWithTakenPhone_IsClearConflict() {
        when(userRepository.existsByEmailIgnoreCase("x@demo.ru")).thenReturn(false);
        when(userRepository.existsByPhoneNumber("+79991112233")).thenReturn(true);

        RegisterRequest req = new RegisterRequest("x@demo.ru", "secret1", "Тест Тестов", "+79991112233", Role.ROLE_STUDENT);
        UserAlreadyExistsException e = assertThrows(UserAlreadyExistsException.class, () -> userService.saveNewUser(req));
        assertTrue(e.getMessage().contains("телефон"));
        verify(userRepository, never()).save(any());
    }

    @Test
    void registerWithSameEmailDifferentCase_IsConflict() {
        when(userRepository.existsByEmailIgnoreCase("X@Demo.ru")).thenReturn(true);

        assertThrows(UserAlreadyExistsException.class,
                () -> userService.saveNewUser(new RegisterRequest("X@Demo.ru", "secret1", "Тест", null, Role.ROLE_STUDENT)));
    }

    @Test
    void login_IsCaseInsensitiveByEmail() {
        User u = new User();
        u.setId(1L);
        u.setEmail("ivan@demo.ru");
        u.setPassword("hash");
        u.setRole(Role.ROLE_STUDENT);
        when(userRepository.findByEmailIgnoreCase("Ivan@Demo.ru")).thenReturn(Optional.of(u));
        when(passwordEncoder.matches("secret1", "hash")).thenReturn(true);
        when(jwtProvider.generateToken(1L, "ivan@demo.ru", "ROLE_STUDENT")).thenReturn("jwt");

        assertEquals("jwt", authService().login(new LoginRequest(" Ivan@Demo.ru ", "secret1")));
    }

    @Test
    void loginWithUnknownEmail_IsInvalidCredentials() {
        when(userRepository.findByEmailIgnoreCase("nobody@demo.ru")).thenReturn(Optional.empty());

        // Раньше здесь летел UsernameNotFoundException → 500
        assertThrows(InvalidCredentialsException.class, () -> authService().login(new LoginRequest("nobody@demo.ru", "x")));
    }
}
