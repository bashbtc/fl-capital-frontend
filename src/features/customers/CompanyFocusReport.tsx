import type { CompanyCheckRevealDto } from '@/shared/api/generated';
import { formatDateTime } from '@/shared/lib/date-time';
import { methodLabel } from './company-focus-api';

const labels: Record<string, string> = {
  inn: 'ИНН',
  ogrn: 'ОГРН',
  kpp: 'КПП',
  companyName: 'Полное название',
  shortName: 'Краткое название',
  legalAddress: 'Юридический адрес',
  administrativeAddress: 'Адрес (административный)',
  municipalAddress: 'Адрес (муниципальный)',
  addressDate: 'Дата адреса из источника',
  registrationDate: 'Дата регистрации',
  registryStatusCode: 'Код статуса',
  registryStatus: 'Статус в реестре',
  registryStatusDate: 'Дата статуса',
  registryDirector: 'Руководитель из реестра',
  registryManagementCompany: 'Управляющая организация',
  egrDate: 'Дата записи ОГРН',
  registrationAuthority: 'Орган регистрации',
  registrationAuthorityCode: 'Код регистрирующего органа',
  principalActivity: 'Основной ОКВЭД',
  additionalActivity: 'Дополнительный ОКВЭД',
  registryFounder: 'Учредитель из реестра',
  reorganizing: 'Реорганизация',
  bankrupting: 'Банкротство',
  dissolving: 'Ликвидация',
  dissolved: 'Прекращение деятельности',
  redStatements: 'Красные признаки',
  yellowStatements: 'Жёлтые признаки',
  greenStatements: 'Зелёные признаки',
  additionalCheckNeeded: 'Нужна дополнительная проверка',
  unreliableAddress: 'Недостоверность адреса',
  unreliableManager: 'Недостоверность сведений о руководителе',
  unreliableFounder: 'Недостоверность сведений об учредителе',
  unreliableGroup: 'Недостоверность сведений о группе',
  fnsDisqualified: 'Дисквалификация по данным ФНС',
  bankAccountFnsBlock: 'Блокировка счёта по данным ФНС',
  lastBankAccountFnsBlockDate: 'Дата последней блокировки',
  highRiskOfBlockingOperations: 'Высокий риск блокировки операций',
  documentsForLiquidation: 'Документы на ликвидацию',
  documentsForStop: 'Документы на прекращение деятельности',
  arbitrationCase3Month: 'Дело о банкротстве за 3 месяца',
  message12Month: 'Сообщение о банкротстве за 12 месяцев',
  intentionMonth: 'Намерение подать заявление за месяц',
  signEnd: 'Признак завершения процедуры',
  currentStage: 'Стадия банкротства',
  currentStageDate: 'Дата стадии банкротства',
};
const compare = {
  matches: 'Совпадает',
  differs: 'Отличается',
  unavailable: 'Недостаточно данных',
} as const;

export function CompanyFocusReport({ data }: { data: CompanyCheckRevealDto }) {
  return (
    <div className="space-y-4 rounded-xl border border-border p-4">
      <p className="text-sm text-muted-foreground">
        Сравнение со снимком карточки от {formatDateTime(data.check.createdAt)}{' '}
        МСК. Отчёт не меняет реквизиты и не заменяет итоговый КУС.
      </p>
      {data.sections.map((section) => (
        <section
          key={section.method}
          className="space-y-2"
          aria-label={methodLabel[section.method]}
        >
          <h4 className="font-semibold">{methodLabel[section.method]}</h4>
          {section.comparisons.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-130 text-left text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="p-2">Поле</th>
                    <th className="p-2">В карточке</th>
                    <th className="p-2">В Фокусе</th>
                    <th className="p-2">Сравнение</th>
                  </tr>
                </thead>
                <tbody>
                  {section.comparisons.map((entry) => (
                    <tr key={entry.field} className="border-t border-border">
                      <th scope="row" className="p-2 font-medium">
                        {labels[entry.field]}
                      </th>
                      <td className="p-2 break-words">
                        {data.snapshot[entry.field] || '—'}
                      </td>
                      <td className="p-2 break-words">
                        {entry.registryValue ?? '—'}
                      </td>
                      <td className="p-2">{compare[entry.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {section.facts.length > 0 && (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {section.facts.map((entry, index) => (
                <div
                  className="min-w-0 rounded-lg bg-muted/30 p-2"
                  key={entry.name + '/' + index}
                >
                  <dt className="text-muted-foreground">
                    {labels[entry.name] ?? entry.name}
                  </dt>
                  <dd className="break-words">{entry.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {section.markers.length > 0 && (
            <ul className="divide-y divide-border text-sm">
              {section.markers.map((entry) => (
                <li
                  key={entry.name}
                  className="flex flex-wrap justify-between gap-2 py-2"
                >
                  <span>{labels[entry.name] ?? entry.name}</span>
                  <span
                    className={
                      entry.value === true && entry.name !== 'greenStatements'
                        ? 'font-medium text-amber-800 dark:text-amber-200'
                        : 'text-muted-foreground'
                    }
                  >
                    {entry.isActual === false
                      ? 'Неактуально'
                      : entry.value === null
                        ? 'Нет данных'
                        : typeof entry.value === 'boolean'
                          ? entry.value
                            ? 'Обнаружено'
                            : 'Не обнаружено'
                          : entry.value}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p className="text-xs text-muted-foreground">
        Учредители из реестра не считаются подтверждёнными бенефициарами.
        Недоступность данных не означает отсутствие рисков.
      </p>
    </div>
  );
}
