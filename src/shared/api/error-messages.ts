import { ApiError, type ApiFieldIssue } from './client';
import type { ApplicationErrorResponseDto } from './generated';

export const ERROR_MESSAGES = {
  investor_not_applicable:
    'Квалификация инвестора доступна для физического лица, самозанятого или ИП.',
  investor_test_not_found: 'Попытка тестирования не найдена. Обновите историю.',
  investor_document_not_found: 'Печатный документ не найден.',
  investor_attachment_not_found:
    'Прикреплённый скан не найден. Обновите попытку.',
  investor_version_conflict:
    'Данные изменились в другой вкладке. Обновите карточку и проверьте выбранный статус.',
  investor_state_conflict:
    'Эта попытка уже завершена или отменена. Создайте новую попытку.',
  investor_request_conflict:
    'Этот запрос уже обработан с другими данными. Обновите карточку перед повтором.',
  investor_data_incomplete:
    'Заполните ФИО, ИНН и реквизиты удостоверяющего документа перед созданием теста.',
  investor_date_invalid:
    'Укажите существующую дату присвоения статуса, не позднее сегодняшней.',
  investor_scan_required:
    'Прикрепите сохранённый подписанный скан перед сохранением решения.',
  investor_attachment_invalid:
    'Выберите сохранённый скан PDF, JPEG или PNG для этого клиента.',
  investor_cursor_invalid:
    'Не удалось загрузить следующую часть истории тестирования. Обновите страницу.',

  company_check_disabled: 'Запуск новых проверок Контур.Фокуса отключён.',
  company_check_not_applicable:
    'Проверка Контур.Фокуса доступна только для организации.',
  company_check_subject_invalid: 'Проверьте ИНН и ОГРН в карточке организации.',
  company_check_version_conflict:
    'Карточка изменилась. Обновите страницу перед запуском проверки.',
  company_check_request_conflict:
    'Этот запрос уже был отправлен с другими параметрами. Повторите запуск.',
  company_check_active: 'Проверка этой организации уже выполняется.',
  company_check_not_found: 'Проверка Контур.Фокуса не найдена.',
  company_check_response_not_found: 'Ответ на запрос пока недоступен.',
  company_check_report_pending: 'Отчёт пока недоступен.',
  company_check_source_stale:
    'Отчёт не относится к текущей версии карточки. Выберите актуальный отчёт или сохраните решение без него.',
  kyc_disabled:
    'Проверка Beorg сейчас недоступна. Обратитесь к администратору системы.',
  kyc_check_not_found: 'Проверка не найдена или больше недоступна.',
  kyc_cursor_invalid:
    'Не удалось загрузить следующую часть истории проверок. Обновите страницу.',
  kyc_version_conflict:
    'Данные изменились. Обновите карточку перед запуском проверки.',
  kyc_identity_invalid:
    'Для Beorg заполните паспорт, страну выдачи и дату рождения. Для паспорта РФ нужны серия из 4 цифр и номер из 6 цифр.',
  kyc_file_invalid:
    'Выберите сохранённый скан паспорта этого человека: JPEG, PNG или PDF, от 10 КБ до 5 МБ.',
  kyc_check_active:
    'Проверка этого человека уже запущена. Дождитесь результата.',
  kyc_provider_unavailable:
    'Beorg временно недоступен. Результат ещё не получен.',
  kyc_provider_configuration:
    'Beorg не разрешил проверку. Администратору системы нужно проверить доступы, баланс и подключённые виды проверок.',
  kyc_provider_response_invalid:
    'Не удалось прочитать результат Beorg. Требуется проверка ответа провайдера.',
  kyc_submission_uncertain:
    'Не удалось подтвердить, принял ли Beorg паспорт. Перед повторным запуском проверьте историю в Beorg.',
  kyc_processing_timeout:
    'Beorg не вернул результат за отведённое время. Проверьте состояние проверки в Beorg.',
  kyc_report_pending: 'Отчёт ещё не готов. Дождитесь завершения обработки.',
  customer_history_not_found: 'Подробности этого изменения недоступны.',
  administrator_recovery_unavailable:
    'Повторная выдача пароля доступна только администратору, который ещё не активировал аккаунт.',
  conflict: 'Данные изменились или запись уже существует. Обновите страницу.',
  consent_already_attached:
    'Подписанный экземпляр уже прикреплён или согласие завершено.',
  consent_attachment_invalid:
    'Выберите сохранённый файл согласия для того же человека.',
  consent_data_incomplete:
    'Заполните необходимые реквизиты клиента и удостоверяющего документа.',
  consent_not_found: 'Согласие не найдено.',
  current_password_invalid: 'Текущий пароль указан неверно.',
  customer_activity_cursor_invalid:
    'Не удалось загрузить следующую часть истории. Обновите страницу.',
  customer_authority_context_invalid:
    'Полномочия можно проверить только у представителя организации.',
  customer_bank_account_exists:
    'Счёт с таким номером уже добавлен этому клиенту.',
  customer_bank_account_not_found: 'Банковские реквизиты не найдены.',
  customer_company_required: 'Это действие доступно только для организации.',
  customer_data_invalid:
    'Проверьте обязательные данные выбранного типа клиента.',
  customer_document_format_invalid:
    'Реквизиты не соответствуют выбранному образцу документа. Проверьте страну, тип, серию, номер и срок действия.',
  customer_document_dates_invalid:
    'Проверьте даты рождения, выдачи и окончания срока документа.',
  customer_document_type_unavailable:
    'Этот тип документа недоступен. Выберите другой.',
  customer_email_exists:
    'Клиент с такой электронной почтой уже существует. Укажите другую.',
  customer_identity_missing:
    'Сначала заполните реквизиты удостоверяющего документа.',
  customer_inn_invalid:
    'Проверьте ИНН: 10 цифр для организации, 12 — для физического лица или ИП.',
  customer_not_found: 'Клиент не найден. Возможно, карточка больше недоступна.',
  customer_note_cursor_invalid:
    'Не удалось загрузить следующие комментарии. Обновите страницу.',
  customer_person_not_found: 'Представитель или физическое лицо не найдено.',
  customer_private_data_unavailable:
    'Защищённые данные временно недоступны. Попробуйте позже.',
  customer_representative_required: 'Выберите представителя организации.',
  customer_representative_separate:
    'Добавьте представителя отдельным действием в карточке организации.',
  customer_review_context_invalid:
    'Выберите подходящего участника для этой проверки.',
  customer_review_expired:
    'Нельзя подтвердить истёкшую проверку. Проверьте срок действия.',
  customer_stay_review_invalid:
    'Право пребывания указывается при проверке удостоверяющего документа.',
  customer_type_transition_invalid:
    'Организацию необходимо вести в отдельной карточке.',
  customer_version_conflict:
    'Карточка изменена другим сотрудником. Обновите страницу и повторите изменения.',
  customer_wallet_address_invalid:
    'Адрес кошелька не соответствует выбранной сети.',
  customer_wallet_exists: 'Этот адрес кошелька уже добавлен в выбранной сети.',
  customer_wallet_not_found: 'Кошелёк не найден.',
  document_authority_context_invalid:
    'Выберите представителя организации для документа о полномочиях.',
  document_charter_context_invalid:
    'Устав можно загрузить только для организации.',
  document_format_invalid:
    'Формат файла не поддерживается или файл повреждён. Выберите другой файл.',
  document_not_available:
    'Сохранение файла ещё не завершено или файл недоступен. Попробуйте позже.',
  document_not_found: 'Файл не найден.',
  document_pii_forbidden:
    'Недостаточно прав для работы с персональными данными.',
  document_required: 'Выберите файл для загрузки.',
  document_size_invalid: 'Выберите непустой файл размером не более 15 МиБ.',
  document_storage_unavailable:
    'Хранилище файлов временно недоступно. Попробуйте позже.',
  email_unverified: 'Подтвердите адрес электронной почты.',
  forbidden: 'Недостаточно прав для этого действия.',
  impersonation_actor_ineligible:
    'Сеанс администратора больше недоступен. Войдите снова.',
  impersonation_administrator_required:
    'Для входа от имени пользователя нужен аккаунт администратора.',
  impersonation_already_active: 'Сначала вернитесь в свой аккаунт.',
  impersonation_context_changed:
    'Аккаунт изменился в другой вкладке. Обновите страницу перед продолжением.',
  impersonation_context_required:
    'Вернитесь в свой аккаунт и повторите действие.',
  impersonation_inactive:
    'Работа от имени пользователя завершена. Вернитесь в свой аккаунт.',
  impersonation_operation_forbidden:
    'Это действие недоступно при работе от имени пользователя.',
  impersonation_target_ineligible:
    'Этот аккаунт недоступен для входа от его имени.',
  internal_error: 'Не удалось выполнить действие. Попробуйте ещё раз позже.',
  invalid_credentials: 'Не удалось войти. Проверьте почту и пароль.',
  invalid_request: 'Проверьте введённые данные и попробуйте снова.',
  mfa_already_enrolled: 'Двухфакторная аутентификация уже настроена.',
  mfa_code_invalid:
    'Неверный код подтверждения. Проверьте код в приложении и попробуйте снова.',
  mfa_enrollment_required: 'Настройте двухфакторную аутентификацию.',
  mfa_required: 'Введите код подтверждения из приложения-аутентификатора.',
  missing_credentials: 'Войдите в аккаунт для продолжения.',
  not_found: 'Запись не найдена.',
  password_change_required: 'Смените временный пароль перед входом.',
  password_too_long: 'Пароль слишком длинный.',
  password_too_short: 'Пароль должен содержать не менее 12 символов.',
  password_unchanged: 'Новый пароль должен отличаться от текущего.',
  payload_too_large: 'Файл или запрос слишком большой.',
  rate_limit_exceeded:
    'Слишком много попыток. Подождите немного и попробуйте снова.',
  refresh_session_invalid: 'Сессия истекла. Войдите снова.',
  refresh_token_invalid: 'Сессия истекла. Войдите снова.',
  service_unavailable: 'Сервис временно недоступен. Попробуйте ещё раз позже.',
  session_account_ineligible: 'Этот аккаунт больше недоступен для входа.',
  session_activity_cursor_invalid:
    'Не удалось загрузить следующую часть активности сеанса. Обновите страницу.',
  session_inactive: 'Сессия завершена. Войдите снова.',
  session_not_found: 'Сеанс не найден или уже завершён.',
  temporary_password_invalid:
    'Временный пароль неверен или срок его действия истёк.',
  unauthenticated: 'Сессия истекла. Войдите снова.',
  unsupported_media_type: 'Формат файла или запроса не поддерживается.',
  user_activity_cursor_invalid:
    'Не удалось загрузить следующую часть истории сотрудника. Обновите страницу.',
  user_email_reserved:
    'Эта электронная почта уже используется. Укажите другую.',
  user_last_administrator:
    'Нельзя отключить или понизить роль последнего активного администратора.',
  user_not_found: 'Сотрудник не найден.',
  user_own_role_forbidden: 'Нельзя изменить свою роль.',
  user_permission_denied: 'Недостаточно прав для этого действия.',
  user_profile_stale:
    'Профиль изменён другим администратором. Ваши изменения не сохранены. Загрузка актуальных данных заменит введённые значения.',
  user_role_not_found: 'Выбранная роль недоступна.',
  user_security_locked:
    'Аккаунт заблокирован системой безопасности. Это действие недоступно.',
  user_self_target_forbidden:
    'Это действие нельзя выполнить со своим аккаунтом.',
  user_status_unchanged: 'У сотрудника уже установлен выбранный статус.',
  validation_failed: 'Проверьте введённые данные.',
  ownership_not_applicable:
    'Структура владения доступна только для юридических лиц.',
  ownership_version_conflict:
    'Структура изменена другим сотрудником. Ваши изменения ещё не сохранены.',
  ownership_revision_not_found: 'Версия структуры владения не найдена.',
  ownership_structure_invalid:
    'Проверьте участников, связи и основания владения.',
  ownership_cycle:
    'Связи образуют замкнутую цепочку. Исправьте её перед сохранением.',
  ownership_share_total_invalid:
    'Сумма известных долей в одной организации превышает 100%.',
  ownership_evidence_invalid:
    'Один из документов недоступен или не принадлежит этой карточке.',
  document_ownership_context_invalid:
    'Документ о владении относится к карточке юрлица, а не к представителю.',
} satisfies Record<ApplicationErrorResponseDto['errorCode'], string>;

