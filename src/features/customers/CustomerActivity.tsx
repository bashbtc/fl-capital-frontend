import { formatCalendarDate } from '@/shared/lib/date-time';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import type { CustomerHistoryRevealDto } from '@/shared/api/generated';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/shared/lib/date-time';
import {
  customersApi,
  customerActionLabels,
  customerTypeLabels,
  reviewKindLabels,
  reviewStateLabels,
  documentKindLabels,
} from './customer-api';
import { CrmPanel, CustomerError } from './CustomerUi';

const fieldLabels: Record<string, string> = {
  documentTypeId: 'Тип документа',
  formatCode: 'Образец документа',
  birthDate: 'Дата рождения',
  citizenship: 'Гражданство',
  address: 'Адрес',
  number: 'Номер документа',
  series: 'Серия',
  issuedAt: 'Дата выдачи',
  issuedBy: 'Кем выдан',
  issuingCountry: 'Страна выдачи',
  departmentCode: 'Код подразделения',
  expiresAt: 'Срок действия',
  rightToStayDocument: 'Право пребывания',
  rightToStayExpiresAt: 'Срок пребывания',
  text: 'Комментарий',
  originalName: 'Название файла',
  kind: 'Тип записи',
  state: 'Решение проверки',
  evidence: 'Основание проверки',
  expiresOn: 'Срок проверки',
  rightToStayRequired: 'Требуется право пребывания',
  network: 'Сеть кошелька',
  label: 'Название кошелька',
  customerType: 'Тип клиента',
  email: 'Электронная почта',
  phone: 'Телефон',
  telegram: 'Telegram',
  inn: 'ИНН',
  companyName: 'Название организации',
  shortName: 'Краткое название',
  kpp: 'КПП',
  ogrn: 'ОГРН',
  ogrnip: 'ОГРНИП',
  legalAddress: 'Юридический адрес',
  registrationPlace: 'Место регистрации',
  registeredAddress: 'Адрес регистрации физического лица',
  usesNpd: 'Применение НПД',
  firstName: 'Имя',
  middleName: 'Отчество',
  lastName: 'Фамилия',
  position: 'Должность',
  authority: 'Основание полномочий',
  activityDescription: 'Деятельность клиента',
  purchasePurpose: 'Цель покупки',
  salePurpose: 'Цель продажи',
  bank: 'Банк',
  bik: 'БИК',
  accountNumber: 'Расчётный счёт',
  correspondentAccount: 'Корреспондентский счёт',
};
const valueFields = [
  'customerType',
  'companyName',
  'shortName',
  'kpp',
  'ogrn',
  'usesNpd',
];
function valueLabel(field: string, value: unknown): string {
  if (value === null) return 'Не указано';
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет';
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'string') return 'Не указано';
  if (
    [
      'birthDate',
      'issuedAt',
      'expiresAt',
      'rightToStayExpiresAt',
      'expiresOn',
    ].includes(field)
  )
    return formatCalendarDate(value);
  if (field === 'kind' && Object.hasOwn(reviewKindLabels, value))
    return reviewKindLabels[value as keyof typeof reviewKindLabels];
  if (field === 'kind' && Object.hasOwn(documentKindLabels, value))
    return documentKindLabels[value as keyof typeof documentKindLabels];
  if (field === 'state' && Object.hasOwn(reviewStateLabels, value))
    return reviewStateLabels[value as keyof typeof reviewStateLabels];
  return field === 'customerType'
    ? Object.hasOwn(customerTypeLabels, value)
      ? customerTypeLabels[value as keyof typeof customerTypeLabels]
      : value
    : value;
}
function ChangeDetails({
  action,
  details,
}: {
  action: string;
  details: Record<string, unknown>;
}) {
  const changed = Array.isArray(details.changedFields)
    ? details.changedFields.filter(
        (field): field is string =>
          typeof field === 'string' && Object.hasOwn(fieldLabels, field),
      )
    : [];
  const changes = Array.isArray(details.changes)
    ? details.changes.filter(
        (
          item,
        ): item is {
          field: string;
          from: string | boolean | null;
          to: string | boolean | null;
        } => {
          if (!item || typeof item !== 'object') return false;
          const change = item as Record<string, unknown>;
          return (
            typeof change.field === 'string' &&
            valueFields.includes(change.field) &&
            changed.includes(change.field) &&
            ['from', 'to'].every(
              (key) =>
                change[key] === null ||
                typeof change[key] === 'string' ||
                typeof change[key] === 'boolean',
            )
          );
        },
      )
    : [];
  return (
    <div className="mt-3 space-y-2 text-sm">
      {action.startsWith('customer.investor_') &&
        typeof details.to === 'boolean' && (
          <div className="rounded-xl bg-muted/50 p-3">
            <p>
              Статус:{' '}
              {details.from === true
                ? 'Квалифицированный'
                : 'Неквалифицированный'}{' '}
              → {details.to ? 'Квалифицированный' : 'Неквалифицированный'}
            </p>
            <p>
              Дата присвоения:{' '}
              {typeof details.qualifiedOn === 'string'
                ? formatCalendarDate(details.qualifiedOn)
                : '—'}
            </p>
            {typeof details.previousQualifiedOn === 'string' && (
              <p className="text-muted-foreground">
                Предыдущая дата:{' '}
                {formatCalendarDate(details.previousQualifiedOn)}
              </p>
            )}
          </div>
        )}
      {changes.length > 0 && (
        <dl className="space-y-2 rounded-xl bg-muted/50 p-3">
          {changes.map((change) => (
            <div
              key={change.field}
              className="grid gap-1 sm:grid-cols-[12rem_1fr]"
            >
              <dt className="font-medium">{fieldLabels[change.field]}</dt>
              <dd className="break-words">
                <span className="text-muted-foreground">
                  {valueLabel(change.field, change.from)}
                </span>
                <span aria-label="изменено на"> → </span>
                <span>{valueLabel(change.field, change.to)}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {changed.filter(
        (field) => !changes.some((change) => change.field === field),
      ).length > 0 && (
        <p className="text-muted-foreground">
          Изменённые поля:{' '}
          {changed
            .filter(
              (field) => !changes.some((change) => change.field === field),
            )
            .map((field) => fieldLabels[field])
            .join(', ')}
        </p>
      )}
      {action === 'customer.review_recorded' &&
        typeof details.kind === 'string' &&
        typeof details.state === 'string' &&
        Object.hasOwn(reviewKindLabels, details.kind) &&
        Object.hasOwn(reviewStateLabels, details.state) && (
          <p>
            {reviewKindLabels[details.kind as keyof typeof reviewKindLabels]}:{' '}
            {reviewStateLabels[details.state as keyof typeof reviewStateLabels]}
          </p>
        )}
      {action === 'customer.identity_document_updated' &&
        typeof details.revision === 'number' && (
          <p>Реквизиты документа обновлены · версия {details.revision}</p>
        )}
    </div>
  );
}

function ProtectedChanges({ id, eventId }: { id: number; eventId: string }) {
  const [changes, setChanges] = useState<
    CustomerHistoryRevealDto['changes'] | null
  >(null);
  const epoch = useRef(0);
  const queries = useQueryClient();
  const reveal = useMutation({
    onSuccess: () =>
      queries.invalidateQueries({ queryKey: ['customers', id, 'activity'] }),
    mutationFn: async () => {
      const request = ++epoch.current;
      const result = await customersApi.revealHistory(id, eventId);
      if (request === epoch.current && !document.hidden)
        setChanges(result.changes);
    },
  });
  useEffect(() => {
    const lifetime = epoch;
    const hide = () => {
      if (document.hidden) {
        epoch.current++;
        setChanges(null);
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      lifetime.current++;
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
  useEffect(() => {
    if (!changes) return;
    const timer = setTimeout(() => {
      epoch.current++;
      setChanges(null);
    }, 300000);
    return () => clearTimeout(timer);
  }, [changes]);
  return (
    <div className="mt-3 space-y-3">
      <Button
        variant="outline"
        disabled={reveal.isPending}
        onClick={() => {
          if (changes) {
            epoch.current++;
            setChanges(null);
            reveal.reset();
          } else reveal.mutate();
        }}
      >
        {reveal.isPending
          ? 'Раскрываем…'
          : changes
            ? 'Скрыть изменения'
            : 'Раскрыть изменения'}
      </Button>
      <CustomerError error={reveal.error} />
      {changes && (
        <dl className="space-y-3 rounded-xl border border-border p-3 text-sm">
          {changes
            .filter((change) => Object.hasOwn(fieldLabels, change.field))
            .map((change) => (
              <div
                key={change.field}
                className="grid gap-1 sm:grid-cols-[12rem_1fr]"
              >
                <dt className="font-semibold">{fieldLabels[change.field]}</dt>
                <dd className="whitespace-pre-wrap break-words">
                  <span className="text-muted-foreground">
                    {valueLabel(change.field, change.from)}
                  </span>
                  <span aria-label="изменено на"> → </span>
                  <span>{valueLabel(change.field, change.to)}</span>
                </dd>
              </div>
            ))}
        </dl>
      )}
    </div>
  );
}

export function CustomerActivity({ id }: { id: number }) {
  const { state } = useAuth();
  const canReveal =
    state.user?.capabilities?.includes('customer.history.reveal') === true;
  const history = useInfiniteQuery({
    queryKey: ['customers', id, 'activity'],
    queryFn: ({ pageParam }) => customersApi.activity(id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return (
    <CrmPanel
      title="История изменений"
      description="Действия сотрудников и факты доступа к данным."
    >
      <div className="space-y-4 p-5 sm:p-7">
        <CustomerError error={history.error} />
        {history.data?.pages
          .flatMap((page) => page.items)
          .map((event) => (
            <article
              key={event.id}
              className="border-b border-border pb-4 last:border-0"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="text-sm">
                  {customerActionLabels[event.action] ?? 'Действие с клиентом'}
                </strong>
                <time className="text-xs text-muted-foreground">
                  {formatDateTime(event.occurredAt)} МСК
                </time>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {event.actorUserId && event.actorDisplayName ? (
                  <Link
                    to={`/users/${event.actorUserId}`}
                    className="text-primary underline underline-offset-2"
                  >
                    {event.actorDisplayName}
                  </Link>
                ) : event.actorUserId ? (
                  'Сотрудник удалён'
                ) : (
                  'Системное действие'
                )}
                {event.impersonationSessionUuid
                  ? ` · От имени пользователя ID ${event.effectiveUserId}`
                  : ''}
              </p>
              <ChangeDetails action={event.action} details={event.details} />
              {canReveal && typeof event.details.snapshotId === 'string' && (
                <ProtectedChanges id={id} eventId={event.id} />
              )}
            </article>
          ))}
        {history.hasNextPage && (
          <Button
            variant="outline"
            disabled={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            Ещё события
          </Button>
        )}
      </div>
    </CrmPanel>
  );
}
