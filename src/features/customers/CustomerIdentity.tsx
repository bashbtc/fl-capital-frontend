import { CustomerCountryInput } from './CustomerContactFields';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { formatCalendarDate } from '@/shared/lib/date-time';
import { Button } from '@/components/ui/button';
import { customersApi, type Customer, type Identity } from './customer-api';
import {
  CustomerSelect,
  CrmPanel,
  CustomerActionForm,
  CustomerError,
  CustomerTextInput,
} from './CustomerUi';

const fields = [
  ['birthDate', 'Дата рождения', 'date', true],
  ['citizenship', 'Гражданство', 'text', true],
  ['address', 'Адрес', 'text', true],
  ['series', 'Серия', 'text', false],
  ['number', 'Номер документа', 'text', true],
  ['issuedAt', 'Дата выдачи', 'date', true],
  ['issuedBy', 'Кем выдан', 'text', true],
  ['issuingCountry', 'Страна выдачи', 'text', true],
  ['departmentCode', 'Код подразделения', 'text', false],
  ['expiresAt', 'Срок действия до', 'date', false],
  ['rightToStayDocument', 'Документ о праве пребывания', 'text', false],
  ['rightToStayExpiresAt', 'Право пребывания до', 'date', false],
] as const;

export function CustomerIdentity({
  customer,
  person,
  afterSave,
}: {
  customer: Customer;
  person: Customer['persons'][number];
  afterSave: () => Promise<unknown>;
}) {
  const current = customer.identityDocuments.find(
    (row) => row.customerPersonId === person.customerPersonId,
  );
  const config = useQuery({
    queryKey: ['customers', 'configuration'],
    queryFn: customersApi.configuration,
  });
  const disclosureEpoch = useRef(0);
  const [formatCode, setFormatCode] = useState('');
  const [documentTypeId, setDocumentTypeId] = useState(current?.documentTypeId);
  const [issuingCountry, setIssuingCountry] = useState('');
  const formats = (config.data?.documentFormats ?? []).filter(
    (format) =>
      format.documentTypeCode ===
        config.data?.identityDocumentTypes.find(
          (type) =>
            type.identityDocumentTypeId ===
            (documentTypeId ??
              config.data?.identityDocumentTypes[0]?.identityDocumentTypeId),
        )?.code &&
      config.data?.countries.some(
        (country) =>
          country.code === format.countryCode &&
          (country.name === issuingCountry || country.code === issuingCountry),
      ),
  );
  const format = formats.find((row) => row.code === formatCode);
  const [privateData, setPrivateData] = useState<Identity | null>(null),
    [editing, setEditing] = useState(false);
  const reveal = useMutation({
    mutationFn: async (edit: boolean) => {
      const epoch = ++disclosureEpoch.current;
      const data = await customersApi.reveal(
        customer.customerId,
        person.customerPersonId,
      );
      if (epoch !== disclosureEpoch.current || document.hidden) return;
      setPrivateData(data);
      setFormatCode(data.formatCode ?? '');
      setDocumentTypeId(data.documentTypeId);
      setIssuingCountry(data.issuingCountry);
      setEditing(edit);
      // Only local component state owns plaintext; mutation cache gets no payload.
    },
  });
  useEffect(() => {
    const lifetime = disclosureEpoch;
    const visibility = () => {
      if (document.hidden) {
        lifetime.current++;
        setPrivateData(null);
        setEditing(false);
      }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      lifetime.current++;
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useEffect(() => {
    if (!privateData) return;
    const timer = setTimeout(() => {
      disclosureEpoch.current++;
      setPrivateData(null);
      setEditing(false);
    }, 60000);
    return () => clearTimeout(timer);
  }, [privateData]);
  const open = async (edit: boolean) => {
    if (!current) {
      setEditing(true);
      return;
    }
    try {
      await reveal.mutateAsync(edit);
    } catch {
      /* The mutation renders a sanitized error. */
    }
  };
  return (
    <CrmPanel
      id="customer-identity"
      title="Удостоверяющий документ"
      description={`Сведения: ${person.lastName} ${person.firstName} ${person.middleName}`}
    >
      <div className="space-y-5 p-5 sm:p-7">
        <p className="text-sm">
          {current
            ? `Номер: ${current.numberMask} · Ревизия ${current.revision}`
            : 'Данные документа не внесены.'}
        </p>
        <CustomerError error={reveal.error} />
        <div className="flex flex-wrap gap-2">
          {current && !privateData && (
            <Button
              variant="outline"
              disabled={reveal.isPending}
              onClick={() => void open(false)}
            >
              Показать реквизиты
            </Button>
          )}
          <Button
            variant="outline"
            disabled={reveal.isPending}
            onClick={() => void open(true)}
          >
            {current ? 'Изменить документ' : 'Внести документ'}
          </Button>
          {(privateData || editing) && (
            <Button
              variant="ghost"
              onClick={() => {
                disclosureEpoch.current++;
                setPrivateData(null);
                setEditing(false);
              }}
            >
              Скрыть реквизиты
            </Button>
          )}
        </div>
        {privateData && !editing && (
          <dl className="grid gap-3 rounded-xl bg-muted/50 p-4 sm:grid-cols-2">
            {fields.map(([field, label]) => (
              <div key={field}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="break-words text-sm font-semibold">
                  {privateData[field]
                    ? [
                        'birthDate',
                        'issuedAt',
                        'expiresAt',
                        'rightToStayExpiresAt',
                      ].includes(field)
                      ? formatCalendarDate(String(privateData[field]))
                      : privateData[field]
                    : '—'}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {editing && (
          <CustomerActionForm
            label="Сохранить документ"
            afterSave={async () => {
              setPrivateData(null);
              setEditing(false);
              await afterSave();
            }}
            onSave={(data) => {
              const details = Object.fromEntries(
                fields
                  .filter(([field]) => data.get(field))
                  .map(([field]) => [field, String(data.get(field))]),
              );
              return customersApi.identity(
                customer.customerId,
                person.customerPersonId,
                {
                  ...details,
                  ...(formatCode ? { formatCode } : {}),
                  documentTypeId: Number(data.get('documentTypeId')),
                  version: person.version,
                } as Identity & { version: number },
              );
            }}
          >
            <CustomerSelect
              label="Тип документа"
              name="documentTypeId"
              onValueChange={(value) => {
                setDocumentTypeId(Number(value));
                setFormatCode('');
              }}
              required
              defaultValue={
                privateData?.documentTypeId || current?.documentTypeId
                  ? String(
                      privateData?.documentTypeId ?? current?.documentTypeId,
                    )
                  : undefined
              }
              items={(config.data?.identityDocumentTypes ?? []).map((row) => ({
                value: String(row.identityDocumentTypeId),
                label: row.name,
              }))}
            />
            <CustomerSelect
              label="Образец документа"
              value={formatCode || 'manual'}
              onValueChange={(value) =>
                setFormatCode(value === 'manual' ? '' : value)
              }
              items={[
                { value: 'manual', label: 'Другой / ранее выданный образец' },
                ...formats.map((row) => ({ value: row.code, label: row.name })),
                ...(formatCode && !format
                  ? [
                      {
                        value: formatCode,
                        label:
                          'Ранее сохранённый образец — проверьте страну и тип',
                      },
                    ]
                  : []),
              ]}
            />
            <p className="text-xs text-muted-foreground">
              Выберите страну выдачи, тип и образец документа. Для другого или
              ранее выданного образца внесите реквизиты как в документе.
              Проверка подлинности выполняется отдельно.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(([field, label, type, required]) =>
                field === 'citizenship' || field === 'issuingCountry' ? (
                  <CustomerCountryInput
                    key={field}
                    name={field}
                    label={label}
                    required={required}
                    defaultValue={String(privateData?.[field] ?? '')}
                    countries={config.data?.countries ?? []}
                    onValueChange={
                      field === 'issuingCountry'
                        ? (value) => {
                            setIssuingCountry(value);
                            setFormatCode('');
                          }
                        : undefined
                    }
                  />
                ) : (
                  <CustomerTextInput
                    key={field}
                    name={field}
                    label={label}
                    type={type}
                    required={
                      required ||
                      (field === 'series' && !!format?.seriesPattern) ||
                      (field === 'departmentCode' &&
                        !!format?.departmentCodeRequired) ||
                      (field === 'expiresAt' && !!format?.expiresAtRequired)
                    }
                    pattern={
                      field === 'series' && format
                        ? format.seriesPattern || '(?:)'
                        : field === 'number'
                          ? format?.numberPattern
                          : field === 'departmentCode' &&
                              format?.departmentCodeRequired
                            ? '[0-9]{3}-[0-9]{3}'
                            : undefined
                    }
                    hint={
                      field === 'series'
                        ? format?.seriesHint
                        : field === 'number'
                          ? format?.numberHint
                          : field === 'departmentCode' &&
                              format?.departmentCodeRequired
                            ? 'Код подразделения: 3 цифры, дефис и 3 цифры.'
                            : undefined
                    }
                    defaultValue={String(privateData?.[field] ?? '')}
                    maxLength={
                      ['address', 'rightToStayDocument'].includes(field)
                        ? 1000
                        : field === 'issuedBy'
                          ? 500
                          : 100
                    }
                  />
                ),
              )}
            </div>
          </CustomerActionForm>
        )}
      </div>
    </CrmPanel>
  );
}
