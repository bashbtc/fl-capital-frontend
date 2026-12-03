import { parseCustomerPhone } from './customer-form';
import { useId, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { ChevronDown, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { CustomerCountryResponseDto } from '@/shared/api/generated';
import { customerInputClass } from './CustomerUi';
type Country = CustomerCountryResponseDto;

function SearchChoice({
  label,
  value,
  items,
  onValueChange,
  required = false,
  fieldName,
  disabled = false,
}: {
  label: string;
  value: string;
  items: readonly { value: string; label: string; search?: string }[];
  onValueChange: (value: string) => void;
  required?: boolean;
  fieldName?: string;
  disabled?: boolean;
}) {
  const id = useId(),
    search = useRef<HTMLInputElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(''),
    [active, setActive] = useState(0);
  const filtered = items.filter((item) =>
    `${item.label} ${item.search ?? ''}`
      .toLocaleLowerCase('ru')
      .includes(query.toLocaleLowerCase('ru')),
  );
  const choose = (next: string) => {
    onValueChange(next);
    setOpen(false);
    trigger.current?.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </Label>
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setQuery('');
            setActive(0);
          }
        }}
      >
        <Popover.Trigger asChild>
          <Button
            ref={trigger}
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-label={label}
            aria-controls={`${id}-list`}
            aria-expanded={open}
            aria-haspopup="listbox"
            data-required-choice={required ? 'true' : undefined}
            data-choice-value={value}
            data-field-name={fieldName}
            data-field-label={label}
            aria-invalid={value ? false : undefined}
            disabled={disabled}
            className={`${customerInputClass} justify-between gap-2 font-normal`}
          >
            <span className="min-w-0 truncate">
              {items.find((item) => item.value === value)?.label ??
                'Выберите значение'}
            </span>
            <ChevronDown className="size-4 shrink-0" />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={5}
            className="z-50 w-[var(--radix-popover-trigger-width)] min-w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-lg"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              search.current?.focus();
            }}
          >
            <Input
              ref={search}
              value={query}
              placeholder="Начните вводить название или код"
              aria-label={`Поиск: ${label}`}
              role="combobox"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={
                filtered[active] ? `${id}-option-${active}` : undefined
              }
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  const next = Math.max(
                    0,
                    Math.min(
                      filtered.length - 1,
                      active + (event.key === 'ArrowDown' ? 1 : -1),
                    ),
                  );
                  setActive(next);
                  document
                    .getElementById(`${id}-option-${next}`)
                    ?.scrollIntoView({ block: 'nearest' });
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  if (filtered[active]) choose(filtered[active].value);
                }
              }}
            />
            <ul
              id={`${id}-list`}
              role="listbox"
              aria-label={label}
              className="mt-2 max-h-64 overflow-y-auto"
            >
              {filtered.map((item, index) => (
                <li
                  key={item.value}
                  role="option"
                  id={`${id}-option-${index}`}
                  aria-selected={value === item.value}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${index === active ? 'bg-accent text-accent-foreground' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(item.value)}
                >
                  {item.label}
                  {value === item.value && (
                    <Check className="size-4 shrink-0" />
                  )}
                </li>
              ))}
            </ul>
            {!filtered.length && (
              <p className="p-3 text-sm text-muted-foreground">
                Ничего не найдено
              </p>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

export function CustomerCountryInput({
  name,
  label,
  defaultValue = '',
  countries,
  required = true,
  onValueChange,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  countries: readonly Country[];
  required?: boolean;
  onValueChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(defaultValue),
    [manual, setManual] = useState(false);
  const known = countries.some((country) => country.name === value);
  const selected = manual || (value && !known) ? '__other__' : value;
  const inputId = useId();
  return (
    <div className="space-y-2">
      <SearchChoice
        fieldName={name}
        label={label}
        value={selected}
        required={required}
        items={[
          ...countries.map((country) => ({
            value: country.name,
            label: country.name,
            search: country.code,
          })),
          { value: '__other__', label: 'Другая страна / ввести вручную' },
        ]}
        onValueChange={(next) => {
          if (next === '__other__') {
            setManual(true);
            if (known) {
              setValue('');
              onValueChange?.('');
            }
          } else {
            setManual(false);
            setValue(next);
            onValueChange?.(next);
          }
        }}
      />
      {selected === '__other__' && (
        <>
          <Label htmlFor={inputId}>{label} — вручную</Label>
          <Input
            id={inputId}
            value={value}
            required={required}
            data-field-label={label}
            onChange={(event) => {
              setValue(event.target.value);
              onValueChange?.(event.target.value);
            }}
            maxLength={100}
            placeholder="Укажите страну как в документе"
            className={customerInputClass}
          />
        </>
      )}
      <input type="hidden" name={name} value={value} />
    </div>
  );
}

export function CustomerPhoneInput({
  name,
  label,
  value,
  country,
  onCountryChange,
  onChange,
  onBlur,
  error,
  countries,
}: {
  name: string;
  label: string;
  value: string;
  country: string | undefined;
  onCountryChange: (country: string | undefined) => void;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string;
  countries: readonly Country[];
}) {
  const available = countries.filter((item) => item.callingCode);
  const selected = available.find((item) => item.code === country);
  const legacy = !country && !!value && !value.startsWith('+');
  const callingCode = selected?.callingCode;
  const compact = value.replace(/[ ()-]/gu, '');
  const parsed = parseCustomerPhone(value);
  const national =
    callingCode && compact.startsWith(`+${callingCode}`)
      ? compact.slice(callingCode.length + 1)
      : value;
  const items = [
    ...available.map((item) => ({
      value: item.code,
      label: `${item.name} +${item.callingCode}`,
      search: `${item.code} +${item.callingCode}`,
    })),
    { value: 'international', label: 'Другой международный номер' },
    ...(legacy
      ? [{ value: 'legacy', label: 'Сохранённый номер без изменения' }]
      : []),
  ];
  return (
    <div className="space-y-2">
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <SearchChoice
          label="Страна телефонного номера"
          value={selected?.code ?? (legacy ? 'legacy' : 'international')}
          items={items}
          onValueChange={(next) => {
            const nextCountry = available.find((item) => item.code === next);
            onCountryChange(nextCountry?.code);
            if (!nextCountry) return;
            const digits = parsed?.nationalNumber ?? national;
            // An ambiguous saved national number is parsed only after an explicit choice.
            const local = parseCustomerPhone(
              legacy ? value : digits,
              nextCountry.code,
            );
            onChange(
              legacy && local?.isValid() && local.country === nextCountry.code
                ? local.number
                : `+${nextCountry.callingCode}${digits.replace(/^\+/u, '')}`,
            );
          }}
        />
        <div className="space-y-2">
          <Label htmlFor={name}>{label} *</Label>
          <Input
            id={name}
            name={`${name}-national`}
            data-field-label={label}
            type="tel"
            inputMode="tel"
            autoComplete={callingCode ? 'tel-national' : 'tel'}
            value={national}
            onBlur={onBlur}
            aria-invalid={!!error}
            aria-describedby={error ? `${name}-error` : undefined}
            placeholder={
              callingCode ? 'Номер без кода страны' : '+код страны и номер'
            }
            maxLength={32}
            onChange={(event) => {
              const next = event.target.value;
              if (next.trimStart().startsWith('+')) {
                const full = parseCustomerPhone(next);
                if (
                  full?.country &&
                  available.some((item) => item.code === full.country)
                )
                  onCountryChange(full.country);
                else if (
                  full &&
                  (!full.countryCallingCode ||
                    full.countryCallingCode !== callingCode)
                )
                  onCountryChange(undefined);
                onChange(next);
              } else if (callingCode) {
                const local = parseCustomerPhone(next, country);
                onChange(
                  local?.isValid() && local.country === country
                    ? local.number
                    : `+${callingCode}${next}`,
                );
              } else onChange(next);
            }}
            className={customerInputClass}
          />
        </div>
      </div>
      <input type="hidden" name={name} value={value} />
      {country && <input type="hidden" name="phoneCountry" value={country} />}
      {error && (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
