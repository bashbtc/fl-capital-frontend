import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { Plus, Search, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/shared/lib/date-time';
import {
  customersApi,
  customerTypeLabels,
  reviewStateLabels,
} from './customer-api';
import { CustomerSelect, CrmPanel, CustomerError, Pill } from './CustomerUi';

export function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const [draft, setDraft] = useState({ committed: search, value: search });
  if (draft.committed !== search)
    setDraft({ committed: search, value: search });
  const page = Math.max(1, Number(params.get('page')) || 1),
    type = params.get('type') ?? '',
    sort = params.get('sort') === 'name' ? 'name' : 'createdAt',
    direction = params.get('direction') === 'asc' ? 'asc' : 'desc';
  const query = new URLSearchParams({
    page: String(page),
    limit: '25',
    sort,
    direction,
  });
  if (search) query.set('search', search);
  if (type) query.set('type', type);
  const list = useQuery({
    queryKey: ['customers', 'list', query.toString()],
    queryFn: ({ signal }) => customersApi.list(query, signal),
  });
  useEffect(() => {
    if (draft.value === search) return;
    const timer = setTimeout(
      () =>
        setParams((current) => {
          if ((current.get('search') ?? '') !== search) return current;
          const next = new URLSearchParams(current);
          if (draft.value.trim()) next.set('search', draft.value.trim());
          else next.delete('search');
          next.set('page', '1');
          return next;
        }),
      300,
    );
    return () => clearTimeout(timer);
  }, [draft.value, search, setParams]);
  const change = (key: string, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== 'page') next.set('page', '1');
      return next;
    });
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold tracking-[0.16em] text-primary uppercase">
            Клиентская база
          </p>
          <h1 className="mt-3 text-3xl font-medium sm:text-4xl">Клиенты</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Контакты, проверки и документы в одной карточке.
          </p>
        </div>
        <Button asChild>
          <Link to="/clients/new">
            <Plus className="size-4" />
            Создать клиента
          </Link>
        </Button>
      </div>
      <CrmPanel title="Список клиентов">
        <div className="grid gap-3 border-b border-border p-5 sm:grid-cols-4">
          <label className="relative sm:col-span-2">
            <span className="sr-only">Поиск клиентов</span>
            <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />
            <Input
              className="pl-10"
              aria-label="Поиск клиентов"
              placeholder="ФИО, организация, ИНН или контакт"
              value={draft.value}
              maxLength={200}
              onChange={(event) =>
                setDraft({ committed: search, value: event.target.value })
              }
            />
          </label>
          <CustomerSelect
            label="Тип клиента"
            hideLabel
            value={type || 'all'}
            onValueChange={(value) =>
              change('type', value === 'all' ? '' : value)
            }
            items={[
              { value: 'all', label: 'Все типы' },
              ...Object.entries(customerTypeLabels).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
          <CustomerSelect
            label="Сортировка клиентов"
            hideLabel
            value={`${sort}:${direction}`}
            onValueChange={(value) => {
              const [field, order] = value.split(':');
              setParams((current) => {
                const next = new URLSearchParams(current);
                next.set('sort', field);
                next.set('direction', order);
                next.set('page', '1');
                return next;
              });
            }}
            items={[
              { value: 'createdAt:desc', label: 'Сначала новые' },
              { value: 'createdAt:asc', label: 'Сначала ранние' },
              { value: 'name:asc', label: 'По имени А–Я' },
              { value: 'name:desc', label: 'По имени Я–А' },
            ]}
          />
        </div>
        <div className="p-5">
          <CustomerError error={list.error} />
          {list.isPending ? (
            <p role="status">Загружаем клиентов…</p>
          ) : list.data?.items.length === 0 ? (
            <p>Клиенты не найдены.</p>
          ) : (
            <div className="divide-y divide-border">
              {list.data?.items.map((customer) => (
                <article
                  key={customer.customerId}
                  className="grid gap-3 py-5 sm:grid-cols-[2fr_1.5fr_1.5fr_auto]"
                >
                  <div>
                    <Link
                      className="font-semibold hover:text-primary hover:underline"
                      to={`/clients/${customer.customerId}`}
                    >
                      {customer.displayName}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      ID: {customer.customerId} ·{' '}
                      {customerTypeLabels[customer.customerType]}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      ИНН {customer.inn}
                    </p>
                  </div>
                  <div className="break-all text-sm">
                    <p>{customer.phone}</p>
                    <p>{customer.email}</p>
                    <p>{customer.telegram}</p>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <p>Создан {formatDateTime(customer.createdAt)} МСК</p>
                    <p className="mt-2">
                      KYC: {reviewStateLabels[customer.kycState]}
                    </p>
                    <p>
                      {customer.hasSignedConsent
                        ? 'Подписанное согласие загружено'
                        : 'Подписанное согласие отсутствует'}
                    </p>
                    <Pill tone={customer.ready ? 'good' : 'warn'}>
                      {customer.ready ? 'Готов' : 'Нужны проверки'}
                    </Pill>
                    <p className="mt-2">Оборот и операции пока недоступны</p>
                  </div>
                  <Link
                    to={`/clients/${customer.customerId}`}
                    aria-label={`Открыть ${customer.displayName}`}
                    className="self-center text-primary"
                  >
                    <ArrowRight className="size-5" />
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
        {list.data && (
          <div className="flex items-center justify-between gap-3 border-t border-border p-5 text-sm">
            <span>
              Всего: {list.data.total} · Страница {page}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={page <= 1 || list.isFetching}
                onClick={() => change('page', String(page - 1))}
              >
                Назад
              </Button>
              <Button
                variant="outline"
                disabled={page * 25 >= list.data.total || list.isFetching}
                onClick={() => change('page', String(page + 1))}
              >
                Далее
              </Button>
            </div>
          </div>
        )}
      </CrmPanel>
    </div>
  );
}
