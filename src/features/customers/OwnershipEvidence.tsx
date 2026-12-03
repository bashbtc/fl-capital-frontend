import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type {
  OwnershipEvidenceDto,
  OwnershipFileDto,
  OwnershipSnapshotDto,
} from '@/shared/api/generated';
import { customerInputClass } from './CustomerUi';
import { OwnershipField } from './OwnershipEditor';
import { partyName, relationshipLabel } from './ownership-model';

export function OwnershipEvidence({
  companyName,
  snapshot,
  files,
  editing,
  busy,
  nextBefore,
  onChange,
  onBrowse,
  onUpload,
  onDownload,
  onFinalize,
}: {
  companyName: string;
  snapshot: OwnershipSnapshotDto;
  files: OwnershipFileDto[];
  editing: boolean;
  busy: boolean;
  nextBefore: string | null | undefined;
  onChange: (items: OwnershipEvidenceDto[]) => void;
  onBrowse: (before?: string) => void;
  onUpload: (file: File) => void;
  onDownload: (file: OwnershipFileDto) => void;
  onFinalize: (file: OwnershipFileDto) => void;
}) {
  const [selected, setSelected] = useState('');
  const [target, setTarget] = useState('');
  const attached = new Set(snapshot.evidence.map((item) => item.fileId));
  const candidates = files.filter(
    (row) => row.state === 'available' && !attached.has(row.fileId),
  );
  const pending = files.filter((row) => row.state === 'pending_storage');
  function attach() {
    if (!candidates.some((row) => row.fileId === selected)) return;
    const [kind, id] = target.split(':');
    onChange([
      ...snapshot.evidence,
      {
        fileId: selected,
        partyIds: id && kind === 'party' ? [id] : [],
        relationshipIds: id && kind === 'link' ? [id] : [],
      },
    ]);
    setSelected('');
    setTarget('');
  }
  return (
    <div className="space-y-3 rounded-xl border border-border p-4">
      <h3 className="font-semibold">Документы о владении</h3>
      {snapshot.evidence.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Документы не прикреплены.
        </p>
      )}
      <ul className="space-y-2">
        {snapshot.evidence.map((item) => {
          const file = files.find((row) => row.fileId === item.fileId);
          const labels = [
            ...item.partyIds.map((id) => partyName(snapshot, id, companyName)),
            ...snapshot.relationships
              .filter((edge) => item.relationshipIds.includes(edge.id))
              .map((edge) => relationshipLabel(edge, snapshot, companyName)),
          ];
          return (
            <li
              key={item.fileId}
              className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-2 text-sm"
            >
              <div className="min-w-0 break-words">
                <strong>{file?.name ?? 'Оригинал недоступен'}</strong>
                <p className="text-muted-foreground">
                  {labels.join(' · ') || 'Для всей структуры'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {file?.state === 'available' && (
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    disabled={busy}
                    onClick={() => onDownload(file)}
                  >
                    Скачать оригинал
                  </Button>
                )}
                {editing && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onChange(
                        snapshot.evidence.filter(
                          (entry) => entry.fileId !== item.fileId,
                        ),
                      )
                    }
                  >
                    Открепить
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {editing && (
        <fieldset disabled={busy} className="space-y-3">
          <legend className="sr-only">Прикрепление документов</legend>
          <OwnershipField label="Загрузить оригинал (PDF, JPG или PNG)">
            <input
              className={customerInputClass}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onUpload(file);
                event.target.value = '';
              }}
            />
          </OwnershipField>
          {pending.map((file) => (
            <div
              key={file.fileId}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <span className="break-all">
                {file.name} · сохранение не завершено
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onFinalize(file)}
              >
                Завершить сохранение
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => onBrowse()}>
              {nextBefore === undefined
                ? 'Показать ранее загруженные'
                : 'Обновить список документов'}
            </Button>
            {nextBefore && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onBrowse(nextBefore)}
              >
                Загрузить ещё документы
              </Button>
            )}
          </div>
          {candidates.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              <OwnershipField label="Доступный документ">
                <select
                  className={customerInputClass}
                  value={selected}
                  onChange={(event) => setSelected(event.target.value)}
                >
                  <option value="">Выберите документ</option>
                  {candidates.map((file) => (
                    <option value={file.fileId} key={file.fileId}>
                      {file.name}
                    </option>
                  ))}
                </select>
              </OwnershipField>
              <OwnershipField label="К чему относится документ">
                <select
                  className={customerInputClass}
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                >
                  <option value="">Ко всей структуре</option>
                  {snapshot.parties.map((party) => (
                    <option value={'party:' + party.id} key={party.id}>
                      {party.name}
                    </option>
                  ))}
                  {snapshot.relationships.map((edge) => (
                    <option value={'link:' + edge.id} key={edge.id}>
                      {relationshipLabel(edge, snapshot, companyName)}
                    </option>
                  ))}
                </select>
              </OwnershipField>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!selected}
                  onClick={attach}
                >
                  Прикрепить к версии
                </Button>
              </div>
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}
