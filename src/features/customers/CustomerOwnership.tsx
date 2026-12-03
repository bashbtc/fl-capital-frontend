import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/shared/api/client';
import { fieldIssueMessage } from '@/shared/api/error-messages';
import type {
  OwnershipFileDto,
  OwnershipRevisionDto,
  OwnershipSnapshotDto,
  OwnershipSummaryDto,
} from '@/shared/api/generated';
import { formatDateTime } from '@/shared/lib/date-time';
import { CrmPanel, CustomerError } from './CustomerUi';
import { ownershipApi } from './ownership-api';
import { emptyOwnership } from './ownership-model';
import { OwnershipEditor } from './OwnershipEditor';
import { OwnershipEvidence } from './OwnershipEvidence';
import { OwnershipStructure } from './OwnershipStructure';

type OpenOwnership = {
  revision: number | null;
  editing: boolean;
  snapshot: OwnershipSnapshotDto;
  files: OwnershipFileDto[];
  nextBefore?: string | null;
};

function versionText(version: OwnershipRevisionDto) {
  return [
    'Версия ' + version.revision,
    formatDateTime(version.savedAt) + ' МСК',
    version.savedBy ?? 'Сотрудник недоступен',
  ].join(' · ');
}

function fieldLabel(field: string) {
  const segments = field.split('.');
  const labels: Record<string, string> = {
    parties: 'участники',
    relationships: 'связи',
    beneficiaries: 'бенефициары',
    evidence: 'документы',
    name: 'имя или наименование',
    registrationCountry: 'страна регистрации',
    share: 'доля',
    basis: 'основание',
    ownerId: 'участник',
    companyId: 'компания',
    relationshipIds: 'связи',
    notes: 'примечание',
  };
  return (
    segments
      .map((part) =>
        /^\d+$/u.test(part) ? '№' + (Number(part) + 1) : labels[part],
      )
      .filter(Boolean)
      .join(' · ') || 'структура владения'
  );
}

