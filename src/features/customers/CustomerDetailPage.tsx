import { CustomerInvestor } from './CustomerInvestor';
import { investorSummaryOptions } from './investor-api';
import { useAuth } from '@/features/auth/AuthProvider';
import { customerCompletion } from './customer-completion';
import { CustomerOwnership } from './CustomerOwnership';
import { CustomerActivity } from './CustomerActivity';
import { CustomerBeorg } from './CustomerBeorg';
import { CustomerFocus } from './CustomerFocus';
import type { CompanyCheckDto } from '@/shared/api/generated';
import { useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/shared/lib/date-time';
import {
  customersApi,
  customerKeys,
  customerTypeLabels,
  type Customer,
} from './customer-api';
import {
  CustomerSelect,
  CrmPanel,
  CustomerActionForm,
  CustomerError,
  CustomerTextInput,
  DataField,
  Pill,
} from './CustomerUi';
import { CustomerIdentity } from './CustomerIdentity';
import { CustomerDocuments } from './CustomerDocuments';
import {
  CustomerRepresentatives,
  CustomerBankAccounts,
  CustomerQuestionnaire,
  CustomerReviews,
  CustomerNotes,
} from './CustomerBusinessPanels';

function CustomerWallets({
  customer,
  afterSave,
}: {
  customer: Customer;
  afterSave: () => Promise<unknown>;
}) {
  const remove = useMutation({
    mutationFn: (wallet: Customer['wallets'][number]) =>
      customersApi.deleteWallet(
        customer.customerId,
        wallet.customerWalletId,
        wallet.version,
      ),
    onSuccess: afterSave,
  });
  return (
    <CrmPanel id="customer-wallets" title="Кошельки клиента">
      <div className="space-y-5 p-5 sm:p-7">
        {customer.wallets.map((wallet) => (
          <article
            key={wallet.customerWalletId}
            className="space-y-2 rounded-xl border border-border p-4 text-sm"
          >
            <div className="flex flex-wrap justify-between gap-2">
              <strong>
                {wallet.label} · {wallet.network}
              </strong>
            </div>
            <p className="break-all font-mono text-xs">{wallet.address}</p>
            <Button
              variant="outline"
              disabled={remove.isPending}
              onClick={() => remove.mutate(wallet)}
            >
              Удалить кошелёк
            </Button>
          </article>
        ))}
        <CustomerError error={remove.error} />
        <CustomerActionForm
          label="Добавить кошелёк"
          afterSave={afterSave}
          onSave={(data) =>
            customersApi.wallet(customer.customerId, {
              network: String(data.get('network')) as 'TRC20' | 'ERC20',
              address: String(data.get('address')),
              label: String(data.get('label')),
            })
          }
        >
          <CustomerSelect
            label="Сеть кошелька"
            name="network"
            items={['TRC20', 'ERC20'].map((value) => ({ value, label: value }))}
          />
          <CustomerTextInput
            name="address"
            label="Адрес кошелька"
            maxLength={100}
          />
          <CustomerTextInput
            name="label"
            label="Название кошелька"
            maxLength={200}
          />
        </CustomerActionForm>
      </div>
    </CrmPanel>
  );
}

function CustomerCard({ customer }: { customer: Customer }) {
  const queries = useQueryClient();
  const { state } = useAuth();
  const [showHistory, setShowHistory] = useState(false);
  const [focusSource, setFocusSource] = useState<CompanyCheckDto | null>(null);
  const canReadHistory =
    state.user?.capabilities?.includes('customer.history.read') === true;
  const ownershipCapabilities = state.user?.capabilities ?? [];
  const showOwnership =
    customer.customerType === 'company' &&
    !state.user?.impersonation &&
    ownershipCapabilities.includes('customer.ownership.read');
  const canRevealOwnership = ownershipCapabilities.includes(
    'customer.ownership.reveal',
  );
  const canWriteOwnership =
    canRevealOwnership &&
    ownershipCapabilities.includes('customer.ownership.write');
  const [selection, setSelection] = useState<number | undefined>(undefined);
  const person =
    customer.persons.find((row) => row.customerPersonId === selection) ??
    customer.persons[0];
  const afterSave = () =>
    queries.invalidateQueries({ queryKey: customerKeys.all });
  const investor = useQuery({
    ...investorSummaryOptions(customer.customerId),
    enabled: customer.customerType !== 'company',
  });
  const readiness = useQuery({
    queryKey: [
      'customers',
      customer.customerId,
      'readiness',
      person?.customerPersonId,
      customer.version,
    ],
    queryFn: () =>
      customersApi.readiness(customer.customerId, person?.customerPersonId),
    enabled: !!person,
  });
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link className="text-sm text-primary hover:underline" to="/clients">
            ← Клиенты
          </Link>
          <h1 className="mt-3 text-3xl font-medium break-words">
            {customer.displayName}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            ID: {customer.customerId} ·{' '}
            {customerTypeLabels[customer.customerType]} · Создан{' '}
            {formatDateTime(customer.createdAt)} МСК
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to={`/clients/${customer.customerId}/edit`}>
            Изменить клиента
          </Link>
        </Button>
      </div>
      <nav
        aria-label="Разделы карточки"
        className={`grid gap-2 sm:grid-cols-2 ${customer.customerType === 'company' ? 'xl:grid-cols-4' : 'xl:grid-cols-5'}`}
      >
        {customerCompletion(customer, person?.customerPersonId).map((step) => (
          <a
            key={step.id}
            href={`#${step.id}`}
            className={`min-w-0 rounded-xl border p-3 text-sm focus-visible:outline-2 focus-visible:outline-primary ${step.complete ? 'border-emerald-600/20 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'}`}
            onClick={() =>
              document.getElementById(step.id)?.focus({ preventScroll: true })
            }
          >
            <span className="block font-semibold">
              {step.complete ? '✓' : '○'} {step.label}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {step.text}
            </span>
          </a>
        ))}
        {customer.customerType !== 'company' && (
          <a
            href="#customer-investor"
            className={`min-w-0 rounded-xl border p-3 text-sm focus-visible:outline-2 focus-visible:outline-primary ${investor.data?.isQualified === true ? 'border-emerald-600/20 bg-emerald-500/5' : investor.data?.isQualified === false ? 'border-amber-500/30 bg-amber-500/5' : 'border-border bg-card'}`}
            onClick={() =>
              document
                .getElementById('customer-investor')
                ?.focus({ preventScroll: true })
            }
          >
            <span className="block font-semibold">Статус инвестора</span>
            <span
              aria-live="polite"
              className="mt-1 block text-xs text-muted-foreground"
            >
              {investor.data?.isQualified === true
                ? 'Квал'
                : investor.data?.isQualified === false
                  ? 'Не квал'
                  : investor.isError
                    ? 'Не удалось загрузить статус'
                    : 'Загрузка…'}
            </span>
          </a>
        )}
      </nav>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <CrmPanel
          id="customer-readiness"
          className="xl:order-2"
          title="Готовность к сделке"
        >
          <div className="space-y-3 p-5 sm:p-7">
            <CustomerError error={readiness.error} />
            {!person ? (
              <p className="text-sm">
                Добавьте представителя, чтобы проверить готовность.
              </p>
            ) : (
              <>
                <Pill tone={readiness.data?.ready ? 'good' : 'warn'}>
                  {readiness.data?.ready
                    ? 'Клиент готов'
                    : 'Не все условия выполнены'}
                </Pill>
                <ul className="space-y-2 text-sm">
                  {readiness.data?.checks.map((check) => (
                    <li key={check.code}>
                      <a
                        className={
                          check.passed
                            ? ''
                            : 'text-primary underline underline-offset-2'
                        }
                        href={`#${check.code === 'consent' ? 'customer-consent' : check.code === 'wallet' ? 'customer-wallets' : check.code === 'identity_document' ? 'customer-identity' : 'customer-checks'}`}
                      >
                        {check.passed ? '✓' : '○'} {check.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="text-xs text-muted-foreground">
              Создание сделок пока недоступно.
            </p>
          </div>
        </CrmPanel>
        <CrmPanel
          id="customer-contacts"
          className="xl:order-1"
          title="Контакты и реквизиты"
        >
          <dl className="grid gap-x-6 p-4 sm:grid-cols-2 sm:p-5">
            <DataField label="Телефон" value={customer.phone} />
            <DataField label="Электронная почта" value={customer.email} />
            <DataField
              label="Telegram"
              value={
                <>
                  {customer.telegram}
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    История сообщений пока недоступна
                  </span>
                </>
              }
            />
            <DataField label="ИНН" value={customer.inn} />
            {customer.customerType === 'company' && (
              <>
                <DataField label="КПП" value={customer.kpp} />
                <DataField label="ОГРН" value={customer.ogrn} />
                <DataField
                  label="Юридический адрес"
                  value={customer.legalAddress}
                />
                <DataField
                  label="Место регистрации"
                  value={customer.registrationPlace}
                />
              </>
            )}
            {customer.customerType === 'entrepreneur' && (
              <>
                <DataField label="ОГРНИП" value={customer.ogrnip} />
                <DataField
                  label="Адрес регистрации физического лица"
                  value={customer.registeredAddress}
                />
                <DataField
                  label="НПД"
                  value={customer.usesNpd ? 'Применяет' : 'Не указан'}
                />
              </>
            )}
          </dl>
        </CrmPanel>
      </div>
      {customer.customerType === 'company' && (
        <CustomerRepresentatives
          customer={customer}
          selected={person?.customerPersonId}
          onSelect={setSelection}
          afterSave={afterSave}
        />
      )}
      {showOwnership && (
        <CustomerOwnership
          key={
            String(state.user?.userId) +
            '/' +
            String(canRevealOwnership) +
            '/' +
            String(canWriteOwnership)
          }
          id={customer.customerId}
          companyName={customer.displayName}
          canReveal={canRevealOwnership}
          canWrite={canWriteOwnership}
        />
      )}
      {person && (
        <CustomerIdentity
          key={`${person.customerPersonId}:${person.version}`}
          customer={customer}
          person={person}
          afterSave={afterSave}
        />
      )}
      <CustomerDocuments
        key={person?.customerPersonId ?? 'none'}
        customer={customer}
        personId={person?.customerPersonId}
        afterSave={afterSave}
      />
      <CustomerBeorg
        key={
          'beorg:' +
          (person?.customerPersonId ?? 'no-person') +
          ':' +
          (person?.version ?? 0)
        }
        customer={customer}
        personId={person?.customerPersonId}
      />
      {customer.customerType === 'company' &&
        !state.user?.impersonation &&
        ownershipCapabilities.includes('customer.review') && (
          <CustomerFocus
            key={'focus:' + customer.customerId}
            customer={customer}
            canReveal={ownershipCapabilities.includes('customer.pii.read')}
            onUse={(item) => {
              setFocusSource(item);
              document
                .getElementById('customer-checks')
                ?.scrollIntoView({ block: 'start' });
            }}
          />
        )}
      <CustomerReviews
        sourceCheckId={
          focusSource?.customerVersion === customer.version
            ? focusSource.checkId
            : undefined
        }
        clearSource={() => setFocusSource(null)}
        customer={customer}
        personId={person?.customerPersonId}
        afterSave={afterSave}
      />
      {customer.customerType !== 'company' && (
        <CustomerInvestor
          key={`investor:${customer.customerId}`}
          customer={customer}
          afterSave={afterSave}
        />
      )}
      <CustomerWallets customer={customer} afterSave={afterSave} />
      {customer.customerType === 'company' && (
        <CustomerBankAccounts customer={customer} afterSave={afterSave} />
      )}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <CustomerQuestionnaire customer={customer} afterSave={afterSave} />
        <CustomerNotes id={customer.customerId} afterSave={afterSave} />
      </div>
      {canReadHistory && (
        <details
          open={showHistory}
          className="rounded-2xl border border-border bg-card"
          onToggle={(event) => setShowHistory(event.currentTarget.open)}
        >
          <summary className="cursor-pointer px-5 py-4 font-semibold">
            История изменений
          </summary>
          {showHistory && <CustomerActivity id={customer.customerId} />}
        </details>
      )}
    </div>
  );
}

export function CustomerDetailPage() {
  const { customerId } = useParams(),
    id = Number(customerId);
  const query = useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: ({ signal }) => customersApi.get(id, signal),
  });
  if (query.error) return <CustomerError error={query.error} />;
  if (!query.data) return <p role="status">Загружаем карточку…</p>;
  return <CustomerCard key={id} customer={query.data} />;
}

export function CustomerWorkingGuide() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-medium">Инструкции</h1>
      <CrmPanel title="Работа с клиентом">
        <ol className="list-decimal space-y-4 p-7 pl-12 text-sm">
          <li>
            Найдите клиента по имени, названию, ИНН или контакту. Перед
            созданием новой карточки проверьте результат поиска.
          </li>
          <li>
            Сверьте основные сведения. Для организации выберите представителя;
            его документы и полномочия проверяются отдельно.
          </li>
          <li>
            Внесите документ, проверьте оригинал и сроки. Результат ручной
            проверки сохраните с основанием.
          </li>
          <li>
            Проверьте данные в форме согласия перед печатью. Загрузите
            подписанный экземпляр и прикрепите его к сформированному согласию.
          </li>
          <li>
            Добавьте адрес кошелька и выберите сеть. Для готовности клиента
            достаточно наличия активного кошелька.
          </li>
          <li>
            Проверьте готовность и устраните каждый недостающий шаг. При
            расхождении документов, неопределённых полномочиях, ошибке проверки
            или оплаты остановите исполнение и обратитесь к ответственному
            администратору.
          </li>
          <li>
            Условия сделки и факт оплаты требуют отдельного согласования и
            проверки. Подтверждение оплаты само по себе не означает исполнение
            криптовалютной части; неподключённые действия не выполняйте через
            CRM.
          </li>
        </ol>
      </CrmPanel>
    </div>
  );
}
