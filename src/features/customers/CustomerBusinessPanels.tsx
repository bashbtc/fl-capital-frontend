import { useState } from 'react';
import { Link } from 'react-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { formatCalendarDate, formatDateTime } from '@/shared/lib/date-time';
import {
  customersApi,
  reviewKindLabels,
  reviewStateLabels,
  type Customer,
  type RepresentativeInputDto,
  type BankAccountInputDto,
  type CustomerQuestionnaireDto,
} from './customer-api';
import {
  CustomerSelect,
  CrmPanel,
  CustomerActionForm,
  CustomerTextInput,
  CustomerError,
  Pill,
  customerInputClass,
} from './CustomerUi';

export function CustomerRepresentatives({
  customer,
  selected,
  onSelect,
  afterSave,
}: {
  customer: Customer;
  selected: number | undefined;
  onSelect: (id: number) => void;
  afterSave: () => Promise<unknown>;
}) {
  const [editing, setEditing] = useState<Customer['persons'][number] | null>(
    null,
  );
  const names = [
    ['lastName', 'Фамилия'],
    ['firstName', 'Имя'],
    ['middleName', 'Отчество'],
    ['position', 'Должность'],
    ['authority', 'Основание полномочий'],
  ] as const;
  return (
    <CrmPanel
      id="customer-representatives"
      title="Представители организации"
      description="Выбор применяется к текущим документам и проверкам; старые согласия сохраняют своего подписанта."
    >
      <div className="space-y-5 p-5 sm:p-7">
        <div className="space-y-3">
          {customer.persons.map((person) => (
            <div
              key={person.customerPersonId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"
            >
              <label className="flex items-start gap-3">
                <input
                  type="radio"
                  name="representative"
                  checked={selected === person.customerPersonId}
                  onChange={() => onSelect(person.customerPersonId)}
                />
                <span>
                  <strong>
                    {person.lastName} {person.firstName} {person.middleName}
                  </strong>
                  <span className="block text-sm text-muted-foreground">
                    {person.position} · {person.authority}
                  </span>
                </span>
              </label>
              <Button variant="ghost" onClick={() => setEditing(person)}>
                Изменить представителя
              </Button>
            </div>
          ))}
        </div>
        <CustomerActionForm
          key={`${editing?.customerPersonId ?? 'new'}:${editing?.version ?? 0}`}
          label={editing ? 'Сохранить представителя' : 'Добавить представителя'}
          afterSave={async () => {
            setEditing(null);
            await afterSave();
          }}
          onSave={(data) =>
            customersApi.representative(
              customer.customerId,
              Object.fromEntries(
                names.map(([field]) => [field, String(data.get(field))]),
              ) as RepresentativeInputDto,
              editing?.customerPersonId,
              editing?.version,
            )
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {names.map(([field, label]) => (
              <CustomerTextInput
                key={field}
                name={field}
                label={label}
                defaultValue={editing?.[field] ?? ''}
                maxLength={
                  field === 'authority'
                    ? 1000
                    : field === 'position'
                      ? 500
                      : 100
                }
              />
            ))}
          </div>
          {editing && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditing(null)}
            >
              Отменить изменение представителя
            </Button>
          )}
        </CustomerActionForm>
      </div>
    </CrmPanel>
  );
}

export function CustomerBankAccounts({
  customer,
  afterSave,
}: {
  customer: Customer;
  afterSave: () => Promise<unknown>;
}) {
  const [editing, setEditing] = useState<
    Customer['bankAccounts'][number] | null
  >(null);
  const fields = [
    ['bank', 'Банк'],
    ['bik', 'БИК'],
    ['accountNumber', 'Расчётный счёт'],
    ['correspondentAccount', 'Корреспондентский счёт'],
  ] as const;
  return (
    <CrmPanel title="Банковские реквизиты">
      <div className="space-y-5 p-5 sm:p-7">
        {customer.bankAccounts.map((account) => (
          <article
            key={account.customerBankAccountId}
            className="rounded-xl border border-border p-4 text-sm"
          >
            <strong>{account.bank}</strong>
            <p>БИК {account.bik}</p>
            <p className="break-all">Счёт {account.accountNumber}</p>
            <p className="break-all">
              Корр. счёт {account.correspondentAccount}
            </p>
            <Button variant="ghost" onClick={() => setEditing(account)}>
              Изменить реквизиты
            </Button>
          </article>
        ))}
        <CustomerActionForm
          key={`${editing?.customerBankAccountId ?? 'new'}:${editing?.version ?? 0}`}
          label={editing ? 'Сохранить реквизиты' : 'Добавить реквизиты'}
          afterSave={async () => {
            setEditing(null);
            await afterSave();
          }}
          onSave={(data) =>
            customersApi.bankAccount(
              customer.customerId,
              Object.fromEntries(
                fields.map(([field]) => [field, String(data.get(field))]),
              ) as BankAccountInputDto,
              editing?.customerBankAccountId,
              editing?.version,
            )
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map(([field, label]) => (
              <CustomerTextInput
                key={field}
                name={field}
                label={label}
                defaultValue={editing?.[field] ?? ''}
                maxLength={field === 'bank' ? 500 : field === 'bik' ? 9 : 20}
              />
            ))}
          </div>
          {editing && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditing(null)}
            >
              Отменить изменение реквизитов
            </Button>
          )}
        </CustomerActionForm>
      </div>
    </CrmPanel>
  );
}

