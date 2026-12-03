import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type {
  OwnershipRelationshipDto,
  OwnershipSnapshotDto,
} from '@/shared/api/generated';
import { ownershipTree, partyName } from './ownership-model';
import { Pill } from './CustomerUi';

function shareText(edge: OwnershipRelationshipDto) {
  return edge.kind === 'control'
    ? 'Иной контроль'
    : edge.share === null
      ? 'Доля не указана'
      : edge.share.replace('.', ',') + '%';
}

export function OwnershipStructure({
  snapshot,
  companyName,
  onEdit,
  onRemove,
}: {
  snapshot: OwnershipSnapshotDto;
  companyName: string;
  onEdit?: (edge: OwnershipRelationshipDto) => void;
  onRemove?: (edge: OwnershipRelationshipDto) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>();
  const rows = ownershipTree(snapshot);
  const selected = rows.find((row) => row.edge.id === selectedId) ?? rows[0];
  const beneficiary = snapshot.beneficiaries.find(
    (item) => item.partyId === selected?.party.id,
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <h3 className="font-semibold">Цепочка владения</h3>
        <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm">
          <strong className="break-words">{companyName}</strong>
          <p className="text-xs text-muted-foreground">Компания клиента</p>
        </div>
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">Участники не указаны.</p>
        )}
        <ul className="space-y-2">
          {rows.map(({ edge, party, level, repeated }) => (
            <li
              key={edge.id}
              style={{ marginInlineStart: Math.min(level + 1, 4) * 12 }}
              className="min-w-0 border-l border-border pl-2"
            >
              <button
                type="button"
                aria-pressed={selected?.edge.id === edge.id}
                onClick={() => setSelectedId(edge.id)}
                className="flex w-full flex-wrap items-start justify-between gap-1 rounded-xl border border-border p-2.5 text-left text-sm aria-pressed:border-primary aria-pressed:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="min-w-0 break-words">
                  <strong>{party.name}</strong>
                  <span className="block text-xs text-muted-foreground">
                    {party.kind === 'person'
                      ? 'Физическое лицо'
                      : 'Организация'}
                    {repeated ? ' · Уже показан в другой ветке' : ''}
                  </span>
                </span>
                <span className="text-right text-xs font-medium">
                  {shareText(edge)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0 space-y-4 rounded-xl border border-border p-4 text-sm">
        {selected && (
          <>
            <div>
              <p className="text-xs text-muted-foreground">
                Выбранный участник
              </p>
              <h3 className="break-words font-semibold">
                {selected.party.name}
              </h3>
              {selected.party.registrationCountry && (
                <p className="break-words text-muted-foreground">
                  {selected.party.registrationCountry}
                  {selected.party.registrationNumber
                    ? ' · ' + selected.party.registrationNumber
                    : ''}
                </p>
              )}
            </div>
            {beneficiary && (
              <div className="space-y-1">
                <Pill tone="neutral">Бенефициар</Pill>
                <p className="break-words">{beneficiary.basis}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground">Связи в структуре</p>
              <ul className="space-y-1">
                {snapshot.relationships
                  .filter((edge) => edge.ownerId === selected.party.id)
                  .map((edge) => (
                    <li key={edge.id} className="break-words">
                      {partyName(snapshot, edge.companyId, companyName)} ·{' '}
                      {shareText(edge)}
                      {edge.basis && ' · ' + edge.basis}
                    </li>
                  ))}
              </ul>
            </div>
            {onEdit && onRemove && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(selected.edge)}
                >
                  Изменить связь
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(selected.edge)}
                >
                  Удалить связь
                </Button>
              </div>
            )}
          </>
        )}
        {snapshot.beneficiaries.length > 0 ? (
          <div className="border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              Бенефициарные владельцы
            </p>
            <ul className="mt-1 space-y-1">
              {snapshot.beneficiaries.map((item) => (
                <li className="break-words" key={item.partyId}>
                  {partyName(snapshot, item.partyId, companyName)} ·{' '}
                  {item.basis}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Бенефициары не указаны.
          </p>
        )}
      </div>
    </div>
  );
}
