import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type {
  OwnershipBeneficiaryDto,
  OwnershipPartyDto,
  OwnershipRelationshipDto,
  OwnershipSnapshotDto,
} from '@/shared/api/generated';
import { customerInputClass } from './CustomerUi';
import { OwnershipStructure } from './OwnershipStructure';
import {
  ownershipRoot,
  relatedEdges,
  relationshipLabel,
  removeOwnershipLink,
} from './ownership-model';

export function OwnershipField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0 space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}

function RelationshipForm({
  companyName,
  snapshot,
  existing,
  onSave,
  onClose,
}: {
  companyName: string;
  snapshot: OwnershipSnapshotDto;
  existing?: OwnershipRelationshipDto;
  onSave: (snapshot: OwnershipSnapshotDto) => void;
  onClose: () => void;
}) {
  const oldParty = snapshot.parties.find(
    (party) => party.id === existing?.ownerId,
  );
  const [mode, setMode] = useState<'new' | 'reuse'>(oldParty ? 'reuse' : 'new');
  const [kind, setKind] = useState<OwnershipPartyDto['kind']>(
    oldParty?.kind ?? 'person',
  );
  const [relationKind, setRelationKind] = useState<
    OwnershipRelationshipDto['kind']
  >(existing?.kind ?? 'equity');
  const [companyId, setCompanyId] = useState(
    existing?.companyId ?? ownershipRoot,
  );
  const [ownerId, setOwnerId] = useState(existing?.ownerId ?? '');
  const formId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? '').trim();
    const partyId =
      oldParty?.id ?? (mode === 'new' ? crypto.randomUUID() : ownerId);
    if (!partyId) return;
    let parties = snapshot.parties;
    if (mode === 'new' || oldParty) {
      const party: OwnershipPartyDto = {
        id: partyId,
        kind,
        name: field('name'),
        ...(kind === 'company'
          ? { registrationCountry: field('country').toUpperCase() }
          : {}),
        ...(kind === 'company' && field('registration')
          ? { registrationNumber: field('registration') }
          : {}),
      };
      parties = oldParty
        ? parties.map((row) => (row.id === party.id ? party : row))
        : [...parties, party];
    }
    const edge: OwnershipRelationshipDto = {
      id: existing?.id ?? crypto.randomUUID(),
      companyId,
      ownerId: partyId,
      kind: relationKind,
      share:
        relationKind === 'equity'
          ? field('share').replace(',', '.') || null
          : null,
      ...(field('basis') ? { basis: field('basis') } : {}),
    };
    const relationships = existing
      ? snapshot.relationships.map((row) => (row.id === edge.id ? edge : row))
      : [...snapshot.relationships, edge];
    const next = { ...snapshot, parties, relationships };
    onSave({
      ...next,
      beneficiaries: next.beneficiaries.map((row) => {
        const valid = new Set(
          relatedEdges(next, row.partyId).map((item) => item.id),
        );
        return {
          ...row,
          relationshipIds: row.relationshipIds.filter((id) => valid.has(id)),
        };
      }),
    });
    onClose();
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-xl border border-border p-4"
      aria-labelledby={formId}
    >
      <h3 id={formId} className="font-semibold">
        {existing
          ? 'Изменить участника и связь'
          : 'Добавить участника или связь'}
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <OwnershipField label="Компания, которой владеют или которую контролируют">
          <select
            className={customerInputClass}
            value={companyId}
            onChange={(event) => {
              setCompanyId(event.target.value);
              if (!existing && ownerId === event.target.value) setOwnerId('');
            }}
          >
            <option value={ownershipRoot}>{companyName} (клиент)</option>
            {snapshot.parties
              .filter(
                (row) => row.kind === 'company' && row.id !== oldParty?.id,
              )
              .map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
          </select>
        </OwnershipField>
        {!existing && (
          <OwnershipField label="Как добавить участника">
            <select
              className={customerInputClass}
              value={mode}
              onChange={(event) =>
                setMode(event.target.value === 'reuse' ? 'reuse' : 'new')
              }
            >
              <option value="new">Добавить нового</option>
              {snapshot.parties.length > 0 && (
                <option value="reuse">Выбрать из этой структуры</option>
              )}
            </select>
          </OwnershipField>
        )}
        {mode === 'reuse' && !existing ? (
          <OwnershipField label="Участник">
            <select
              className={customerInputClass}
              required
              value={ownerId}
              onChange={(event) => setOwnerId(event.target.value)}
            >
              <option value="">Выберите участника</option>
              {snapshot.parties
                .filter((row) => row.id !== companyId)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
            </select>
          </OwnershipField>
        ) : (
          <>
            {!existing && (
              <OwnershipField label="Тип участника">
                <select
                  className={customerInputClass}
                  value={kind}
                  onChange={(event) =>
                    setKind(
                      event.target.value === 'company' ? 'company' : 'person',
                    )
                  }
                >
                  <option value="person">Физическое лицо</option>
                  <option value="company">Организация</option>
                </select>
              </OwnershipField>
            )}
            <OwnershipField
              label={kind === 'person' ? 'ФИО' : 'Наименование организации'}
            >
              <input
                className={customerInputClass}
                name="name"
                defaultValue={oldParty?.name}
                maxLength={200}
                required
              />
            </OwnershipField>
            {kind === 'company' && (
              <>
                <OwnershipField label="Код страны регистрации (например, RU)">
                  <input
                    className={customerInputClass}
                    name="country"
                    defaultValue={oldParty?.registrationCountry}
                    pattern="[A-Za-z]{2}"
                    maxLength={2}
                    required
                  />
                </OwnershipField>
                <OwnershipField label="Регистрационный номер">
                  <input
                    className={customerInputClass}
                    name="registration"
                    defaultValue={oldParty?.registrationNumber}
                    maxLength={64}
                  />
                </OwnershipField>
              </>
            )}
          </>
        )}
        <OwnershipField label="Вид связи">
          <select
            className={customerInputClass}
            value={relationKind}
            onChange={(event) =>
              setRelationKind(
                event.target.value === 'control' ? 'control' : 'equity',
              )
            }
          >
            <option value="equity">Владение долей</option>
            <option value="control">Иной контроль</option>
          </select>
        </OwnershipField>
        {relationKind === 'equity' && (
          <OwnershipField label="Доля, % (если известна)">
            <input
              className={customerInputClass}
              name="share"
              inputMode="decimal"
              defaultValue={existing?.share ?? ''}
              pattern="[0-9]{1,3}([,.][0-9]{1,4})?"
              maxLength={8}
            />
          </OwnershipField>
        )}
      </div>
      <OwnershipField label="Основание связи">
        <input
          className={customerInputClass}
          name="basis"
          defaultValue={existing?.basis}
          maxLength={500}
          required={relationKind === 'control'}
        />
      </OwnershipField>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline">
          Применить связь
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Отмена
        </Button>
      </div>
    </form>
  );
}

