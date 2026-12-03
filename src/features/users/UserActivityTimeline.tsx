import { Link } from 'react-router';
import { formatDateTime } from '@/shared/lib/date-time';
import type { UserActivity } from './user-model';

interface ActivityGroup {
  key: string;
  impersonation: boolean;
  items: UserActivity[];
}

function groups(items: UserActivity[]): ActivityGroup[] {
  const result: ActivityGroup[] = [];
  const sessions = new Map<string, ActivityGroup>();
  for (const item of items) {
    const key = item.impersonationSessionUuid;
    if (!key) {
      result.push({ key: item.id, impersonation: false, items: [item] });
      continue;
    }
    let group = sessions.get(key);
    if (!group) {
      group = { key, impersonation: true, items: [] };
      sessions.set(key, group);
      result.push(group);
    }
    group.items.push(item);
  }
  return result;
}

function Identity({
  id,
  name,
}: {
  id: number | null | undefined;
  name?: string | null;
}) {
  const label =
    name || (id ? `Пользователь #${id}` : 'Неизвестный пользователь');
  return id ? (
    <Link
      to={`/users/${id}`}
      className="font-medium text-primary hover:underline"
    >
      {label}
    </Link>
  ) : (
    <span>{label}</span>
  );
}

function Timestamp({ at }: { at: string }) {
  return (
    <time dateTime={at} className="text-xs tabular-nums text-muted-foreground">
      {formatDateTime(at)}
    </time>
  );
}

function ImpersonationGroup({ items }: { items: UserActivity[] }) {
  const ordered = [...items].sort(
    (a, b) =>
      Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id, 'en'),
  );
  const actor = items.find((item) => item.actorUserId !== null);
  const target = items.find((item) => item.effectiveUserId !== null);
  const ended = items.find((item) =>
    [
      'impersonation.ended',
      'impersonation.expired',
      'impersonation.revoked',
    ].includes(item.action),
  );
  const status =
    ended?.action === 'impersonation.expired'
      ? 'Истекла'
      : ended?.action === 'impersonation.revoked'
        ? 'Отозвана'
        : ended
          ? 'Завершена'
          : 'Нет завершения в загруженной истории';
  function label(item: UserActivity) {
    if (item.action === 'impersonation.started') return 'Начало работы';
    if (item.action === 'impersonation.ended')
      return item.endReason === 'sign_out'
        ? 'Выход из системы'
        : 'Возврат в свой аккаунт';
    if (item.action === 'impersonation.expired') return 'Истекли 15 минут';
    if (item.action === 'impersonation.revoked') return 'Доступ отозван';
    return item.event;
  }
  return (
    <section
      aria-label="Сеанс работы от имени пользователя"
      className="rounded-2xl border border-primary/20 bg-accent/25 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Работа от имени пользователя</h3>
        <span className="rounded-full bg-background/80 px-2.5 py-1 text-xs text-muted-foreground">
          {status}
        </span>
      </div>
      <p className="mt-2 text-sm">
        Администратор{' '}
        <Identity
          id={actor?.actorUserId ?? items[0]?.initiatingAdministratorId}
          name={actor?.actorDisplayName}
        />
        <span className="mx-2 text-muted-foreground" aria-hidden="true">
          →
        </span>
        <Identity
          id={target?.effectiveUserId}
          name={target?.effectiveDisplayName}
        />
      </p>
      <ol
        aria-label="Действия в сеансе"
        className="mt-4 ml-2 space-y-4 border-l-2 border-primary/25 pl-4 sm:ml-3 sm:pl-5"
      >
        {ordered.map((item) => (
          <li
            key={item.id}
            className="relative before:absolute before:top-1.5 before:-left-[1.4rem] before:size-2 before:rounded-full before:bg-primary/60 sm:before:-left-[1.65rem]"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="font-medium">{label(item)}</p>
              <Timestamp at={item.at} />
            </div>
            {!item.action.startsWith('impersonation.') && item.details && (
              <p className="mt-1 text-xs text-muted-foreground">
                {item.details}
              </p>
            )}
            {item.reason && (
              <p className="mt-1 text-sm">Причина: {item.reason}</p>
            )}
          </li>
        ))}
      </ol>
      {!items.some((item) => item.action === 'impersonation.started') && (
        <p className="mt-3 text-xs text-muted-foreground">
          Начало сеанса находится в предыдущих событиях.
        </p>
      )}
    </section>
  );
}

export function UserActivityTimeline({ items }: { items: UserActivity[] }) {
  return (
    <ol aria-label="События активности" className="divide-y divide-border">
      {groups(items).map((group) => (
        <li key={group.key} className="px-5 py-4 text-sm sm:px-7">
          {group.impersonation ? (
            <ImpersonationGroup items={group.items} />
          ) : (
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <p className="font-semibold">{group.items[0]!.event}</p>
                {group.items[0]!.source === 'audit' && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {group.items[0]!.actorKind === 'user' ? (
                      <>
                        Автор:{' '}
                        <Identity
                          id={group.items[0]!.actorUserId}
                          name={group.items[0]!.actorDisplayName}
                        />
                      </>
                    ) : (
                      'Системное действие'
                    )}
                  </p>
                )}
                {group.items[0]!.reason && (
                  <p className="mt-1 text-sm">
                    Причина: {group.items[0]!.reason}
                  </p>
                )}
                {group.items[0]!.details && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {group.items[0]!.details}
                  </p>
                )}
              </div>
              <Timestamp at={group.items[0]!.at} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
