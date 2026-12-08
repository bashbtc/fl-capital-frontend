import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatCalendarDate, formatDateTime } from '@/shared/lib/date-time';
import { ApiError } from '@/shared/api/client';
import type {
  InvestorSummaryDto,
  InvestorTestDetailDto,
  InvestorAuthorDto,
  GenerateInvestorDocumentDto,
  AttachInvestorScanDto,
} from '@/shared/api/generated';
import { customersApi, type Customer } from './customer-api';
import {
  composeInvestorPrintPackage,
  investorPackageTitle,
} from './investor-print-package';
import {
  investorApi,
  investorSummaryOptions,
  investorFormLabels,
  investorRoleLabels,
} from './investor-api';
import {
  CrmPanel,
  CustomerActionForm,
  CustomerTextInput,
  CustomerSelect,
  CustomerError,
  DataField,
  Pill,
  customerInputClass,
} from './CustomerUi';

const printableForms = (
  Object.entries(investorFormLabels) as Array<
    [GenerateInvestorDocumentDto['kind'], string]
  >
).filter(([kind]) => kind !== 'annual_notice');

function Employee({ value }: { value: InvestorAuthorDto | null }) {
  return value ? (
    <Link
      className="text-primary underline-offset-4 hover:underline"
      to={`/users/${value.userId}`}
    >
      {value.fullName}
    </Link>
  ) : (
    <>—</>
  );
}
function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
function InvestorDecision({
  customerId,
  summary,
  attempt,
  onSave,
}: {
  customerId: number;
  summary: InvestorSummaryDto;
  attempt?: InvestorTestDetailDto;
  onSave: () => Promise<unknown>;
}) {
  const [qualified, setQualified] = useState(summary.isQualified === true),
    checkboxId = useId();
  const request = useRef<{ id: string; payload: string } | null>(null);
  return (
    <CustomerActionForm
      label={attempt ? 'Сохранить решение' : 'Сохранить статус'}
      reset={false}
      disabled={attempt !== undefined && attempt.attachments.length === 0}
      afterSave={onSave}
      onSave={async (data) => {
        const fields = {
          investorVersion: summary.investorVersion,
          isQualified: qualified,
          ...(qualified
            ? { qualifiedOn: String(data.get('qualifiedOn')) }
            : {}),
        };
        const payload = JSON.stringify(fields);
        if (request.current?.payload !== payload)
          request.current = { id: crypto.randomUUID(), payload };
        if (attempt)
          await investorApi.complete(customerId, attempt.attemptId, {
            ...fields,
            attemptVersion: attempt.version,
            requestId: request.current.id,
          });
        else
          await investorApi.change(customerId, {
            ...fields,
            sourceAttemptId: summary.sourceAttemptId!,
          });
      }}
    >
      {attempt && attempt.attachments.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Прикрепите подписанный скан, чтобы сохранить решение.
        </p>
      )}
      <label
        htmlFor={checkboxId}
        className="flex items-center gap-3 text-sm font-medium"
      >
        <input
          id={checkboxId}
          type="checkbox"
          className="size-4 accent-primary"
          checked={qualified}
          onChange={(event) => {
            setQualified(event.target.checked);
          }}
        />
        Квалифицированный инвестор
      </label>
      {!qualified && (
        <p className="text-sm text-muted-foreground">
          После сохранения: неквалифицированный инвестор.
        </p>
      )}
      {qualified && (
        <CustomerTextInput
          name="qualifiedOn"
          label="Дата присвоения статуса"
          type="date"
          defaultValue={summary.qualifiedOn ?? today()}
        />
      )}
    </CustomerActionForm>
  );
}

