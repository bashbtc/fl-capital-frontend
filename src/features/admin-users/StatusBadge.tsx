import type { UserStatus } from './mock-users';
import { statusLabel } from './user-format';

export function StatusBadge({ status }: { status: UserStatus }) {
  const tone = {
    active: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
    locked: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
  }[status];
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
    >
      {statusLabel[status]}
    </span>
  );
}
