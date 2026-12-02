import axios, { AxiosError } from 'axios';
import { useAuth } from '../lib/auth';

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  headers: { 'Content-Type': 'application/json' },
  // Больше лимита gateway (15 с): пусть ошибку по таймауту вернёт сервер, а не обрыв в браузере
  timeout: 20_000,
});

http.interceptors.request.use((config) => {
  const session = useAuth.getState().session;
  if (session) config.headers.Authorization = `Bearer ${session.token}`;
  return config;
});

http.interceptors.response.use(
  (r) => r,
  (error: AxiosError) => {
    // Gateway отвечает пустым 401, если токен протух/невалиден.
    // Разлогиниваем, но не уводим со страницы сами — это делает RequireAuth.
    if (error.response?.status === 401 && useAuth.getState().session) {
      useAuth.getState().signOut();
    }
    return Promise.reject(error);
  },
);

/**
 * Достаёт человекочитаемое сообщение из ответа бэка.
 * Бэк отдаёт ошибки в разных форматах: ErrorResponse {message}, plain-text (fallback gateway),
 * пустое тело (JwtAuthFilter) — нормализуем всё в строку.
 */
export function errorMessage(err: unknown, fallback = 'Что-то пошло не так. Попробуйте ещё раз.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as unknown;
    if (typeof data === 'string' && data.trim() && !data.trim().startsWith('<')) return data;
    if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') {
      const m = data.message;
      // GlobalExceptionHandler заворачивает IllegalState/IllegalArgument в безликий 500
      if (m === 'Произошла непредвиденная ошибка на сервере') return fallback;
      return m.replace(/^Ошибка валидации: /, '');
    }
    const status = err.response?.status;
    if (status === 401) return 'Сессия истекла — войдите снова.';
    if (status === 403) return 'Недостаточно прав для этого действия.';
    if (status === 404) return 'Не найдено.';
    if (status === 503) return 'Сервис временно недоступен. Попробуйте позже.';
    if (!err.response) return 'Нет связи с сервером.';
  }
  return fallback;
}

export const statusOf = (err: unknown) => (axios.isAxiosError(err) ? err.response?.status : undefined);