export function CustomerQuestionnaire({
  customer,
  afterSave,
}: {
  customer: Customer;
  afterSave: () => Promise<unknown>;
}) {
  const [saved, setSaved] = useState(false);
  const fields = [
    ['activityDescription', 'Деятельность клиента'],
    ['purchasePurpose', 'Цель покупки'],
    ['salePurpose', 'Цель продажи'],
  ] as const;
  return (
    <CrmPanel title="Анкета клиента">
      <div className="space-y-4 p-5 sm:p-7" onChange={() => setSaved(false)}>
        <CustomerActionForm
          key={customer.questionnaire?.version ?? 0}
          afterSave={async () => {
            await afterSave();
            setSaved(true);
          }}
          label="Сохранить анкету"
          onSave={(data) => {
            setSaved(false);
            return customersApi.questionnaire(customer.customerId, {
              ...Object.fromEntries(
                fields.map(([field]) => [field, String(data.get(field) ?? '')]),
              ),
              version: customer.questionnaire?.version ?? 1,
            } as CustomerQuestionnaireDto);
          }}
        >
          {fields.map(([field, label]) => (
            <label
              key={field}
              className="block space-y-2 text-sm font-semibold"
            >
              <span>{label}</span>
              <textarea
                className={customerInputClass}
                name={field}
                defaultValue={customer.questionnaire?.[field] ?? ''}
                maxLength={4000}
                rows={3}
              />
            </label>
          ))}
        </CustomerActionForm>
        {saved && (
          <p
            role="status"
            className="rounded-xl border border-emerald-600/30 bg-emerald-600/5 p-3 text-sm text-emerald-700 dark:text-emerald-300"
          >
            Анкета сохранена
          </p>
        )}
      </div>
    </CrmPanel>
  );
}

function ReviewExpiry({ expiresOn }: { expiresOn: string | null }) {
  return (
    <p className="mt-1 text-sm text-muted-foreground">
      {expiresOn ? (
        <>
          Решение действует до{' '}
          <time dateTime={expiresOn}>{formatCalendarDate(expiresOn)}</time>
        </>
      ) : (
        'Срок действия решения не указан.'
      )}
    </p>
  );
}

