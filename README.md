# FL Capital Frontend

Веб-интерфейс FL Capital на React для работы с API соседнего репозитория backend

## Локальная разработка

Используйте Node.js 26 через nvm и npm:

```bash
nvm use
npm ci
npm run dev
```

Приложение доступно по адресу `http://localhost:5173`. Запустите backend вместе с PostgreSQL и примените миграции. По умолчанию API доступен по адресу `http://localhost:3000` и разрешает запросы с указанного адреса frontend. Задайте `VITE_API_URL` в локальном файле `.env`, только если API работает по другому адресу. Переменные с префиксом `VITE_` попадают в код браузера; не храните в них секреты.

```bash
npm run check
```

Команда `check` проверяет форматирование, код, типы и тесты, а также собирает приложение для эксплуатации. Браузер отправляет API-запросы с `credentials: 'include'`. Сессионные cookie имеют флаг `HttpOnly`; приложение React их не сохраняет.

## Реализованные возможности

- `/sign-in` — вход по адресу электронной почты и паролю. Если API возвращает `mfa_required`, форма запрашивает шестизначный код приложения-аутентификатора и повторно отправляет запрос на тот же endpoint. Неверный код можно ввести повторно; при отмене данные входа удаляются из памяти.
- `/mfa/setup` — обязательная настройка приложения-аутентификатора для сессии, созданной только по паролю. QR-код формируется при открытии страницы; ключ для ручного ввода скрыт до запроса пользователя. Перезагрузка восстанавливает доступ к ограниченному маршруту и формирует новый QR-код, делая прежний неподтверждённый ключ недействительным. После подтверждения сессия завершается, и требуется повторный вход с паролем и TOTP. Если срок действия сессии настройки истёк, пользователь возвращается к форме входа.
- `/password/complete` — замена временного пароля, выданного администратором, с последующим переходом к обычному входу. Эта операция не создаёт сессию.
- `/` — защищённая главная страница с адресом электронной почты и ролью пользователя, сообщением об отсутствии данных, переключением светлой и тёмной темы и кнопкой **Выйти**. На мобильных устройствах кнопка меню открывает навигацию и сведения об учётной записи. При первом посещении используется тема устройства; выбранная вручную тема сохраняется.
- `/users` и `/users/:userId` — доступное администратору управление учётными записями сотрудников: поиск, фильтры, сортировка, создание и редактирование, блокировка, сброс пароля и 2FA, просмотр сеансов и активности, завершение отдельного сеанса. Интерфейс показывает целочисленный ID из backend. Временный пароль отображается только в результате создания или сброса. Режим входа от имени сотрудника не включён.

При запуске приложение обращается к `/auth/me`. Если срок действия cookie доступа истёк, для полностью аутентифицированной сессии выполняется одна согласованная попытка обновления. У сессии настройки MFA, созданной только по паролю, нет cookie обновления, и она не получает доступ к основному интерфейсу. Вкладки браузера согласуют обновление через Web Locks и уведомляют друг друга о входе и выходе. При сбоях сети или сервиса доступно повторение запроса. Пароли, коды TOTP, ключи настройки MFA, данные пользователя и cookie не записываются в хранилище браузера; сохраняется только настройка темы.

Типы ответов API генерируются из зафиксированного снимка [`api/openapi.json`](api/openapi.json) командой `npm run api:types`. Источник контракта — соседний репозиторий backend; закреплённая ревизия и порядок обновления указаны в [`api/README.md`](api/README.md). Команда `npm run api:check` проверяет соответствие сгенерированных файлов снимку без их перезаписи и входит в `npm run check`. Для сборки frontend из чистого checkout репозиторий backend не требуется.

## Сборка Docker-образа

Для сборки приложения используется Node.js 26; готовый образ запускает Nginx без привилегий на порту `8080`. Публичный адрес API задаётся **во время сборки**. Изменение переменной в работающем контейнере Nginx не меняет адрес, включённый в собранный JavaScript. Сборка завершается с ошибкой, если `VITE_API_URL` отсутствует, не использует HTTPS или содержит путь вместо одного origin; это предотвращает публикацию образа с локальным адресом `localhost:3000`.

