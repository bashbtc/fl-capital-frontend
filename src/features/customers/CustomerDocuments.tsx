import {
  filesForCustomerPerson,
  hasCurrentSignedConsent,
} from './customer-completion';
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/shared/lib/date-time';
import { customersApi, type Customer } from './customer-api';
import {
  CustomerSelect,
  CrmPanel,
  CustomerActionForm,
  CustomerError,
  Pill,
  customerInputClass,
} from './CustomerUi';

type FileRecord = Customer['documents'][number];
type FileAction = {
  type: 'download' | 'finalize' | 'generate' | 'preview';
  id?: string;
};

function DocumentFileRows({
  files,
  pending,
  onAction,
}: {
  files: FileRecord[];
  pending: boolean;
  onAction: (action: FileAction) => void;
}) {
  return (
    <ul className="space-y-2">
      {files.map((file) => (
        <li
          key={file.documentFileId}
          className="space-y-2 rounded-xl border border-border p-3 text-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <strong className="min-w-0 break-all">{file.originalName}</strong>
            <Pill tone={file.state === 'available' ? 'good' : 'warn'}>
              {file.state === 'available'
                ? 'Доступен'
                : file.state === 'pending_storage'
                  ? 'Сохранение не завершено'
                  : 'Недоступен'}
            </Pill>
          </div>
          <p className="text-xs text-muted-foreground">
            {formatDateTime(file.createdAt)} МСК ·{' '}
            {Math.ceil(file.sizeBytes / 1024)} КиБ
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={pending || file.state !== 'available'}
              onClick={() =>
                onAction({ type: 'download', id: file.documentFileId })
              }
            >
              Скачать оригинал
            </Button>
            {file.state === 'pending_storage' && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() =>
                  onAction({ type: 'finalize', id: file.documentFileId })
                }
              >
                Повторить сохранение файла
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function DocumentUploadSlot({
  customerId,
  personId,
  kind,
  title,
  label,
  files,
  afterSave,
  pending,
  onAction,
}: {
  customerId: number;
  personId: number | undefined;
  kind: FileRecord['kind'];
  title: string;
  label: string;
  files: FileRecord[];
  afterSave: () => Promise<unknown>;
  pending: boolean;
  onAction: (action: FileAction) => void;
}) {
  const personal = ['identity', 'consent', 'authority'].includes(kind);
  const available = files.some((file) => file.state === 'available');
  return (
    <article
      aria-label={title}
      className="space-y-3 rounded-2xl border border-border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        <Pill tone={available ? 'good' : 'warn'}>
          {available ? 'Файл загружен' : 'Нет файла'}
        </Pill>
      </div>
      <DocumentFileRows files={files} pending={pending} onAction={onAction} />
      {personal && !personId && (
        <p className="text-sm text-muted-foreground">
          Выберите представителя для загрузки его документа.
        </p>
      )}
      <CustomerActionForm
        label={label}
        afterSave={afterSave}
        disabled={personal && !personId}
        onSave={async (data) => {
          const file = data.get('file');
          if (!(file instanceof File) || !file.size)
            throw new Error('File is required');
          await customersApi.upload(
            customerId,
            kind,
            file,
            kind === 'charter' ? undefined : personId,
          );
        }}
      >
        <label className="block space-y-2 text-sm font-semibold">
          <span>Файл: {title} *</span>
          <input
            name="file"
            type="file"
            data-field-label={`Файл: ${title}`}
            className={customerInputClass}
            required
            accept={
              ['charter', 'authority', 'other'].includes(kind)
                ? '.pdf,.jpg,.jpeg,.png,.zip'
                : '.pdf,.jpg,.jpeg,.png'
            }
          />
        </label>
      </CustomerActionForm>
    </article>
  );
}

export function CustomerDocuments({
  customer,
  personId,
  afterSave,
}: {
  customer: Customer;
  personId: number | undefined;
  afterSave: () => Promise<unknown>;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null),
    epoch = useRef(0);
  const action = useMutation({
    mutationFn: async (input: FileAction) => {
      if (input.type === 'download') {
        const blob = await customersApi.download(
          customer.customerId,
          input.id!,
        );
        const file = customer.documents.find(
          (row) => row.documentFileId === input.id,
        )!;
        const url = URL.createObjectURL(blob),
          link = document.createElement('a');
        link.href = url;
        link.download = file.originalName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else if (input.type === 'finalize')
        await customersApi.finalize(customer.customerId, input.id!);
      else if (input.type === 'generate')
        await customersApi.consent(customer.customerId, personId);
      else {
        const request = ++epoch.current;
        const html = await customersApi.preview(customer.customerId, input.id!);
        if (request === epoch.current && !document.hidden) setPreview(html);
      }
    },
    onSuccess: afterSave,
  });
  useEffect(() => {
    const lifetime = epoch;
    const hide = () => {
      if (document.hidden) {
        lifetime.current++;
        setPreview(null);
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      lifetime.current++;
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
  const consents = customer.consents.filter(
    (row) => row.customerPersonId === personId,
  );
  const filesFor = (kind: FileRecord['kind']) =>
    filesForCustomerPerson(customer, personId, kind);
  const consentComplete = hasCurrentSignedConsent(customer, personId);
  const signedFiles = filesFor('consent').filter(
    (row) => row.state === 'available',
  );
  const identity = customer.identityDocuments.find(
    (row) => row.customerPersonId === personId,
  );
  const invoke = (input: FileAction) => action.mutate(input);
  const slot = (kind: FileRecord['kind'], title: string, label: string) => (
    <DocumentUploadSlot
      key={kind}
      customerId={customer.customerId}
      personId={personId}
      kind={kind}
      title={title}
      label={label}
      files={filesFor(kind)}
      afterSave={afterSave}
      pending={action.isPending}
      onAction={invoke}
    />
  );
  return (
    <>
      <CrmPanel
        id="customer-consent"
        title="Согласие на обработку данных"
        action={
          <Pill tone={consentComplete ? 'good' : 'warn'}>
            {consentComplete
              ? 'Подписанный файл прикреплён'
              : 'Требует заполнения'}
          </Pill>
        }
      >
        <div className="space-y-4 p-4 sm:p-5">
          <CustomerError error={action.error} />
          <Button
            disabled={!personId || !identity || action.isPending}
            onClick={() => invoke({ type: 'generate' })}
          >
            Сформировать согласие
          </Button>
          {!personId ? (
            <p className="text-sm text-muted-foreground">
              Сначала выберите представителя.
            </p>
          ) : (
            !identity && (
              <p className="text-sm text-muted-foreground">
                <a className="text-primary underline" href="#customer-identity">
                  Внесите реквизиты документа
                </a>{' '}
                для формирования согласия.
              </p>
            )
          )}
          {consents.map((consent) => (
            <article
              key={consent.customerConsentId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm"
            >
              <div>
                <strong>
                  {consent.state === 'signed_uploaded'
                    ? 'Подписанный файл прикреплён'
                    : 'Согласие сформировано'}
                </strong>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(consent.createdAt)} МСК ·{' '}
                  {consent.templateVersion}
                </p>
                {consent.placeholder && (
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    Временная форма; не подтверждает готовность к сделке.
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                disabled={action.isPending}
                onClick={() =>
                  invoke({ type: 'preview', id: consent.customerConsentId })
                }
              >
                Предпросмотр согласия
              </Button>
            </article>
          ))}
          {slot(
            'consent',
            'Подписанное согласие',
            'Загрузить подписанное согласие',
          )}
          {consents.some((row) => row.state === 'generated') &&
            signedFiles.length > 0 && (
              <CustomerActionForm
                label="Прикрепить подписанный экземпляр"
                afterSave={afterSave}
                onSave={(data) =>
                  customersApi.attach(
                    customer.customerId,
                    String(data.get('consentId')),
                    String(data.get('fileId')),
                  )
                }
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <CustomerSelect
                    label="Согласие"
                    name="consentId"
                    items={consents
                      .filter((row) => row.state === 'generated')
                      .map((row) => ({
                        value: row.customerConsentId,
                        label: `${formatDateTime(row.createdAt)} · ${row.templateVersion}`,
                      }))}
                  />
                  <CustomerSelect
                    label="Подписанный файл"
                    name="fileId"
                    items={signedFiles.map((row) => ({
                      value: row.documentFileId,
                      label: row.originalName,
                    }))}
                  />
                </div>
              </CustomerActionForm>
            )}
          {preview && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => frame.current?.contentWindow?.print()}
                >
                  Печать
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    epoch.current++;
                    setPreview(null);
                  }}
                >
                  Закрыть предпросмотр
                </Button>
              </div>
              <iframe
                ref={frame}
                title="Печатная форма согласия"
                className="h-[600px] w-full rounded-xl border border-border bg-white"
                srcDoc={preview}
                sandbox="allow-same-origin allow-modals"
              />
            </div>
          )}
        </div>
      </CrmPanel>
      <CrmPanel
        id="customer-files"
        title="Документы клиента"
        description="Реквизиты и скан документа учитываются отдельно. PDF, JPG, PNG; корпоративные оригиналы также ZIP. До 15 МиБ."
      >
        <div className="space-y-4 p-4 sm:p-5">
          <div className="grid items-start gap-4 xl:grid-cols-2">
            {slot(
              'identity',
              'Скан удостоверяющего документа',
              'Загрузить удостоверяющий документ',
            )}
            {customer.customerType === 'company' && (
              <>
                {slot(
                  'authority',
                  'Полномочия представителя',
                  'Загрузить полномочия представителя',
                )}
                {slot(
                  'charter',
                  'Документы организации',
                  'Загрузить документы организации',
                )}
              </>
            )}
            {slot(
              'other',
              'Дополнительные документы',
              'Загрузить дополнительный документ',
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Сохранение файла не подтверждает электронную подпись. Исходные
            корпоративные архивы сохраняются без преобразования.
          </p>
          <CustomerError error={action.error} />
        </div>
      </CrmPanel>
    </>
  );
}