export function CustomerOwnership({
  id,
  companyName,
  canReveal,
  canWrite,
}: {
  id: number;
  companyName: string;
  canReveal: boolean;
  canWrite: boolean;
}) {
  const queries = useQueryClient();
  const [showHistory, setShowHistory] = useState(false);
  const [opened, setOpened] = useState<OpenOwnership>();
  const [busy, setBusy] = useState(false);
  const [pendingForm, setPendingForm] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState('');
  const operation = useRef<AbortController | null>(null);
  const summaryKey = ['customers', 'ownership-summary', id] as const;
  const historyKey = ['customers', 'ownership-history', id] as const;
  const summary = useQuery({
    queryKey: summaryKey,
    queryFn: ({ signal }) => ownershipApi.summary(id, signal),
  });
  const history = useInfiniteQuery({
    queryKey: historyKey,
    initialPageParam: undefined as number | undefined,
    enabled: showHistory,
    queryFn: ({ pageParam, signal }) =>
      ownershipApi.history(id, pageParam, signal),
    getNextPageParam: (page) => page.nextBefore ?? undefined,
  });

  const hide = useCallback(() => {
    operation.current?.abort();
    operation.current = null;
    setOpened(undefined);
    setBusy(false);
    setPendingForm(false);
    setError(null);
  }, []);

  useEffect(() => {
    const conceal = () => {
      if (document.hidden) hide();
    };
    document.addEventListener('visibilitychange', conceal);
    window.addEventListener('pagehide', hide);
    return () => {
      operation.current?.abort();
      document.removeEventListener('visibilitychange', conceal);
      window.removeEventListener('pagehide', hide);
    };
  }, [hide]);

  const showing = !!opened;
  useEffect(() => {
    if (!showing) return;
    const timer = window.setTimeout(hide, 5 * 60_000);
    return () => window.clearTimeout(timer);
  }, [showing, hide]);

  async function run<T>(
    call: (signal: AbortSignal) => Promise<T>,
    apply: (value: T) => void,
  ) {
    operation.current?.abort();
    const current = new AbortController();
    operation.current = current;
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      const data = await call(current.signal);
      if (!current.signal.aborted) apply(data);
    } catch (failure) {
      if (!current.signal.aborted) setError(failure);
    } finally {
      if (operation.current === current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  function open(revision: number | null, editing = false) {
    setPendingForm(false);
    if (revision === null) {
      setError(null);
      setNotice('');
      setOpened({ revision, editing, snapshot: emptyOwnership(), files: [] });
      return;
    }
    void run(
      (signal) => ownershipApi.reveal(id, revision, signal),
      (version) => {
        setOpened({
          revision: version.revision,
          editing,
          snapshot: version.snapshot,
          files: version.files,
        });
      },
    );
  }

  function change(snapshot: OwnershipSnapshotDto) {
    setOpened((previous) => previous && { ...previous, snapshot });
  }

  function updateFiles(files: OwnershipFileDto[], nextBefore?: string | null) {
    setOpened(
      (previous) =>
        previous && {
          ...previous,
          nextBefore:
            nextBefore === undefined ? previous.nextBefore : nextBefore,
          files: [
            ...new Map(
              [...previous.files, ...files].map((file) => [file.fileId, file]),
            ).values(),
          ],
        },
    );
  }

  function save() {
    if (!opened?.editing || !canWrite) return;
    const { notes, ...values } = opened.snapshot;
    const snapshot = {
      ...values,
      ...(notes?.trim() ? { notes: notes.trim() } : {}),
    };
    void run(
      (signal) =>
        ownershipApi.save(
          id,
          { expectedRevision: opened.revision, snapshot },
          signal,
        ),
      (current) => {
        queries.setQueryData<OwnershipSummaryDto>(summaryKey, {
          applicable: true,
          current,
        });
        void queries.invalidateQueries({ queryKey: historyKey });
        void queries.invalidateQueries({
          queryKey: ['customers', id, 'activity'],
        });
        setOpened({
          ...opened,
          revision: current.revision,
          editing: false,
          snapshot,
        });
        setNotice(
          opened.revision === current.revision
            ? 'Изменений нет.'
            : 'Структура владения сохранена.',
        );
      },
    );
  }

  function download(file: OwnershipFileDto) {
    void run(
      (signal) => ownershipApi.download(id, file.fileId, signal),
      (blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = file.name;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    );
  }

  const current = summary.data?.current;
  const historical =
    opened && opened.revision !== current?.revision && !opened.editing;
  const issues = error instanceof ApiError ? error.issues : [];
  const stale =
    error instanceof ApiError &&
    error.errorCode === 'ownership_version_conflict';

  return (
    <CrmPanel id="customer-ownership" title="Структура владения">
      <div className="space-y-4 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {summary.isPending
              ? 'Загружаем сведения…'
              : current
                ? versionText(current)
                : 'Не заполнено'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              aria-expanded={showHistory}
              onClick={() => setShowHistory((visible) => !visible)}
            >
              История версий
            </Button>
            {opened || busy ? (
              <Button type="button" variant="ghost" onClick={hide}>
                Скрыть сведения
              </Button>
            ) : current && canReveal ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => open(current.revision)}
              >
                Открыть защищённые сведения
              </Button>
            ) : !current && canWrite && summary.data?.applicable ? (
              <Button type="button" onClick={() => open(null, true)}>
                Заполнить структуру
              </Button>
            ) : null}
          </div>
        </div>
        <CustomerError error={summary.error} />
        <CustomerError error={error} />
        {busy && (
          <p role="status" className="text-sm text-muted-foreground">
            Выполняем запрос…
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
        {issues.length > 0 && (
          <ul className="space-y-1 text-sm text-destructive">
            {issues.map((issue) => (
              <li key={issue.field + '/' + issue.code}>
                {fieldIssueMessage(issue, fieldLabel(issue.field))}
              </li>
            ))}
          </ul>
        )}
        {stale && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void run(
                async () => (await summary.refetch()).data,
                (result) => {
                  if (result?.current) open(result.current.revision, true);
                },
              );
            }}
          >
            Отменить мои изменения и загрузить актуальную версию
          </Button>
        )}
        {showHistory && (
          <section
            className="space-y-2 rounded-xl border border-border p-4"
            aria-label="История структуры владения"
          >
            <h3 className="font-semibold">История структуры владения</h3>
            <CustomerError error={history.error} />
            {history.isPending && (
              <p className="text-sm text-muted-foreground">
                Загружаем историю…
              </p>
            )}
            {history.data?.pages[0]?.items.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Нет сохранённых версий.
              </p>
            )}
            <ul className="space-y-2">
              {history.data?.pages
                .flatMap((page) => page.items)
                .map((version) => (
                  <li
                    key={version.revision}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 text-sm"
                  >
                    <span>
                      {versionText(version)}
                      {current?.revision === version.revision && ' · Текущая'}
                    </span>
                    {canReveal && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy || !!opened?.editing}
                        onClick={() => open(version.revision)}
                      >
                        Открыть версию {version.revision}
                      </Button>
                    )}
                  </li>
                ))}
            </ul>
            {history.hasNextPage && (
              <Button
                type="button"
                variant="outline"
                disabled={history.isFetchingNextPage}
                onClick={() => void history.fetchNextPage()}
              >
                Показать ещё версии
              </Button>
            )}
          </section>
        )}
        {opened && (
          <div className="space-y-4">
            {historical && (
              <p className="text-sm text-muted-foreground">
                Архивная версия {opened.revision} · только чтение
              </p>
            )}
            {opened.editing && canWrite ? (
              <OwnershipEditor
                key={'editor/' + String(opened.revision)}
                snapshot={opened.snapshot}
                companyName={companyName}
                onChange={change}
                disabled={busy}
                onEditorOpen={setPendingForm}
              />
            ) : (
              <OwnershipStructure
                key={'structure/' + String(opened.revision)}
                snapshot={opened.snapshot}
                companyName={companyName}
              />
            )}
            {!opened.editing && opened.snapshot.notes && (
              <div className="space-y-1 text-sm">
                <h3 className="font-semibold">Примечание</h3>
                <p className="whitespace-pre-wrap break-words">
                  {opened.snapshot.notes}
                </p>
              </div>
            )}
            <OwnershipEvidence
              key={'evidence/' + String(opened.revision)}
              companyName={companyName}
              snapshot={opened.snapshot}
              files={opened.files}
              editing={opened.editing && canWrite}
              busy={busy}
              nextBefore={opened.nextBefore}
              onChange={(evidence) => change({ ...opened.snapshot, evidence })}
              onBrowse={(before) =>
                void run(
                  (signal) => ownershipApi.evidence(id, signal, before),
                  (page) => updateFiles(page.items, page.nextBefore),
                )
              }
              onUpload={(file) =>
                void run(
                  (signal) => ownershipApi.upload(id, file, signal),
                  (row) =>
                    updateFiles([
                      {
                        fileId: row.documentFileId,
                        name: row.originalName,
                        state: row.state,
                      },
                    ]),
                )
              }
              onFinalize={(file) =>
                void run(
                  (signal) => ownershipApi.finalize(id, file.fileId, signal),
                  (row) =>
                    updateFiles([
                      {
                        fileId: row.documentFileId,
                        name: row.originalName,
                        state: row.state,
                      },
                    ]),
                )
              }
              onDownload={download}
            />
            {canWrite &&
              !historical &&
              (opened.editing ? (
                <Button
                  type="button"
                  disabled={busy || pendingForm}
                  onClick={save}
                >
                  Сохранить структуру
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setOpened({ ...opened, editing: true })}
                >
                  Изменить структуру
                </Button>
              ))}
          </div>
        )}
      </div>
    </CrmPanel>
  );
}
