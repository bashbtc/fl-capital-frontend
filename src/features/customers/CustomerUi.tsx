import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ApiError } from '@/shared/api/client';
import {
  apiErrorMessage,
  fieldIssueMessage,
} from '@/shared/api/error-messages';
import {
  calendarDateIssue,
  formatCalendarDate,
  maskCalendarDate,
  parseCalendarDate,
} from '@/shared/lib/date-time';

export const customerInputClass =
  'min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20';
export function CustomerField({
  label,
  name,
  value,
  onChange,
  required = false,
  type = 'text',
  maxLength = 4000,
  error,
  onBlur,
  inputMode,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
  maxLength?: number;
  error?: string;
  onBlur?: () => void;
  inputMode?: 'numeric' | 'tel' | 'email';
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>
        {label}
        {required ? ' *' : ''}
      </Label>
      <Input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        maxLength={maxLength}
        onBlur={onBlur}
        inputMode={inputMode}
        aria-invalid={!!error}
        aria-describedby={error ? `${name}-error` : undefined}
      />
      {error && (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
export function CustomerSelect({
  label,
  name,
  value,
  defaultValue,
  onValueChange,
  required = false,
  disabled = false,
  hideLabel = false,
  items,
}: {
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  hideLabel?: boolean;
  items: readonly { value: string; label: string }[];
}) {
  const id = useId();
  const initial = defaultValue ?? items[0]?.value;
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id} className={hideLabel ? 'sr-only' : undefined}>
        {label}
        {required ? ' *' : ''}
      </Label>
      <Select
        key={value === undefined ? (initial ?? 'empty') : 'controlled'}
        name={name}
        value={value}
        defaultValue={initial}
        onValueChange={onValueChange}
        required={required}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          data-field-name={name}
          data-field-label={label}
          data-required-choice={required ? 'true' : undefined}
          data-choice-value={value ?? initial}
          aria-label={label}
          className={`${customerInputClass} min-w-0`}
        >
          <SelectValue placeholder="Выберите значение" />
        </SelectTrigger>
        <SelectContent position="popper">
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
export function CustomerError({ error }: { error: unknown }) {
  if (!error) return null;
  const text = apiErrorMessage(
    error,
    'Не удалось сохранить данные. Попробуйте снова.',
  );
  return (
    <p
      role="alert"
      className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
    >
      {text}
    </p>
  );
}
export function CustomerActionForm({
  children,
  onSave,
  afterSave,
  label = 'Сохранить',
  reset = true,
  disabled = false,
}: {
  children: ReactNode;
  onSave: (data: FormData) => Promise<unknown>;
  afterSave: () => Promise<unknown>;
  label?: string;
  reset?: boolean;
  disabled?: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [resetVersion, setResetVersion] = useState(0);
  const submission = useRef<FormData | null>(null);
  const [invalid, setInvalid] = useState<
    Array<{ element: HTMLElement; label: string; message: string }>
  >([]);
  const save = useMutation({
    mutationFn: async () => {
      const data = submission.current;
      try {
        if (!data) throw new Error('Form is unavailable');
        // Keep identity fields and uploaded bytes out of the mutation cache.
        await onSave(data);
      } finally {
        submission.current = null;
      }
    },
    onError: (error) => {
      if (!(error instanceof ApiError) || !form.current) return;
      const elements = Array.from(
        form.current.querySelectorAll<HTMLElement>(
          'input,textarea,button,[data-field-name]',
        ),
      );
      const errors = error.issues.flatMap((issue) => {
        const element =
          elements.find(
            (row) => row.getAttribute('name') === `${issue.field}-display`,
          ) ??
          elements.find((row) => row.dataset.fieldName === issue.field) ??
          elements.find(
            (row) =>
              row.getAttribute('name') === issue.field &&
              row.getAttribute('type') !== 'hidden',
          );
        if (!element) return [];
        const label = element.dataset.fieldLabel ?? issue.field;
        return [
          {
            element,
            label,
            message:
              element.dataset.errorMessage ?? fieldIssueMessage(issue, label),
          },
        ];
      });
      for (const row of errors)
        row.element.setAttribute('aria-invalid', 'true');
      setInvalid(errors);
    },
    onSuccess: async () => {
      await afterSave();
      if (reset) {
        form.current?.reset();
        setResetVersion((version) => version + 1);
      }
    },
  });
  useEffect(() => {
    if (!save.isPending) invalid[0]?.element.focus();
  }, [invalid, save.isPending]);
  return (
    <form
      ref={form}
      noValidate
      className="space-y-4"
      onChange={(event) => {
        setInvalid([]);
        if (event.target instanceof HTMLElement)
          event.target.removeAttribute('aria-invalid');
      }}
      onInput={() => setInvalid([])}
      onSubmit={(event) => {
        event.preventDefault();
        if (submission.current || save.isPending || disabled) return;
        const missingChoices = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>(
            '[data-required-choice=true]',
          ),
        ).filter((element) => !element.dataset.choiceValue);
        if (!event.currentTarget.checkValidity() || missingChoices.length) {
          const fields = Array.from(event.currentTarget.elements).filter(
            (
              element,
            ): element is
              HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
              (element instanceof HTMLInputElement ||
                element instanceof HTMLTextAreaElement ||
                element instanceof HTMLSelectElement) &&
              element.willValidate &&
              !element.validity.valid,
          );
          const errors: Array<{
            element: HTMLElement;
            label: string;
            message: string;
          }> = fields.map((element) => ({
            element,
            label: element.dataset.fieldLabel ?? 'Обязательное поле',
            message: element.validity.customError
              ? element.validationMessage
              : element.validity.valueMissing
                ? 'Заполните обязательное поле.'
                : (element.dataset.errorMessage ?? 'Проверьте значение поля.'),
          }));
          errors.push(
            ...missingChoices.map((element) => ({
              element,
              label: element.dataset.fieldLabel ?? 'Страна',
              message: 'Выберите значение.',
            })),
          );
          for (const field of errors)
            field.element.setAttribute('aria-invalid', 'true');
          setInvalid(errors);
          return;
        }
        setInvalid([]);
        // Read before the pending fieldset is disabled: disabled fields are
        // deliberately omitted by the browser's FormData constructor.
        submission.current = new FormData(event.currentTarget);
        save.mutate();
      }}
    >
      <fieldset
        key={resetVersion}
        className="space-y-4 disabled:opacity-60"
        disabled={save.isPending || disabled}
      >
        {children}
        {invalid.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          >
            <p className="font-semibold">Проверьте выделенные поля.</p>
            <ul className="mt-2 space-y-1">
              {invalid.map((field, index) => (
                <li key={index}>
                  <button
                    type="button"
                    className="text-left underline underline-offset-2"
                    onClick={() => field.element.focus()}
                  >
                    {field.label}: {field.message}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <CustomerError error={save.error} />
        <Button type="submit">{save.isPending ? 'Сохраняем…' : label}</Button>
      </fieldset>
    </form>
  );
}
export function CustomerTextInput({
  label,
  name,
  defaultValue = '',
  required = true,
  maxLength = 4000,
  type = 'text',
  pattern,
  hint,
}: {
  label: string;
  name: string;
  pattern?: string;
  hint?: string;
  defaultValue?: string;
  required?: boolean;
  maxLength?: number;
  type?: string;
}) {
  const id = useId();
  if (type === 'date')
    return (
      <CustomerDateInput
        id={id}
        name={name}
        label={label}
        defaultValue={defaultValue}
        required={required}
      />
    );
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </Label>
      <input
        id={id}
        data-field-label={label}
        data-error-message={hint}
        aria-describedby={hint ? `${id}-hint` : undefined}
        pattern={pattern}
        className={customerInputClass}
        name={name}
        defaultValue={defaultValue}
        required={required}
        maxLength={maxLength}
        type={type}
      />
      {hint && (
        <span
          id={`${id}-hint`}
          className="block text-xs font-normal text-muted-foreground"
        >
          {hint}
        </span>
      )}
    </div>
  );
}

function CustomerDateInput({
  id,
  name,
  label,
  defaultValue,
  required,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  required: boolean;
}) {
  const [value, setValue] = useState(() => formatCalendarDate(defaultValue));
  const [touched, setTouched] = useState(false);
  const issue = calendarDateIssue(value, required);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </Label>
      <Input
        id={id}
        name={`${name}-display`}
        data-field-label={label}
        type="text"
        inputMode="numeric"
        placeholder="ДД.ММ.ГГГГ"
        maxLength={10}
        autoComplete="off"
        required={required}
        className={customerInputClass}
        value={value}
        ref={(element) => {
          element?.setCustomValidity(issue ?? '');
        }}
        aria-invalid={touched && !!issue}
        aria-describedby={touched && issue ? `${id}-error` : `${id}-hint`}
        onChange={(event) => {
          const next = maskCalendarDate(event.target.value);
          event.target.setCustomValidity(
            calendarDateIssue(next, required) ?? '',
          );
          setValue(next);
        }}
        onBlur={() => setTouched(true)}
        onInvalid={(event) => {
          event.preventDefault();
          setTouched(true);
        }}
      />
      <input type="hidden" name={name} value={parseCalendarDate(value) ?? ''} />
      {touched && issue ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {issue}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          День, месяц, год
        </p>
      )}
    </div>
  );
}
export function Pill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'good' | 'warn';
}) {
  const styles = {
    neutral: 'bg-muted text-muted-foreground',
    good: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
    warn: 'bg-amber-500/15 text-amber-900 dark:text-amber-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function CrmPanel({
  title,
  description,
  action,
  children,
  className = '',
  id,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      className={`overflow-hidden rounded-3xl border border-border bg-card shadow-sm ${className}`}
      aria-label={title}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function DataField({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="min-w-0 border-b border-border py-2 last:border-0">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1.5 break-words text-sm font-semibold">{value}</dd>
    </div>
  );
}
