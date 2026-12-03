import { useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { fieldIssueMessage } from '@/shared/api/error-messages';
import { ApiError } from '@/shared/api/client';
import type {
  CompanyCallDto,
  CompanyCheckDto,
  CompanyMethodDto,
  StartCompanyCheckDto,
} from '@/shared/api/generated';
import { formatDateTime } from '@/shared/lib/date-time';
import { CompanyFocusReport } from './CompanyFocusReport';
import { CrmPanel, CustomerError, Pill } from './CustomerUi';
import { focusApi, methodLabel } from './company-focus-api';
import { usePrivateData } from './use-private-data';
import type { Customer } from './customer-api';

const statusLabel: Record<CompanyCheckDto['state'], string> = {
  queued: 'В очереди',
  running: 'Выполняется',
  completed: 'Отчёт готов',
  partial: 'Частичный отчёт',
  failed: 'Отчёт не получен',
};
const callStatus: Record<CompanyMethodDto['state'], string> = {
  queued: 'Ожидает',
  running: 'Выполняется',
  succeeded: 'Получен',
  failed: 'Ошибка',
  skipped: 'Пропущен',
  interrupted: 'Прерван',
};
const failureLabel: Record<NonNullable<CompanyMethodDto['failure']>, string> = {
  invalid_request: 'Некорректный запрос',
  access_or_limit_denied: 'Доступ или лимит провайдера',
  rate_limited: 'Превышена частота запросов',
  timeout: 'Провайдер не успел ответить',
  unavailable: 'Провайдер временно недоступен',
  invalid_response: 'Неподдерживаемый ответ',
  subject_not_found: 'Организация не найдена в реестре',
  subject_mismatch: 'Реквизиты не совпали',
  interrupted: 'Запрос прерван',
  deadline: 'Истекло время выполнения',
};
const active = (item: CompanyCheckDto) =>
  item.state === 'queued' || item.state === 'running';

function CallResponse({
  id,
  checkId,
  item,
  canReveal,
}: {
  id: number;
  checkId: number;
  item: CompanyCallDto;
  canReveal: boolean;
}) {
  const raw = usePrivateData((signal) =>
    focusApi.response(id, checkId, item.requestId, signal),
  );
  return (
    <li className="space-y-2 rounded-lg border border-border p-3 text-sm">
      <p>
        <strong>{methodLabel[item.method]}</strong> · попытка {item.attempt} ·{' '}
        {callStatus[item.state]}
        {item.status !== null && <> · HTTP {item.status}</>}
        {item.receivedAt && <> · {formatDateTime(item.receivedAt)} МСК</>}
        {item.failure && <> · {failureLabel[item.failure]}</>}
        {item.retryOfRequestId !== null && (
          <> · повтор запроса №{item.retryOfRequestId}</>
        )}
        {item.truncated && <> · превышен лимит размера</>}
      </p>
      {canReveal && item.observedAt && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={raw.pending}
          onClick={() => (raw.data ? raw.hide() : void raw.reveal())}
        >
          {raw.data ? 'Скрыть ответ' : 'Раскрыть исходный ответ'}
        </Button>
      )}
      <CustomerError error={raw.error} />
      {raw.data &&
        (raw.data.body === null ? (
          <p className="text-muted-foreground">Тело ответа недоступно.</p>
        ) : (
          <pre className="max-h-72 max-w-full overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted p-3 text-xs">
            {raw.data.body}
          </pre>
        ))}
    </li>
  );
}

function Calls({
  id,
  checkId,
  canReveal,
  isActive,
}: {
  id: number;
  checkId: number;
  canReveal: boolean;
  isActive: boolean;
}) {
  const calls = useInfiniteQuery({
    queryKey: ['customers', 'focus', id, 'requests', checkId],
    queryFn: ({ pageParam, signal }) =>
      focusApi.requests(id, checkId, pageParam, signal),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    refetchInterval: () => (isActive && !document.hidden ? 3000 : false),
  });
  const items = calls.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <div className="space-y-3">
      <CustomerError error={calls.error} />
      {calls.isPending && <p role="status">Загружаем историю запросов…</p>}
      {calls.isSuccess && items.length === 0 && (
        <p className="text-sm text-muted-foreground">Запросов пока нет.</p>
      )}
      <ul className="space-y-2">
        {items.map((item) => (
          <CallResponse
            key={item.requestId}
            id={id}
            checkId={checkId}
            item={item}
            canReveal={canReveal}
          />
        ))}
      </ul>
      {calls.hasNextPage && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={calls.isFetchingNextPage}
          onClick={() => void calls.fetchNextPage()}
        >
          Ещё запросы
        </Button>
      )}
    </div>
  );
}