export function apiErrorMessage(
  error: unknown,
  fallback = 'Не удалось выполнить действие. Попробуйте снова.',
): string {
  if (!(error instanceof ApiError)) return fallback;
  const code = error.errorCode;
  if (code && Object.hasOwn(ERROR_MESSAGES, code))
    return ERROR_MESSAGES[code as keyof typeof ERROR_MESSAGES];
  if (error.status === 429) return ERROR_MESSAGES.rate_limit_exceeded;
  if (error.status === 503) return ERROR_MESSAGES.service_unavailable;
  if (error.status === 403) return ERROR_MESSAGES.forbidden;
  if (error.status >= 500) return ERROR_MESSAGES.internal_error;
  return fallback;
}

export function fieldIssueMessage(issue: ApiFieldIssue, label: string): string {
  switch (issue.code) {
    case 'required':
      return `Заполните поле «${label}».`;
    case 'invalid_email':
      return 'Введите корректный адрес электронной почты, например name@example.com.';
    case 'already_exists':
      return issue.field === 'email'
        ? 'Эта электронная почта уже используется. Укажите другую.'
        : `Запись с таким значением поля «${label}» уже существует.`;
    case 'too_long':
      return `Поле «${label}» содержит слишком много символов.`;
    case 'too_short':
      return `В поле «${label}» недостаточно символов.`;
    default:
      return `Проверьте поле «${label}».`;
  }
}