export function OwnershipEditor({
  snapshot,
  companyName,
  onChange,
  disabled,
  onEditorOpen,
}: {
  snapshot: OwnershipSnapshotDto;
  companyName: string;
  onChange: (value: OwnershipSnapshotDto) => void;
  disabled: boolean;
  onEditorOpen: (open: boolean) => void;
}) {
  const [relation, setRelation] = useState<OwnershipRelationshipDto | 'new'>();
  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [confirmRemove, setConfirmRemove] =
    useState<OwnershipRelationshipDto>();
  const startEdit = (edge: OwnershipRelationshipDto | 'new') => {
    setRelation(edge);
    onEditorOpen(true);
  };
  const closeEditor = () => {
    setRelation(undefined);
    onEditorOpen(false);
  };
  const availablePeople = snapshot.parties.filter(
    (party) =>
      party.kind === 'person' &&
      !snapshot.beneficiaries.some((person) => person.partyId === party.id),
  );
  const updateBeneficiary = (next: OwnershipBeneficiaryDto) =>
    onChange({
      ...snapshot,
      beneficiaries: snapshot.beneficiaries.map((item) =>
        item.partyId === next.partyId ? next : item,
      ),
    });
  return (
    <fieldset className="space-y-4" disabled={disabled}>
      <legend className="sr-only">Редактирование структуры владения</legend>
      <OwnershipStructure
        snapshot={snapshot}
        companyName={companyName}
        onEdit={startEdit}
        onRemove={setConfirmRemove}
      />
      {confirmRemove && (
        <div
          className="space-y-2 rounded-xl border border-border p-4"
          role="group"
          aria-label="Подтверждение удаления связи"
        >
          <p className="text-sm">
            Удалить связь «
            {relationshipLabel(confirmRemove, snapshot, companyName)}»?
            Участники, до которых больше не будет цепочки, удалятся из текущего
            черновика.
          </p>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => {
              onChange(removeOwnershipLink(snapshot, confirmRemove.id));
              closeEditor();
              setConfirmRemove(undefined);
            }}
          >
            Удалить из черновика
          </Button>{' '}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmRemove(undefined)}
          >
            Отмена
          </Button>
        </div>
      )}
      {relation ? (
        <RelationshipForm
          key={relation === 'new' ? relation : relation.id}
          companyName={companyName}
          snapshot={snapshot}
          existing={relation === 'new' ? undefined : relation}
          onSave={onChange}
          onClose={closeEditor}
        />
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => startEdit('new')}
        >
          Добавить участника или связь
        </Button>
      )}
      <div className="space-y-3 rounded-xl border border-border p-4">
        <h3 className="font-semibold">Бенефициарные владельцы</h3>
        {snapshot.beneficiaries.map((item) => (
          <article
            key={item.partyId}
            className="space-y-2 border-b border-border pb-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm">
                {
                  snapshot.parties.find((party) => party.id === item.partyId)
                    ?.name
                }
              </strong>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onChange({
                    ...snapshot,
                    beneficiaries: snapshot.beneficiaries.filter(
                      (row) => row.partyId !== item.partyId,
                    ),
                  })
                }
              >
                Убрать отметку
              </Button>
            </div>
            <OwnershipField label="Основание указания бенефициара">
              <input
                className={customerInputClass}
                value={item.basis}
                maxLength={1000}
                onChange={(event) =>
                  updateBeneficiary({ ...item, basis: event.target.value })
                }
              />
            </OwnershipField>
            {relatedEdges(snapshot, item.partyId).map((edge) => (
              <label className="flex items-start gap-2 text-sm" key={edge.id}>
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={item.relationshipIds.includes(edge.id)}
                  onChange={(event) =>
                    updateBeneficiary({
                      ...item,
                      relationshipIds: event.target.checked
                        ? [...item.relationshipIds, edge.id]
                        : item.relationshipIds.filter((id) => id !== edge.id),
                    })
                  }
                />
                {relationshipLabel(edge, snapshot, companyName)}
              </label>
            ))}
          </article>
        ))}
        {availablePeople.length > 0 && (
          <div className="flex flex-wrap items-end gap-2">
            <OwnershipField label="Физлицо из структуры">
              <select
                className={customerInputClass}
                value={beneficiaryId}
                onChange={(event) => setBeneficiaryId(event.target.value)}
              >
                <option value="">Выберите физлицо</option>
                {availablePeople.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </OwnershipField>
            <Button
              type="button"
              variant="outline"
              disabled={
                !availablePeople.some((row) => row.id === beneficiaryId)
              }
              onClick={() => {
                onChange({
                  ...snapshot,
                  beneficiaries: [
                    ...snapshot.beneficiaries,
                    { partyId: beneficiaryId, basis: '', relationshipIds: [] },
                  ],
                });
                setBeneficiaryId('');
              }}
            >
              Указать бенефициара
            </Button>
          </div>
        )}
        {availablePeople.length === 0 &&
          snapshot.beneficiaries.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Сначала добавьте физлицо в структуру.
            </p>
          )}
      </div>
      <OwnershipField label="Примечание к структуре">
        <textarea
          className={customerInputClass}
          rows={3}
          maxLength={2000}
          value={snapshot.notes ?? ''}
          onChange={(event) =>
            onChange({ ...snapshot, notes: event.target.value })
          }
        />
      </OwnershipField>
    </fieldset>
  );
}