function InvestorAttempt({
  customer,
  attempt,
  summary,
  refresh,
  onDecision,
  canWrite,
}: {
  customer: Customer;
  attempt: InvestorTestDetailDto;
  summary: InvestorSummaryDto;
  refresh: () => Promise<unknown>;
  onDecision: () => Promise<unknown>;
  canWrite: boolean;
}) {
  const [preview, setPreview] = useState<{
      html: string;
      title: string;
      generation: number;
    } | null>(null),
    frame = useRef<HTMLIFrameElement>(null),
    epoch = useRef(0),
    autoPrint = useRef<number | null>(null);
  const personId = customer.persons.find(
    (p) => p.personRole === 'individual',
  )?.customerPersonId;
  const pendingFiles = customer.documents.filter(
    (file) =>
      file.kind === 'other' &&
      file.customerPersonId === personId &&
      !attempt.attachments.some((link) => link.fileId === file.documentFileId),
  );
  const close = () => {
    epoch.current++;
    setPreview(null);
  };
  useEffect(() => {
    const generation = epoch;
    const hide = () => {
      if (document.hidden) {
        generation.current++;
        setPreview(null);
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      generation.current++;
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => {
      epoch.current++;
      setPreview(null);
    }, 300000);
    return () => clearTimeout(timer);
  }, [preview]);
  const canGenerate = canWrite && attempt.state !== 'cancelled';
  const savedByKind = new Map(attempt.documents.map((doc) => [doc.kind, doc]));
  const loadForm = async (
    kind: GenerateInvestorDocumentDto['kind'],
    id?: string,
  ) => {
    const doc = id
      ? { documentId: id }
      : await investorApi.generate(customer.customerId, attempt.attemptId, {
          kind,
        });
    return investorApi.preview(customer.customerId, doc.documentId);
  };
  const action = useMutation({
    mutationFn: async (input: {
      type:
        | 'preview'
        | 'print_package'
        | 'unlink'
        | 'attach'
        | 'cancel'
        | 'download';
      kind?: GenerateInvestorDocumentDto['kind'];
      id?: string;
      name?: string;
    }) => {
      if (input.type === 'preview') {
        const generation = ++epoch.current;
        const result = await loadForm(input.kind!, input.id);
        if (generation === epoch.current && !document.hidden)
          setPreview({
            html: result.html,
            title: investorFormLabels[input.kind!],
            generation,
          });
      } else if (input.type === 'print_package') {
        const generation = ++epoch.current;
        setPreview(null);
        const forms: string[] = [];
        for (const [kind] of printableForms) {
          if (generation !== epoch.current || document.hidden) return;
          const result = await loadForm(
            kind,
            savedByKind.get(kind)?.documentId,
          );
          forms.push(result.html);
        }
        if (generation !== epoch.current || document.hidden) return;
        autoPrint.current = generation;
        setPreview({
          html: composeInvestorPrintPackage(forms),
          title: investorPackageTitle,
          generation,
        });
      } else if (input.type === 'unlink')
        await investorApi.unlink(
          customer.customerId,
          attempt.attemptId,
          input.id!,
          attempt.version,
        );
      else if (input.type === 'attach') {
        const original = customer.documents.find(
          (file) => file.documentFileId === input.id,
        )!;
        if (original.state === 'pending_storage')
          await customersApi.finalize(
            customer.customerId,
            original.documentFileId,
          );
        await investorApi.attach(customer.customerId, attempt.attemptId, {
          attemptVersion: attempt.version,
          fileId: original.documentFileId,
          role: 'package',
        });
      } else if (input.type === 'cancel')
        await investorApi.cancel(
          customer.customerId,
          attempt.attemptId,
          attempt.version,
        );
      else {
        const blob = await customersApi.download(
            customer.customerId,
            input.id!,
          ),
          url = URL.createObjectURL(blob),
          link = document.createElement('a');
        link.href = url;
        link.download = input.name ?? 'signed-investor-document';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    },
    onSuccess: async () => {
      await refresh();
    },
    onError: async () => {
      await refresh();
    },
  });
  return (
    <div
      className="space-y-6 rounded-2xl border border-border p-5"
      data-testid="investor-attempt"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Попытка № {attempt.attemptNumber}</h3>
        <Pill tone={attempt.state === 'completed' ? 'good' : 'warn'}>
          {attempt.state === 'draft'
            ? 'Черновик'
            : attempt.state === 'cancelled'
              ? 'Отменена'
              : 'Решение сохранено'}
        </Pill>
      </div>
      <p className="text-sm text-muted-foreground">
        Создана {formatDateTime(attempt.createdAt)} МСК ·{' '}
        <Employee value={attempt.createdBy} />
      </p>
      {attempt.customerDataChanged && (
        <p className="rounded-xl bg-muted p-3 text-sm">
          Карточка изменена после создания этой попытки. Печатные документы
          содержат сведения на момент её создания.
        </p>
      )}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="font-medium">Печатные документы</h4>
          <Button
            variant="outline"
            disabled={
              action.isPending ||
              (!canGenerate &&
                printableForms.some(([kind]) => !savedByKind.has(kind)))
            }
            onClick={() => action.mutate({ type: 'print_package' })}
          >
            {action.isPending && action.variables?.type === 'print_package'
              ? 'Готовим пакет…'
              : 'Печать всего пакета'}
          </Button>
        </div>
        <div className="divide-y divide-border rounded-xl border border-border">
          {printableForms.map(([kind, label]) => {
            const saved = savedByKind.get(kind);
            return (
              <div
                key={kind}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-medium break-words">{label}</p>
                  {saved && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Сформирован {formatDateTime(saved.createdAt)} МСК
                    </p>
                  )}
                </div>
                <Button
                  variant="outline"
                  disabled={action.isPending || (!saved && !canGenerate)}
                  onClick={() =>
                    action.mutate({
                      type: 'preview',
                      id: saved?.documentId,
                      kind,
                    })
                  }
                  aria-label={`${saved ? 'Открыть' : 'Сформировать'}: ${label}`}
                >
                  {saved ? 'Открыть' : 'Сформировать'}
                </Button>
              </div>
            );
          })}
        </div>
      </section>
      <CustomerError error={action.error} />
      {preview && (
        <section
          className="space-y-3 rounded-xl border border-border p-3"
          aria-label="Предпросмотр документа"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <strong>{preview.title}</strong>
            <div className="flex gap-2">
              <Button onClick={() => frame.current?.contentWindow?.print()}>
                {preview.title === investorPackageTitle
                  ? 'Печать пакета ещё раз'
                  : 'Печать документа'}
              </Button>
              <Button variant="outline" onClick={close}>
                Закрыть предпросмотр
              </Button>
            </div>
          </div>
          <iframe
            key={preview.generation}
            ref={frame}
            title={`Печатная форма: ${preview.title}`}
            srcDoc={preview.html}
            sandbox="allow-same-origin allow-modals"
            onLoad={(event) => {
              const target = event.currentTarget;
              if (
                autoPrint.current === preview.generation &&
                epoch.current === preview.generation &&
                !document.hidden &&
                target.contentDocument?.title === investorPackageTitle
              ) {
                autoPrint.current = null;
                target.contentWindow?.print();
              }
            }}
            className="h-[600px] w-full rounded-xl border border-border bg-white"
          />
        </section>
      )}
      <section className="space-y-3">
        <h4 className="font-medium">Подписанные сканы</h4>
        {attempt.attachments.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Прикрепите общий скан пакета или отдельные подписанные документы.
          </p>
        )}
        {attempt.attachments.map((link) => (
          <div
            key={link.attachmentId}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
          >
            <div>
              <p className="text-sm font-medium break-all">
                {link.fileName ?? 'Документ'}
              </p>
              <p className="text-xs text-muted-foreground">
                {investorRoleLabels[link.role]} ·{' '}
                {formatDateTime(link.createdAt)} МСК
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={action.isPending}
                onClick={() =>
                  action.mutate({
                    type: 'download',
                    id: link.fileId,
                    name: link.fileName ?? undefined,
                  })
                }
              >
                Скачать скан
              </Button>
              {canWrite && attempt.state === 'draft' && (
                <Button
                  variant="ghost"
                  disabled={action.isPending}
                  onClick={() =>
                    action.mutate({ type: 'unlink', id: link.attachmentId })
                  }
                >
                  Убрать связь
                </Button>
              )}
            </div>
          </div>
        ))}
        {canWrite && attempt.state === 'draft' && (
          <>
            <CustomerActionForm
              label="Загрузить скан"
              afterSave={refresh}
              onSave={async (data) => {
                const file = data.get('fileId');
                if (!(file instanceof File) || !file.size)
                  throw new Error('Выберите подписанный скан.');
                try {
                  const original = await customersApi.upload(
                    customer.customerId,
                    'other',
                    file,
                    personId,
                  );
                  if (original.state === 'pending_storage')
                    await customersApi.finalize(
                      customer.customerId,
                      original.documentFileId,
                    );
                  await investorApi.attach(
                    customer.customerId,
                    attempt.attemptId,
                    {
                      attemptVersion: attempt.version,
                      fileId: original.documentFileId,
                      role: String(
                        data.get('role'),
                      ) as AttachInvestorScanDto['role'],
                    },
                  );
                } finally {
                  await refresh();
                }
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <CustomerSelect
                  name="role"
                  label="Что загружаем"
                  items={Object.entries(investorRoleLabels).map(
                    ([value, label]) => ({ value, label }),
                  )}
                />
                <label className="space-y-2 text-sm font-medium">
                  Подписанный скан
                  <input
                    className={customerInputClass}
                    type="file"
                    name="fileId"
                    required
                    accept=".pdf,.jpg,.jpeg,.png"
                    data-field-label="Подписанный скан"
                  />
                </label>
              </div>
            </CustomerActionForm>
            {pendingFiles.length > 0 && (
              <details className="rounded-xl border border-border p-3">
                <summary className="cursor-pointer text-sm">
                  Ранее загруженные файлы
                </summary>
                <div className="mt-3 space-y-2">
                  {pendingFiles.map((file) => (
                    <div
                      key={file.documentFileId}
                      className="flex flex-wrap items-center justify-between gap-3 text-sm"
                    >
                      <span className="break-all">
                        {file.originalName} ·{' '}
                        {file.state === 'available'
                          ? 'Сохранён'
                          : file.state === 'pending_storage'
                            ? 'Ожидает сохранения'
                            : 'Недоступен'}
                      </span>
                      <Button
                        variant="outline"
                        disabled={action.isPending || file.state === 'rejected'}
                        onClick={() =>
                          action.mutate({
                            type: 'attach',
                            id: file.documentFileId,
                          })
                        }
                      >
                        {file.state === 'pending_storage'
                          ? 'Завершить сохранение и прикрепить'
                          : 'Прикрепить'}
                      </Button>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </section>
      {attempt.state === 'completed' && (
        <section className="rounded-xl bg-muted p-4 text-sm">
          <p className="mb-2 text-xs text-muted-foreground">
            Решение этой попытки
          </p>
          <strong>
            {attempt.decisionIsQualified
              ? 'Квалифицированный инвестор'
              : 'Неквалифицированный инвестор'}
          </strong>
          {attempt.qualifiedOn && (
            <p>Дата присвоения: {formatCalendarDate(attempt.qualifiedOn)}</p>
          )}
          <p className="mt-2">
            <Employee value={attempt.decidedBy} /> ·{' '}
            {attempt.decidedAt && formatDateTime(attempt.decidedAt)} МСК
          </p>
        </section>
      )}
      {canWrite && attempt.state === 'draft' && (
        <section className="space-y-4 border-t border-border pt-5">
          <h4 className="font-medium">Решение администратора</h4>
          <p className="text-sm text-muted-foreground">
            Проверьте подписанный скан и сохраните выбранный статус клиента.
          </p>
          <div>
            <InvestorDecision
              customerId={customer.customerId}
              summary={summary}
              attempt={attempt}
              onSave={onDecision}
            />
          </div>
          <Button
            variant="ghost"
            disabled={action.isPending}
            onClick={() => action.mutate({ type: 'cancel' })}
          >
            Отменить попытку
          </Button>
        </section>
      )}
    </div>
  );
}

export function CustomerInvestor({
  customer,
  afterSave,
}: {
  customer: Customer;
  afterSave: () => Promise<unknown>;
}) {
  const { state } = useAuth(),
    queries = useQueryClient();
  const [selection, setSelection] = useState<string | null>(null),
    [editing, setEditing] = useState(false),
    [notice, setNotice] = useState<string | null>(null);
  const canWrite =
    state.user?.capabilities?.includes('customer.review') === true &&
    state.user.capabilities.includes('customer.document.write');
  const summary = useQuery(investorSummaryOptions(customer.customerId));
  const tests = useInfiniteQuery({
    queryKey: ['customers', customer.customerId, 'investor-tests'],
    queryFn: ({ pageParam, signal }) =>
      investorApi.tests(customer.customerId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const rows = tests.data?.pages.flatMap((page) => page.items) ?? [],
    selected = selection ?? rows[0]?.attemptId;
  const details = useQuery({
    queryKey: ['customers', customer.customerId, 'investor-test', selected],
    queryFn: ({ signal }) =>
      investorApi.detail(customer.customerId, selected!, signal),
    enabled: !!selected,
  });
  const refresh = afterSave;
  const creationId = useRef(crypto.randomUUID());
  const create = useMutation({
    mutationFn: () =>
      investorApi.create(customer.customerId, creationId.current),
    onSuccess: async (row) => {
      setSelection(row.attemptId);
      setNotice(null);
      setEditing(false);
      creationId.current = crypto.randomUUID();
      queries.setQueryData(
        ['customers', customer.customerId, 'investor-test', row.attemptId],
        row,
      );
      await refresh();
    },
  });
  const decisionSaved = async () => {
    setNotice('Решение сохранено');
    setEditing(false);
    await refresh();
  };
  return (
    <CrmPanel
      id="customer-investor"
      title="Статус инвестора"
      description="Ручное решение администратора и история тестирований"
    >
      <div className="space-y-6 p-5 sm:p-7">
        <CustomerError error={summary.error} />
        {summary.data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <DataField
                label="Статус"
                value={
                  <Pill tone={summary.data.isQualified ? 'good' : 'warn'}>
                    {summary.data.isQualified
                      ? 'Квалифицированный инвестор'
                      : 'Неквалифицированный инвестор'}
                  </Pill>
                }
              />
              <DataField
                label="Дата присвоения"
                value={
                  summary.data.qualifiedOn
                    ? formatCalendarDate(summary.data.qualifiedOn)
                    : '—'
                }
              />
              <DataField
                label="Статус установил"
                value={<Employee value={summary.data.assignedBy} />}
              />
              <DataField
                label="Когда установлен"
                value={
                  summary.data.assignedAt
                    ? formatDateTime(summary.data.assignedAt) + ' МСК'
                    : '—'
                }
              />
              <DataField
                label={`Объём сделок за ${summary.data.turnover.year} год`}
                value={`${summary.data.turnover.amount} ₽`}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Расчёт объёма будет подключён после внедрения сделок.
            </p>
            {canWrite && summary.data.sourceAttemptId && (
              <Button
                variant="outline"
                onClick={() => {
                  setNotice(null);
                  setEditing(!editing);
                }}
              >
                Изменить статус
              </Button>
            )}
            {editing && (
              <InvestorDecision
                key={`correction:${summary.data.investorVersion}`}
                customerId={customer.customerId}
                summary={summary.data}
                onSave={decisionSaved}
              />
            )}
          </>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"
          >
            {notice}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <h3 className="font-semibold">Тестирование инвестора</h3>
          {canWrite && (
            <Button
              disabled={create.isPending}
              onClick={(event) => {
                if (event.detail < 2) create.mutate();
              }}
            >
              Новая попытка
            </Button>
          )}
        </div>
        <CustomerError error={create.error} />
        {create.error instanceof ApiError &&
          create.error.errorCode === 'investor_data_incomplete' && (
            <a
              href="#customer-identity"
              className="text-sm text-primary underline"
            >
              Перейти к реквизитам документа
            </a>
          )}
        <CustomerError error={tests.error} />
        {tests.isPending ? (
          <p className="text-sm text-muted-foreground">Загружаем историю…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Тестирование ещё не проводилось.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {rows.map((row) => (
              <Button
                key={row.attemptId}
                variant={selected === row.attemptId ? 'default' : 'outline'}
                onClick={() => setSelection(row.attemptId)}
              >
                Попытка № {row.attemptNumber} ·{' '}
                {row.state === 'draft'
                  ? 'Черновик'
                  : row.state === 'cancelled'
                    ? 'Отменена'
                    : row.decisionIsQualified
                      ? 'Квал'
                      : 'Не квал'}
              </Button>
            ))}
          </div>
        )}
        {tests.hasNextPage && (
          <Button
            variant="outline"
            disabled={tests.isFetchingNextPage}
            onClick={() => void tests.fetchNextPage()}
          >
            Предыдущие попытки
          </Button>
        )}
        <CustomerError error={details.error} />
        {details.data && summary.data && (
          <InvestorAttempt
            key={details.data.attemptId}
            customer={customer}
            attempt={details.data}
            summary={summary.data}
            refresh={refresh}
            onDecision={decisionSaved}
            canWrite={canWrite}
          />
        )}
      </div>
    </CrmPanel>
  );
}
