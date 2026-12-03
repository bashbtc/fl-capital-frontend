import { apiErrorMessage, ERROR_MESSAGES } from '@/shared/api/error-messages';
import { ApiError } from '@/shared/api/client';

export function authErrorMessage(
  error: unknown,
  context: 'sign-in' | 'password' | 'sign-out' | 'session',
): string {
  if (!(error instanceof ApiError))
    return 'Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.';
  if (error.errorCode && Object.hasOwn(ERROR_MESSAGES, error.errorCode))
    return apiErrorMessage(error);
  if (error.status === 429)
    return 'Слишком много попыток. Подождите немного и попробуйте снова.';
  if (error.status === 503)
    return 'Сервис временно недоступен. Попробуйте ещё раз позже.';
  if (error.status === 400)
    return 'Проверьте введённые данные и попробуйте снова.';
  if (error.status === 401 && context === 'password')
    return 'Временный пароль неверен или срок его действия истёк.';
  if (error.status === 401 && context === 'sign-in')
    return 'Не удалось войти. Проверьте почту и пароль.';
  return 'Не удалось выполнить действие. Попробуйте ещё раз.';
}