function CheckDetail({
  id,
  item,
  canReveal,
  onUse,
}: {
  id: number;
  item: CompanyCheckDto;
  canReveal: boolean;
  onUse: (item: CompanyCheckDto) => void;
}) {
  const [showCalls, setShowCalls] = useState(false);
  const report = usePrivateData((signal) =>
    focusApi.reveal(id, item.checkId, signal),
  );
  const canUse =
    !!report.data &&
    item.isCurrent &&
    report.data.check.isCurrent &&
    (item.state === 'completed' || item.state === 'partial');
  return (
    <div className="space-y-4 border-t border-border p-4">
      <ul className="grid gap-2 sm:grid-cols-2">
        {item.methods.map((method) => (
          <li
            key={method.method}
            className="rounded-lg bg-muted/30 p-2 text-sm"
          >
            <strong>{methodLabel[method.method]}</strong> ·{' '}
            {callStatus[method.state]}
            {method.failure && <> · {failureLabel[method.failure]}</>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {canReveal && item.hasReport && (
          <Button
            type="button"
            variant="outline"
            disabled={report.pending}
            onClick={() => (report.data ? report.hide() : void report.reveal())}
          >
            {report.data ? 'Скрыть отчёт' : 'Раскрыть отчёт'}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => setShowCalls(!showCalls)}
        >
          {showCalls ? 'Скрыть историю запросов' : 'История запросов'}
        </Button>
        {canUse && (
          <Button type="button" onClick={() => onUse(item)}>
            Использовать как основание КУС
          </Button>
        )}
      </div>
      <CustomerError error={report.error} />
      {report.data && <CompanyFocusReport data={report.data} />}
      {showCalls && (
        <Calls
          id={id}
          checkId={item.checkId}
          canReveal={canReveal}
          isActive={active(item)}
        />
      )}
    </div>
  );
}

export function CustomerFocus({
  customer,
  canReveal,
  onUse,
}: {
  customer: Customer;
  canReveal: boolean;
  onUse: (item: CompanyCheckDto) => void;
}) {
  const id = customer.customerId;
  const [selected, setSelected] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [started, setStarted] = useState(false);
  const launch = useRef<StartCompanyCheckDto | null>(null);
  const inFlight = useRef(false);
  const history = useInfiniteQuery({
    queryKey: ['customers', 'focus', id, 'history'],
    enabled: customer.customerType === 'company',
    queryFn: ({ pageParam, signal }) => focusApi.history(id, pageParam, signal),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    refetchInterval: (query) =>
      !document.hidden && query.state.data?.pages[0]?.items.some(active)
        ? 3000
        : false,
  });
  const first = history.data?.pages[0];
  const items = history.data?.pages.flatMap((page) => page.items) ?? [];
  if (customer.customerType !== 'company') return null;
  async function start() {
    if (inFlight.current) return;
    inFlight.current = true;
    setStarting(true);
    setError(null);
    setStarted(false);
    try {
      launch.current ??= {
        requestId: crypto.randomUUID(),
        customerVersion: customer.version,
      };
      const result = await focusApi.start(id, launch.current);
      launch.current = null;
      setStarted(true);
      setSelected(result.checkId);
      await history.refetch();
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status >= 400 &&
        cause.status < 500 &&
        ![401, 408, 429].includes(cause.status)
      )
        launch.current = null;
      setError(cause);
      if (
        cause instanceof ApiError &&
        cause.errorCode === 'company_check_active'
      )
        void history.refetch();
    } finally {
      inFlight.current = false;
      setStarting(false);
    }
  }
  return (
    <CrmPanel
      id="customer-company-checks"
      title="Проверка компании · Контур.Фокус"
      description="Сверка реквизитов с реестром и сведения о рисках. Итоговое решение по КУС сотрудник сохраняет отдельно."
    >
      <div className="space-y-4 p-5 sm:p-7">
        {history.isPending && <p role="status">Загружаем историю проверок…</p>}
        <CustomerError error={history.error} />
        {first && (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={() => void start()}
              disabled={
                !first.enabled ||
                !first.applicable ||
                starting ||
                items.some(active)
              }
            >
              {starting ? 'Запускаем…' : 'Запустить проверку'}
            </Button>
            {!first.enabled && (
              <p className="text-sm text-muted-foreground">
                Новые проверки отключены.
              </p>
            )}
            {first.nextProviderRequestAt && (
              <p className="text-sm text-muted-foreground">
                Следующий запрос возможен после{' '}
                {formatDateTime(first.nextProviderRequestAt)} МСК.
              </p>
            )}
          </div>
        )}
        <CustomerError error={error} />
        {error instanceof ApiError && error.issues.length > 0 && (
          <ul className="text-sm text-destructive">
            {error.issues.map((issue) => (
              <li key={issue.field + ':' + issue.code}>
                {fieldIssueMessage(
                  issue,
                  issue.field === 'inn'
                    ? 'ИНН'
                    : issue.field === 'ogrn'
                      ? 'ОГРН'
                      : 'Реквизиты',
                )}
              </li>
            ))}
          </ul>
        )}
        {started && (
          <p
            role="status"
            className="text-sm text-emerald-700 dark:text-emerald-300"
          >
            Проверка принята.
          </p>
        )}
        {first && items.length === 0 && (
          <p className="text-sm text-muted-foreground">Проверок пока нет.</p>
        )}
        {items.map((item) => (
          <article
            key={item.checkId}
            className="min-w-0 overflow-hidden rounded-xl border border-border"
          >
            <button
              type="button"
              aria-expanded={selected === item.checkId}
              className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 p-4 text-left text-sm hover:bg-muted/50"
              onClick={() =>
                setSelected(selected === item.checkId ? null : item.checkId)
              }
            >
              <strong>Проверка №{item.checkId}</strong>
              <Pill tone={item.state === 'completed' ? 'good' : 'warn'}>
                {statusLabel[item.state]}
              </Pill>
              {!item.isCurrent && <Pill tone="warn">Устарела</Pill>}
              <span className="text-muted-foreground">
                {formatDateTime(item.createdAt)} МСК
                {item.author && <> · {item.author}</>}
              </span>
              {item.failure && (
                <span className="text-muted-foreground">
                  {failureLabel[item.failure]}
                </span>
              )}
            </button>
            {selected === item.checkId && (
              <CheckDetail
                key={
                  item.checkId +
                  ':' +
                  customer.version +
                  ':' +
                  String(canReveal)
                }
                id={id}
                item={item}
                canReveal={canReveal}
                onUse={onUse}
              />
            )}
          </article>
        ))}
        {history.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            disabled={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            Ещё проверки
          </Button>
        )}
      </div>
    </CrmPanel>
  );
}
