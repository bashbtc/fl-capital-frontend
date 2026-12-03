import { CustomerPhoneInput } from './CustomerContactFields';
import {
  apiErrorMessage,
  fieldIssueMessage,
} from '@/shared/api/error-messages';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useBeforeUnload, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  CustomerField,
  CustomerError,
  CustomerSelect,
  CrmPanel,
} from './CustomerUi';
import {
  customersApi,
  customerKeys,
  customerTypeLabels,
  type Customer,
  type CustomerType,
  type CreateCustomerDto,
} from './customer-api';

import { ApiError } from '@/shared/api/client';
import {
  parseCustomerPhone,
  customerFormFields,
  visibleCustomerFields,
  validateCustomerForm,
  type CustomerFormField,
  type CustomerFormValues,
  type CustomerFormErrors,
} from './customer-form';

function CustomerForm({ customer }: { customer?: Customer }) {
  const config = useQuery({
    queryKey: ['customers', 'configuration'],
    queryFn: customersApi.configuration,
  });
  const navigate = useNavigate(),
    queries = useQueryClient();
  const person = customer?.persons.find(
    (row) => row.personRole === 'individual',
  );
  const initial = Object.fromEntries(
    (Object.keys(customerFormFields) as CustomerFormField[]).map((field) => [
      field,
      field === 'firstName' || field === 'middleName' || field === 'lastName'
        ? (person?.[field] ?? '')
        : (customer?.[field] ?? ''),
    ]),
  ) as CustomerFormValues;
  const initialPhoneCountry =
    parseCustomerPhone(initial.phone)?.country ??
    (!initial.phone ? 'RU' : undefined);
  const [phoneCountry, setPhoneCountry] = useState<string | undefined>(
    initialPhoneCountry,
  );
  const [values, setValues] = useState(initial),
    [type, setType] = useState<CustomerType>(
      customer?.customerType ?? 'individual',
    ),
    [npd, setNpd] = useState(customer?.usesNpd ?? false);
  const form = useRef<HTMLFormElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<
    Partial<Record<CustomerFormField, boolean>>
  >({});
  const [serverErrors, setServerErrors] = useState<CustomerFormErrors>({});
  const visible = visibleCustomerFields(type);
  const phoneUnchanged =
    !!customer &&
    values.phone === initial.phone &&
    phoneCountry === initialPhoneCountry;
  const validation = validateCustomerForm(values, type, {
    country: phoneCountry,
    unchangedValue: phoneUnchanged ? initial.phone : undefined,
  });
  const errors = Object.fromEntries(
    visible.flatMap((field) => {
      const message =
        serverErrors[field] ??
        (submitted || touched[field] ? validation[field] : undefined);
      return message ? [[field, message]] : [];
    }),
  ) as CustomerFormErrors;
  const focusField = (field: CustomerFormField | undefined) => {
    if (field)
      form.current
        ?.querySelector<HTMLInputElement>(`#customer-${field}`)
        ?.focus();
  };
  const dirty =
    JSON.stringify(values) !== JSON.stringify(initial) ||
    type !== (customer?.customerType ?? 'individual') ||
    npd !== (customer?.usesNpd ?? false) ||
    phoneCountry !== initialPhoneCountry;
  useBeforeUnload((event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  useEffect(() => {
    if (!dirty) return;
    const confirm = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('a[href]') &&
        !window.confirm('Изменения не сохранены. Покинуть страницу?')
      )
        event.preventDefault();
    };
    document.addEventListener('click', confirm, true);
    return () => document.removeEventListener('click', confirm, true);
  }, [dirty]);
  const save = useMutation({
    mutationFn: (body: CreateCustomerDto) =>
      customer
        ? customersApi.update(customer.customerId, {
            ...body,
            version: customer.version,
          })
        : customersApi.create(body),
    onError: (cause) => {
      const issues = cause instanceof ApiError ? cause.issues : [];
      const next = Object.fromEntries(
        visible.flatMap((field) => {
          const issue = issues.find((item) => item.field === field);
          if (!issue) return [];
          return [
            [
              field,
              validation[field] ??
                fieldIssueMessage(issue, customerFormFields[field].label),
            ],
          ];
        }),
      ) as CustomerFormErrors;
      setServerErrors(next);
    },
    onSuccess: async (record) => {
      await queries.invalidateQueries({ queryKey: customerKeys.all });
      navigate(`/clients/${record.customerId}`, { replace: true });
    },
  });
  const firstServerError = visible.find((field) => serverErrors[field]);
  useEffect(() => {
    if (!save.isPending && firstServerError)
      form.current
        ?.querySelector<HTMLInputElement>(`#customer-${firstServerError}`)
        ?.focus();
  }, [save.isPending, firstServerError]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    setSubmitted(true);
    setServerErrors({});
    save.reset();
    const firstInvalid = visible.find((field) => validation[field]);
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }
    const body = Object.fromEntries(
      visible
        .filter(
          (field) =>
            (values[field] || field !== 'shortName') &&
            (field !== 'phone' || !phoneUnchanged),
        )
        .map((field) => [field, values[field].trim()]),
    );
    save.mutate({
      ...body,
      customerType: type,
      ...(!phoneUnchanged && phoneCountry ? { phoneCountry } : {}),
      ...(type === 'entrepreneur' ? { usesNpd: npd } : {}),
    } as CreateCustomerDto);
  };
  return (
    <CrmPanel
      title={customer ? 'Основные данные' : 'Новый клиент'}
      description="Телефон, почта, Telegram и отчество обязательны. Удостоверяющий документ заполняется следующим шагом."
    >
      <form
        ref={form}
        noValidate
        onSubmit={submit}
        className="space-y-5 p-5 sm:p-7"
      >
        <fieldset
          disabled={save.isPending}
          className="space-y-5 disabled:opacity-60"
        >
          <CustomerSelect
            label="Тип клиента"
            value={type}
            onValueChange={(value) => {
              setType(value as CustomerType);
              setServerErrors({});
              save.reset();
            }}
            items={Object.entries(customerTypeLabels)
              .filter(
                ([key]) =>
                  !customer ||
                  (customer.customerType === 'company'
                    ? key === 'company'
                    : key !== 'company'),
              )
              .map(([value, label]) => ({ value, label }))}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            {visible.map((field) =>
              field === 'phone' && config.data?.countries?.length ? (
                <CustomerPhoneInput
                  key={field}
                  name={`customer-${field}`}
                  label={customerFormFields[field].label}
                  value={values[field]}
                  country={phoneCountry}
                  onCountryChange={(country) => {
                    setPhoneCountry(country);
                    setTouched((current) => ({ ...current, phone: true }));
                    setServerErrors((current) => ({
                      ...current,
                      phone: undefined,
                    }));
                    save.reset();
                  }}
                  countries={config.data.countries}
                  error={errors[field]}
                  onBlur={() =>
                    setTouched((current) => ({ ...current, [field]: true }))
                  }
                  onChange={(value) => {
                    setValues((current) => ({ ...current, [field]: value }));
                    setServerErrors((current) => ({
                      ...current,
                      [field]: undefined,
                    }));
                    save.reset();
                  }}
                />
              ) : (
                <CustomerField
                  key={field}
                  name={`customer-${field}`}
                  label={customerFormFields[field].label}
                  value={values[field]}
                  onChange={(value) => {
                    if (field === 'phone')
                      setPhoneCountry(parseCustomerPhone(value)?.country);
                    setValues((current) => ({ ...current, [field]: value }));
                    setServerErrors((current) => ({
                      ...current,
                      [field]: undefined,
                    }));
                    save.reset();
                  }}
                  onBlur={() =>
                    setTouched((current) => ({ ...current, [field]: true }))
                  }
                  error={errors[field]}
                  inputMode={
                    ['inn', 'kpp', 'ogrn', 'ogrnip'].includes(field)
                      ? 'numeric'
                      : undefined
                  }
                  required={field !== 'shortName'}
                  type={
                    field === 'email'
                      ? 'email'
                      : field === 'phone'
                        ? 'tel'
                        : 'text'
                  }
                  maxLength={customerFormFields[field].maxLength}
                />
              ),
            )}
          </div>
          {type === 'entrepreneur' && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={npd}
                onChange={(event) => setNpd(event.target.checked)}
              />
              Применяет НПД
            </label>
          )}
          {Object.keys(errors).length > 0 ? (
            <p role="alert" className="text-sm text-destructive">
              Проверьте выделенные поля.
            </p>
          ) : save.error ? (
            <p role="alert" className="text-sm text-destructive">
              {apiErrorMessage(
                save.error,
                'Не удалось сохранить клиента. Проверьте данные и попробуйте ещё раз.',
              )}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Сохраняем…' : 'Сохранить клиента'}
            </Button>
            <Button asChild variant="outline">
              <Link
                to={customer ? `/clients/${customer.customerId}` : '/clients'}
              >
                Отмена
              </Link>
            </Button>
            {dirty && (
              <span className="text-xs text-muted-foreground">
                Есть несохранённые изменения
              </span>
            )}
          </div>
        </fieldset>
      </form>
    </CrmPanel>
  );
}

export function CustomerFormPage() {
  const { customerId } = useParams(),
    id = Number(customerId);
  const query = useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: ({ signal }) => customersApi.get(id, signal),
    enabled: !!customerId,
  });
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-medium">
        {customerId ? 'Изменить клиента' : 'Создать клиента'}
      </h1>
      <CustomerError error={query.error} />
      {customerId && !query.data ? (
        <p role="status">Загружаем карточку…</p>
      ) : (
        <CustomerForm
          key={`${id}:${query.data?.version ?? 0}`}
          customer={query.data}
        />
      )}
    </div>
  );
}