```bash
npm run check
docker build --build-arg VITE_API_URL=https://api.dev.fortlitecapital.ru -t flcapital-frontend:dev-1 .
```

Для локальной проверки запустите образ в одном терминале, а запросы выполните в другом:

```bash
docker run --rm -p 127.0.0.1:18080:8080 flcapital-frontend:dev-1
```

```bash
curl -I http://127.0.0.1:18080/sign-in
curl -I http://127.0.0.1:18080/password/complete
curl -I http://127.0.0.1:18080/index.html
curl -I http://127.0.0.1:18080/assets/missing.js
```

Маршруты SPA и `index.html` должны вернуть `200`, отсутствующий файл — `404`. Проверка состояния образа запрашивает `index.html` и тем самым проверяет, что Nginx отдаёт собранное приложение. HTML отдаётся с `Cache-Control: no-store`; существующие файлы с хешами в именах кешируются как неизменяемые. После проверки остановите контейнер сочетанием Ctrl-C.

Файл `compose.prod.yaml` развёртывает **заранее собранный и проверенный образ** в существующей сети Traefik для Docker. Перед запуском задайте `FRONTEND_IMAGE` с неизменяемым тегом или digest образа и `TRAEFIK_NETWORK` с фактическим именем сети. Затем выполните `docker compose -f compose.prod.yaml config` и `docker compose -f compose.prod.yaml up -d`. По умолчанию Traefik направляет запросы к `dev.fortlitecapital.ru` через точку входа `websecure` на порт Nginx `8080`. Если имена отличаются, задайте `FRONTEND_HOST` и `TRAEFIK_ENTRYPOINT`. Для адреса frontend у Traefik уже должен быть действующий сертификат HTTPS. Контейнер frontend не публикует порт хоста и не проксирует запросы к API. В плане развёртывания на одной dev-ноде вместо этого варианта Compose используются сервисные теги Nomad.

Backend доступен по адресу `https://api.dev.fortlitecapital.ru`. В его конфигурации для эксплуатации точный origin `https://dev.fortlitecapital.ru` должен входить в `FRONTEND_ORIGINS`; также необходимы защищённые cookie аутентификации, CORS с передачей учётных данных и защита CSRF по origin. Для host-only cookie API не нужен общий домен `.fortlitecapital.ru`. Не включайте учётные данные backend в образ frontend и метки Compose. Сборка с другим `VITE_API_URL` создаёт отдельный образ для соответствующего окружения; сохраните предыдущий образ для отката.

## Проверка в браузере

Для настоящих E2E нужны Docker, Chrome и sibling-репозиторий `../backend` с установленными зависимостями и соответствующей веткой. Выполните:

```bash
npm run test:e2e:headed
```

Команда открывает видимый Chrome и сама запускает реальный NestJS API на `localhost:3101`, frontend на `localhost:5174` и отдельный PostgreSQL Testcontainer. Подмены HTTP-ответов в `e2e/` нет. Учётные записи синтетические, но их строки, случайные пароли, Argon2-хеши, TOTP, cookies, сеансы и аудит обрабатываются настоящим приложением. Проверяются создание, duplicate email, stale edit, обязательная смена пароля, регистрация MFA, вход, сброс пароля/MFA, пагинация истории, отзыв сеанса, блокировка и разблокировка. После завершения тестовая база останавливается. Порты не должны быть заняты; существующий API автоматически не переиспользуется.

Временные реквизиты подготовленного администратора записываются с правами `0600` в игнорируемый `.e2e-live/credentials.json` и действуют только для disposable базы. Не публикуйте этот файл. Traces, video и screenshots для настоящих E2E отключены, чтобы не сохранять сгенерированные credentials.

Отдельные UI/contract-тесты с перехватом HTTP находятся в `browser-tests/` и запускаются через `npm run test:browser:headed`. Они проверяют frontend-состояния и ошибки; они не считаются E2E или доказательством поведения backend. Статический текст временного пароля встречается только в этих fixtures. `npm run screenshots:users:headed` создаёт иллюстрации на синтетических данных.