export function CustomerReviews({
  customer,
  personId,
  afterSave,
  sourceCheckId,
  clearSource,
}: {
  customer: Customer;
  personId: number | undefined;
  afterSave: () => Promise<unknown>;
  sourceCheckId?: number;
  clearSource?: () => void;
}) {
  const [reviewKind, setKind] =
    useState<Customer['reviews'][number]['kind']>('kyc');
  const kind = sourceCheckId === undefined ? reviewKind : 'kyc';
  const person = customer.persons.find(
    (item) => item.customerPersonId === personId,
  );
  const document = customer.identityDocuments.find(
    (item) => item.customerPersonId === personId && item.isCurrent,
  );
  const latest = customer.reviews.find(
    (item) =>
      item.kind === 'kyc' &&
      item.customerPersonId ===
        (customer.customerType === 'company' ? null : personId),
  );
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const current =
    !!latest &&
    latest.customerVersion === customer.version &&
    (!latest.expiresOn || latest.expiresOn >= today) &&
    (customer.customerType === 'company' ||
      (latest.personVersion === person?.version &&
        latest.customerIdentityDocumentId ===
          (document?.customerIdentityDocumentId ?? null)));
  const finalState = current ? latest.state : 'not_started';
  return (
    <CrmPanel
      id="customer-checks"
      title="Итоговый KYC и ручные решения"
      description="Администратор принимает итоговое решение на основании доступных отчётов и других подтверждений."
    >
      <div className="space-y-5 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
          <div>
            <strong>
              Итоговый KYC{' '}
              {customer.customerType === 'company' ? 'организации' : 'клиента'}
            </strong>
            {latest && <ReviewExpiry expiresOn={latest.expiresOn} />}
            {latest && !current && (
              <p className="mt-1 text-sm text-muted-foreground">
                Предыдущее решение относится к старым данным или истекло.
              </p>
            )}
          </div>
          <Pill tone={finalState === 'passed' ? 'good' : 'warn'}>
            {reviewStateLabels[finalState]}
          </Pill>
        </div>
        <details className="rounded-xl border border-border">
          <summary className="cursor-pointer p-3 text-sm font-medium">
            История ручных решений ({customer.reviews.length})
          </summary>
          <ul className="max-h-72 space-y-3 overflow-auto p-3 pt-0">
            {customer.reviews.map((review) => (
              <li
                key={review.customerReviewId}
                className="rounded-xl border border-border p-4 text-sm"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>{reviewKindLabels[review.kind]}</strong>
                  <Pill tone={review.state === 'passed' ? 'good' : 'warn'}>
                    {reviewStateLabels[review.state]}
                  </Pill>
                </div>
                <ReviewExpiry expiresOn={review.expiresOn} />
                <p className="mt-2 whitespace-pre-wrap">{review.evidence}</p>
                {review.sourceCompanyCheckId != null && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Контур.Фокус · проверка №{review.sourceCompanyCheckId}
                  </p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  <Link
                    className="text-primary hover:underline"
                    to={'/users/' + review.createdBy}
                  >
                    Автор решения
                  </Link>{' '}
                  · {formatDateTime(review.createdAt)} МСК
                  {review.customerPersonId
                    ? ` · Представитель ID ${review.customerPersonId}`
                    : ''}
                </p>
              </li>
            ))}
          </ul>
        </details>
        <CustomerActionForm
          label={
            kind === 'kyc'
              ? 'Сохранить итоговый KYC'
              : 'Сохранить решение проверки'
          }
          afterSave={async () => {
            clearSource?.();
            await afterSave();
          }}
          onSave={(data) =>
            customersApi.review(customer.customerId, {
              kind: String(
                data.get('kind'),
              ) as Customer['reviews'][number]['kind'],
              state: String(
                data.get('state'),
              ) as Customer['reviews'][number]['state'],
              version: customer.version,
              ...(personId &&
              !(
                customer.customerType === 'company' &&
                data.get('kind') === 'kyc'
              )
                ? { personId }
                : {}),
              evidence: String(data.get('evidence')),
              ...(sourceCheckId === undefined || data.get('kind') !== 'kyc'
                ? {}
                : { sourceCompanyCheckId: sourceCheckId }),
              ...(data.get('expiresOn')
                ? { expiresOn: String(data.get('expiresOn')) }
                : {}),
              rightToStayRequired: data.get('rightToStayRequired') === 'on',
            })
          }
        >
          {sourceCheckId !== undefined && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
              <span>Основание · Контур.Фокус, проверка №{sourceCheckId}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearSource}
              >
                Убрать основание
              </Button>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <CustomerSelect
              label="Вид проверки"
              name="kind"
              value={kind}
              onValueChange={(value) => {
                if (value !== 'kyc') clearSource?.();
                setKind(value as Customer['reviews'][number]['kind']);
              }}
              items={Object.entries(reviewKindLabels)
                .filter(
                  ([kind]) =>
                    customer.customerType === 'company' ||
                    kind !== 'representative_authority',
                )
                .map(([value, label]) => ({ value, label }))}
            />
            <CustomerSelect
              label="Решение"
              name="state"
              items={Object.entries(reviewStateLabels).map(
                ([value, label]) => ({ value, label }),
              )}
            />
          </div>
          <CustomerTextInput
            name="evidence"
            label="Основание и подтверждение проверки"
            maxLength={2000}
          />
          <CustomerTextInput
            name="expiresOn"
            label="Решение действует до"
            required={false}
            type="date"
          />
          {kind === 'identity_document' && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="rightToStayRequired" />
              Для этого случая требуется действующее право пребывания
            </label>
          )}
        </CustomerActionForm>
      </div>
    </CrmPanel>
  );
}

export function CustomerNotes({
  id,
  afterSave,
}: {
  id: number;
  afterSave: () => Promise<unknown>;
}) {
  const notes = useInfiniteQuery({
    queryKey: ['customers', id, 'notes'],
    queryFn: ({ pageParam }) => customersApi.notes(id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return (
    <CrmPanel
      title="Комментарии сотрудников"
      description="Отдельные заметки с автором и временем. Не размещайте пароли, коды и ключи доступа."
    >
      <div className="space-y-5 p-5 sm:p-7">
        <CustomerActionForm
          label="Добавить комментарий"
          afterSave={afterSave}
          onSave={(data) => customersApi.note(id, String(data.get('text')))}
        >
          <CustomerTextInput
            name="text"
            label="Новый комментарий"
            maxLength={4000}
          />
        </CustomerActionForm>
        <CustomerError error={notes.error} />
        {notes.data?.pages
          .flatMap((page) => page.items)
          .map((note) => (
            <article
              key={note.customerNoteId}
              className="border-t border-border pt-4"
            >
              <p className="whitespace-pre-wrap break-words text-sm">
                {note.text}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {note.authorDisplayName ? (
                  <Link
                    to={`/users/${note.createdBy}`}
                    className="text-primary underline underline-offset-2"
                  >
                    {note.authorDisplayName}
                  </Link>
                ) : (
                  'Сотрудник удалён'
                )}{' '}
                · {formatDateTime(note.createdAt)} МСК
              </p>
            </article>
          ))}
        {notes.hasNextPage && (
          <Button
            variant="outline"
            disabled={notes.isFetchingNextPage}
            onClick={() => void notes.fetchNextPage()}
          >
            Ещё комментарии
          </Button>
        )}
      </div>
    </CrmPanel>
  );
}
