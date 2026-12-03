import { useState } from 'react';
import { usePrivateData } from './use-private-data';
import {
  useMutation,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/shared/lib/date-time';
import { ApiError } from '@/shared/api/client';
import { apiErrorMessage } from '@/shared/api/error-messages';
import type {
  KycCheckDto,
  KycReportDto,
  KycSignalDto,
  KycExchangeDto,
  KycExchangeRevealDto,
} from '@/shared/api/generated';
import { customersApi, type Customer } from './customer-api';
import { CrmPanel, CustomerSelect, CustomerError, Pill } from './CustomerUi';

const stateLabels: Record<KycCheckDto['state'], string> = {
  queued: 'В очереди',
  submitting: 'Отправляется в Beorg',
  processing: 'Beorg обрабатывает паспорт',
  completed: 'Отчёт получен',
  failed: 'Обработка не завершена',
  uncertain: 'Нужно проверить отправку',
};
const signalLabels: Record<KycSignalDto['code'], string> = {
  document_processing: 'Логические проверки документа',
  fraud_check: 'Признаки подделки',
  gosuslugi: 'Действительность паспорта РФ',
  terrorist_extremist: 'Террористы и экстремисты',
  eu_sanctions: 'Санкции ЕС',
  un_consolidated_list: 'Санкции ООН',
  ofac: 'OFAC SDN',
  foreign_agent: 'Иностранные агенты',
  inn: 'Получение ИНН',
};
const statusLabels: Record<KycSignalDto['status'], string> = {
  passed: 'Проверка пройдена',
  attention: 'Требует внимания',
  manual_review: 'Нужна ручная оценка',
  not_performed: 'Не выполнена',
  unavailable: 'Источник недоступен',
  not_applicable: 'Не применяется',
};
const fieldLabels: Record<string, string> = {
  lastName: 'Фамилия',
  firstName: 'Имя',
  middleName: 'Отчество',
  birthDate: 'Дата рождения',
  series: 'Серия паспорта',
  number: 'Номер паспорта',
  issuedAt: 'Дата выдачи',
  issuedBy: 'Кем выдан',
  departmentCode: 'Код подразделения',
  inn: 'ИНН',
};
const comparisons = {
  matches: 'Совпадает',
  differs: 'Отличается',
  missing: 'Не распознано',
} as const;
const inProgress = (state: KycCheckDto['state']) =>
  ['queued', 'submitting', 'processing'].includes(state);

function BeorgReport({ check }: { check: KycCheckDto }) {
  const report = usePrivateData<KycReportDto>((signal) =>
    customersApi.revealKyc(check.customerId, check.checkId, signal),
  );
  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        disabled={report.pending}
        onClick={() => (report.data ? report.hide() : void report.reveal())}
      >
        {report.pending
          ? 'Открываем…'
          : report.data
            ? 'Скрыть данные отчёта'
            : 'Раскрыть сравнение данных'}
      </Button>
      <CustomerError error={report.error} />
      {report.data && (
        <div className="max-h-96 overflow-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="p-3">Поле</th>
                <th className="p-3">В карточке при запуске</th>
                <th className="p-3">Распознано Beorg</th>
                <th className="p-3">Сравнение</th>
              </tr>
            </thead>
            <tbody>
              {report.data.comparisons.map((item) => (
                <tr
                  className="border-b border-border last:border-0"
                  key={item.field}
                >
                  <th className="p-3 font-medium">
                    {fieldLabels[item.field] ?? item.field}
                  </th>
                  <td className="p-3 whitespace-pre-wrap">
                    {item.entered ?? '—'}
                  </td>
                  <td className="p-3 whitespace-pre-wrap">
                    {item.recognized ?? '—'}
                  </td>
                  <td className="p-3">{comparisons[item.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.data.fraudDescription && (
            <p className="border-t border-border p-3 text-sm whitespace-pre-wrap">
              Антифрод Beorg: {report.data.fraudDescription}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function RawResponse({
  check,
  exchange,
}: {
  check: KycCheckDto;
  exchange: KycExchangeDto;
}) {
  const response = usePrivateData<KycExchangeRevealDto>((signal) =>
    customersApi.revealKycResponse(
      check.customerId,
      check.checkId,
      exchange.exchangeId,
      signal,
    ),
  );
  let body = response.data?.responseBody ?? 'Ответ не получен.';
  if (response.data?.responseBody) {
    try {
      body = JSON.stringify(JSON.parse(response.data.responseBody), null, 2);
    } catch {
      /* Plain provider text is rendered escaped. */
    }
  }
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={response.pending}
        onClick={() =>
          response.data ? response.hide() : void response.reveal()
        }
      >
        {response.pending
          ? 'Открываем…'
          : response.data
            ? 'Скрыть ответ'
            : 'Раскрыть ответ'}
      </Button>
      <CustomerError error={response.error} />
      {response.data && (
        <pre className="max-h-64 overflow-auto rounded-lg bg-muted/40 p-3 text-xs whitespace-pre-wrap break-all">
          {body}
        </pre>
      )}
    </div>
  );
}

function ResponseHistory({ check }: { check: KycCheckDto }) {
  const [open, setOpen] = useState(false);
  const query = useInfiniteQuery({
    queryKey: ['customers', 'beorg-responses', check.customerId, check.checkId],
    enabled: open,
    queryFn: ({ pageParam, signal }) =>
      customersApi.kycResponses(
        check.customerId,
        check.checkId,
        pageParam,
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: inProgress(check.state) ? 3000 : false,
    refetchOnWindowFocus: false,
  });
  return (
    <details
      open={open}
      className="rounded-xl border border-border"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer p-3 text-sm font-medium">
        Все ответы Beorg по этой попытке
      </summary>
      {open && (
        <div className="space-y-3 p-3 pt-0">
          <CustomerError error={query.error} />
          <div className="max-h-80 overflow-auto">
            {query.isPending ? (
              <p className="p-3 text-sm">Загружаем ответы…</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="p-2">Время</th>
                    <th className="p-2">Операция</th>
                    <th className="p-2">HTTP</th>
                    <th className="p-2">Ответ</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data?.pages
                    .flatMap((page) => page.items)
                    .map((exchange) => (
                      <tr
                        key={exchange.exchangeId}
                        className="border-t border-border align-top"
                      >
                        <td className="p-2 whitespace-nowrap">
                          {formatDateTime(exchange.receivedAt)} МСК
                        </td>
                        <td className="p-2">
                          {exchange.operation === 'submit'
                            ? 'Отправка документа'
                            : 'Получение результата'}
                        </td>
                        <td className="p-2">
                          {exchange.responseStatus ?? 'Нет ответа'}
                          {exchange.truncated ? ' · неполный ответ' : ''}
                        </td>
                        <td className="p-2">
                          <RawResponse check={check} exchange={exchange} />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
          {query.hasNextPage && (
            <Button
              variant="outline"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Предыдущие ответы
            </Button>
          )}
        </div>
      )}
    </details>
  );
}

function AttemptDetails({
  check,
  onResolve,
  resolving,
}: {
  check: KycCheckDto;
  onResolve: () => void;
  resolving: boolean;
}) {
  return (
    <article
      aria-label="Выбранная попытка Beorg"
      className="space-y-4 rounded-xl border border-border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{stateLabels[check.state]}</strong>
        <time className="text-xs text-muted-foreground">
          {formatDateTime(check.createdAt)} МСК
        </time>
      </div>
      <p className="text-sm">
        Скан: <strong>{check.fileName ?? 'Исходный файл недоступен'}</strong>
      </p>
      <Link
        className="text-xs text-primary hover:underline"
        to={'/users/' + check.createdBy}
      >
        Инициатор проверки
      </Link>
      <div className="min-h-10 text-sm">
        {check.stale && (
          <p className="text-amber-700 dark:text-amber-300">
            Данные или паспорт изменились. Отчёт относится к предыдущей версии.
          </p>
        )}
        {check.errorCode && (
          <p role="status" className="text-amber-700 dark:text-amber-300">
            {apiErrorMessage(new ApiError(503, check.errorCode))}
          </p>
        )}
      </div>
      <dl className="grid min-h-64 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.entries(signalLabels) as [KycSignalDto['code'], string][]).map(
          ([code, label]) => {
            const signal = check.checks.find((item) => item.code === code);
            return (
              <div key={code} className="space-y-1">
                <dt className="text-sm">{label}</dt>
                <dd>
                  <Pill
                    tone={
                      signal?.status === 'passed'
                        ? 'good'
                        : signal?.status === 'not_applicable'
                          ? 'neutral'
                          : 'warn'
                    }
                  >
                    {signal
                      ? statusLabels[signal.status]
                      : inProgress(check.state)
                        ? 'Ожидание результата'
                        : 'Не выполнена'}
                  </Pill>
                </dd>
              </div>
            );
          },
        )}
      </dl>
      <p className="min-h-5 text-sm text-muted-foreground">
        {check.comparisons.length
          ? 'Совпадает полей: ' +
            check.comparisons.filter((item) => item.status === 'matches')
              .length +
            '. Отличается или не распознано: ' +
            check.comparisons.filter((item) => item.status !== 'matches')
              .length +
            '.'
          : 'Сравнение появится после получения отчёта.'}
      </p>
      {check.state === 'completed' && <BeorgReport check={check} />}
      {check.state === 'uncertain' && (
        <Button
          type="button"
          variant="outline"
          disabled={resolving}
          onClick={() => {
            if (
              window.confirm(
                'Beorg мог принять предыдущий запрос. Вы проверили историю в Beorg и разрешаете новый запуск?',
              )
            )
              onResolve();
          }}
        >
          Разрешить повторный запуск
        </Button>
      )}
      <ResponseHistory check={check} />
    </article>
  );
}

export function CustomerBeorg({
  customer,
  personId,
}: {
  customer: Customer;
  personId: number | undefined;
}) {
  const cache = useQueryClient(),
    [selectedFile, setSelectedFile] = useState(''),
    [selectedAttempt, setSelectedAttempt] = useState<string | null>(null);
  const key = ['customers', 'beorg', customer.customerId, personId] as const;
  const query = useInfiniteQuery({
    queryKey: key,
    enabled: !!personId,
    queryFn: ({ pageParam, signal }) =>
      customersApi.kyc(customer.customerId, personId!, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: (state) =>
      state.state.data?.pages[0]?.items.some((item) => inProgress(item.state))
        ? 3000
        : false,
    refetchOnWindowFocus: false,
  });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const files = customer.documents.filter(
    (file) =>
      file.customerPersonId === personId &&
      file.kind === 'identity' &&
      file.state === 'available',
  );
  const fileId = files.some((file) => file.documentFileId === selectedFile)
    ? selectedFile
    : (files[0]?.documentFileId ?? '');
  const identity = customer.identityDocuments.find(
    (item) => item.customerPersonId === personId && item.isCurrent,
  );
  const active = items.some(
    (item) => inProgress(item.state) || item.state === 'uncertain',
  );
  const selected =
    items.find((item) => item.checkId === selectedAttempt) ?? items[0];
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const start = useMutation({
    mutationFn: () =>
      customersApi.startKyc(customer.customerId, {
        version: customer.version,
        personId: personId!,
        identityDocumentId: identity!.customerIdentityDocumentId,
        fileId,
      }),
    onSuccess: async (check) => {
      setSelectedAttempt(check.checkId);
      await refresh();
    },
  });
  const resolve = useMutation({
    mutationFn: (checkId: string) =>
      customersApi.resolveKyc(customer.customerId, checkId),
    onSuccess: refresh,
  });
  return (
    <CrmPanel
      id="customer-beorg"
      title="Beorg: документы и история отправок"
      description="Каждый запуск сохраняется отдельно. Отчёт Beorg не меняет итоговый KYC автоматически."
    >
      <div className="space-y-5 p-5 sm:p-7">
        {customer.customerType === 'company' && (
          <p className="text-sm text-muted-foreground">
            Проверяется выбранный представитель. Решение по организации
            принимается отдельно.
          </p>
        )}
        {!personId ? (
          <p className="text-sm">Сначала добавьте и выберите представителя.</p>
        ) : (
          <>
            <CustomerError
              error={query.error ?? start.error ?? resolve.error}
            />
            {query.isPending ? (
              <p className="text-sm text-muted-foreground">
                Загружаем проверки…
              </p>
            ) : (
              <>
                {query.data && !query.data.pages[0]?.enabled && (
                  <p role="status" className="text-sm text-muted-foreground">
                    Проверка Beorg сейчас недоступна.
                  </p>
                )}
                {!identity && (
                  <p className="text-sm text-muted-foreground">
                    Сначала заполните реквизиты паспорта.
                  </p>
                )}
                {files.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Загрузите скан паспорта в разделе документов: JPEG, PNG или
                    PDF, от 10 КБ до 5 МБ.
                  </p>
                ) : (
                  <CustomerSelect
                    name="beorgFile"
                    label="Скан для новой отправки"
                    value={fileId}
                    onValueChange={setSelectedFile}
                    items={files.map((file) => ({
                      value: file.documentFileId,
                      label: file.originalName,
                    }))}
                  />
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    disabled={
                      !query.data?.pages[0]?.enabled ||
                      !identity ||
                      !fileId ||
                      active ||
                      start.isPending
                    }
                    onClick={() => start.mutate()}
                  >
                    {start.isPending
                      ? 'Запускаем…'
                      : items.length
                        ? 'Отправить на проверку ещё раз'
                        : 'Проверить через Beorg'}
                  </Button>
                  <a
                    className="text-sm text-primary hover:underline"
                    href="#customer-checks"
                  >
                    Итоговое ручное решение KYC
                  </a>
                </div>
                <p className="min-h-5 text-sm text-muted-foreground">
                  {active
                    ? 'Текущая отправка ещё не завершена. Статус обновляется автоматически.'
                    : 'Можно выбрать другой сохранённый скан и создать новую попытку. Предыдущие результаты останутся в истории.'}
                </p>
                {items.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold">История отправок</h3>
                    <div className="max-h-56 overflow-auto rounded-xl border border-border">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr>
                            <th className="p-3">Отправлена</th>
                            <th className="p-3">Документ</th>
                            <th className="p-3">Состояние</th>
                            <th className="p-3">Просмотр</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((item) => (
                            <tr
                              key={item.checkId}
                              className={
                                'border-t border-border ' +
                                (selected?.checkId === item.checkId
                                  ? 'bg-primary/5'
                                  : '')
                              }
                            >
                              <td className="p-3 whitespace-nowrap">
                                {formatDateTime(item.createdAt)} МСК
                              </td>
                              <td className="p-3">
                                {item.fileName ?? 'Файл недоступен'}
                              </td>
                              <td className="p-3">{stateLabels[item.state]}</td>
                              <td className="p-3">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setSelectedAttempt(item.checkId)
                                  }
                                  disabled={selected?.checkId === item.checkId}
                                >
                                  {selected?.checkId === item.checkId
                                    ? 'Выбрана'
                                    : 'Открыть'}
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {query.hasNextPage && (
                      <Button
                        variant="outline"
                        disabled={query.isFetchingNextPage}
                        onClick={() => void query.fetchNextPage()}
                      >
                        Предыдущие отправки
                      </Button>
                    )}
                  </div>
                )}
                {selected && (
                  <AttemptDetails
                    key={selected.checkId}
                    check={selected}
                    onResolve={() => resolve.mutate(selected.checkId)}
                    resolving={resolve.isPending}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    </CrmPanel>
  );
}