Для проверки собранного образа Nginx в видимом окне Chrome оставьте локальный контейнер на порту `18080` работающим и выполните:

```bash
E2E_BASE_URL=http://127.0.0.1:18080 E2E_API_URL=https://api.dev.fortlitecapital.ru npm run test:browser:headed -- browser-tests/container.spec.ts
```

Тест подменяет ответы API другого origin и проверяет обращения собранного JavaScript к `https://api.dev.fortlitecapital.ru`, повторное открытие внутренних маршрутов и выход на мобильном экране. Если образ собран для другого API, укажите его адрес в `E2E_API_URL`. Проверка не заменяет проверку развёрнутого приложения с настоящими CORS, защищёнными cookie, TLS и TOTP.

## Непрерывная интеграция

При создании pull request и отправке изменений в `main` или `master` GitHub Actions запускает `npm run check` (включая проверку типов API по зафиксированному снимку), аудит зависимостей на уязвимости высокой серьёзности, проверку файлов и конфигурации через Trivy, проверку истории через Gitleaks, браузерные тесты аутентификации с управляемыми ответами и проверку образа Nginx. Dependabot еженедельно проверяет обновления npm-зависимостей и GitHub Actions. Workflow использует версию Node.js из `.nvmrc` и не публикует и не развёртывает образ.

В CI Chrome работает через Xvfb. Задания browser contract, production container и real-stack E2E разделены. Real-stack E2E получает backend из `ramilexe/fl-capital-backend` с зафиксированным revision, указанным в workflow и `api/README.md`. При изменении контракта обновляйте backend revision вместе со snapshot. Артефакты сбоев сохраняются для contract-тестов, но не для живых credential flows.

Для checkout приватного backend настройте отдельный read-only credential:

1. Создайте [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new): resource owner — `ramilexe`, repository access — **Only select repositories**, только `fl-capital-backend`, repository permissions — **Contents: Read-only**. Задайте срок действия; остальные разрешения оставьте без доступа (Metadata: Read-only добавляется GitHub автоматически).
2. Сохраните значение в [Actions secrets frontend-репозитория](https://github.com/ramilexe/fl-capital-frontend/settings/secrets/actions) как **repository secret** `BACKEND_READ_TOKEN`. Secret в backend-репозитории или environment secret без привязки задания к этому environment не будет доступен этому workflow.
3. Повторно запустите упавшее задание CI. После истечения срока действия или отзыва токена замените значение secret и повторите запуск.

Стандартный `GITHUB_TOKEN` ограничен frontend-репозиторием и не даёт доступа к приватному backend; увеличение `permissions` в этом workflow не решает межрепозиторный доступ. Поэтому fallback на него отсутствует. При пустом `BACKEND_READ_TOKEN` задание завершается до checkout с инструкцией по настройке. Если GitHub сообщает `Repository not found`, проверьте выбранный репозиторий, разрешение Contents и срок действия токена. Checkout не сохраняет backend credential для последующих команд (`persist-credentials: false`).

GitHub не передаёт repository secrets в workflow для pull request из fork и для Dependabot. Такие запуски также завершаются ошибкой проверки credential; E2E не пропускается скрыто. Не меняйте trigger на `pull_request_target` для выполнения кода PR с секретом. Передача токена в исходный код, логи или тестовые артефакты не требуется.

Следующие административные функции и требования к эксплуатации ведутся в [плане реализации](../docs/frontend-skeleton-implementation-plan.md).

## Работа от имени пользователя

В профиле активного обычного пользователя с постоянным паролем администратор может начать работу от его имени. Причина и дополнительный TOTP не запрашиваются; используется действующий вход администратора с MFA. Режим длится не более 15 минут. Постоянный индикатор показывает обе identity и позволяет вернуться в свой аккаунт. Полный выход завершает исходный вход администратора и не отзывает вход целевого пользователя.

Управление пользователями, изменение пароля/2FA и отзыв сеансов во время режима недоступны. Сейчас доступен реальный просмотр сеансов целевого пользователя. Последующие бизнес-функции подключаются с явным разрешением backend и аудитом реального администратора и effective user. При старте/возврате очищаются защищённые кеши, другие вкладки синхронизируют identity. Заголовок `X-Impersonation-Context` предотвращает повторное выполнение устаревшего запроса под другим аккаунтом; он не является credential и не выбирает серверный режим.

В обоих профилях один сеанс показан отдельным блоком с вложенными действиями. Технические session UUID остаются в API для корреляции. Время входа, активности и событий отображается единым formatter с секундами в Europe/Moscow; календарная дата на главной использует тот же часовой пояс.

Настоящий `e2e/impersonation-live.spec.ts` проверяет start/action/end, оба профиля, возврат и полный выход с сохранением target login. Для обновления материалов user stories можно явно включить безопасный экспорт снимков после входа:

```bash
CAPTURE_IMPERSONATION_STORIES=1 npm run test:e2e:headed -- e2e/impersonation-live.spec.ts
```

Файлы сохраняются в sibling `docs/assets/frontend-impersonation`; обычный CI не выполняет screenshot export. Общий тестовый администратор использует реальные одноразовые TOTP: helper ожидает следующий настоящий временной интервал, если предыдущий код уже использован, без отключения server replay protection.

## Customer management

`/clients` uses the generated `/customers` API contract and requires backend-advertised customer capabilities. Version one is administrator-only and unavailable during impersonation. There is no production customer mock store. Telegram and middle name are required. Full identity details are fetched only through the audited reveal endpoint, held in component state, and hidden on timeout, page hiding or access-context changes.

New printed consents use the contract template and include the customer's tax ID. The customer signs and dates the paper copy, and the employee uploads the signed scan. Deal actions and turnover are unavailable until the deal API is implemented.

«Печать всего пакета» печатает шесть форм выбранной попытки тестирования одним заданием. Уже сформированные документы используются повторно. Отдельный просмотр и печать каждой формы остаются доступными.

Run the real-stack customer checks:

```sh
npm run test:e2e:headed
```

Uploads validate size, detected format, filenames and ZIP bounds; no antivirus service is required in this release. Availability means that the original has been durably stored, not an antivirus verdict. The deferred implementation is preserved in branch `feat/customer-document-antivirus`.

The test harness starts the sibling backend and disposable PostgreSQL, applies migrations and uses a restricted runtime login. It generates credentials and persists synthetic customer records and actual document bytes. It does not intercept customer HTTP responses. Set `CAPTURE_CUSTOMERS_STORIES=1` to save screenshots in sibling `docs/assets/frontend-customers-live`. The separate `test:browser:headed` suite checks frontend contracts using intercepted HTTP and is not end-to-end evidence.

## Ошибки API и локальная проверка

API возвращает `errorCode`, `issues: [{ field, code }]`, `statusCode` и optional `requestId`. Frontend выбирает русское сообщение по коду; raw server messages не выводятся. Неизвестная ошибка получает безопасный fallback. Форма клиента проверяет значения до запроса и показывает ошибки у полей; сервер повторяет проверку и остаётся authoritative.

Чтобы автоматические тесты не занимали порты запущенного приложения для ручного ревью:

```sh
E2E_API_PORT=3102 E2E_HEADLESS=1 npm run test:e2e:headed
E2E_CONTRACT_PORT=5175 npm run test:browser:headed
```

Если backend находится в отдельном worktree, передайте его путь через `E2E_BACKEND_DIR`. По умолчанию используется `../backend`.

Real-stack использует отдельную disposable PostgreSQL и frontend на 5174. Второй набор — отдельные frontend contract tests с перехватом HTTP; он не заменяет проверку реального API. При занятом порте тесты не подключаются молча к существующему приложению.

Проверка Контур.Фокуса с настоящим API запускается отдельно через
`E2E_HEADLESS=1 npm run test:e2e:focus`. Передайте в окружение разрешённый
демо-ключ `FOCUS_API_KEY`. Тест использует только разрешённое демо-юрлицо
и ограничивает общий бюджет на время запуска. Обычный E2E и CI не вызывают
Контур. При необходимости задайте `FOCUS_SCREENSHOT_DIR` для скриншотов
сравнения на десктопе и мобильном устройстве.
