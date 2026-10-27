import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthLayout } from '@/shared/ui/AuthLayout';
import { AuthFeedback } from './AuthFeedback';
import { completePassword } from './auth-api';
import { authErrorMessage } from './messages';

const schema = z
  .object({
    email: z.email('Введите корректный адрес почты.'),
    temporaryPassword: z.string().min(1, 'Введите временный пароль.'),
    newPassword: z
      .string()
      .min(12, 'Новый пароль должен содержать не менее 12 символов.'),
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Пароли не совпадают.',
  });
type Values = z.infer<typeof schema>;

export function PasswordCompletionPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const email = (location.state as { email?: string } | null)?.email ?? '';
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      email,
      temporaryPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  async function submit(values: Values) {
    setError(null);
    try {
      await completePassword({
        email: values.email,
        temporaryPassword: values.temporaryPassword,
        newPassword: values.newPassword,
      });
      form.reset();
      navigate('/sign-in', {
        replace: true,
        state: { passwordCompleted: true },
      });
    } catch (cause) {
      setError(authErrorMessage(cause, 'password'));
    }
  }

  return (
    <AuthLayout>
      <div className="auth-card__eyebrow">Безопасность аккаунта</div>
      <h1 className="mt-3 text-3xl font-medium tracking-[-0.025em] sm:text-[2.25rem]">
        Сменить временный пароль
      </h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Придумайте новый пароль, затем войдите в кабинет.
      </p>
      {error && <AuthFeedback tone="error">{error}</AuthFeedback>}
      <form
        className="mt-9 space-y-5"
        onSubmit={form.handleSubmit(submit)}
        noValidate
      >
        {(
          [
            ['email', 'Электронная почта', 'email', 'username'],
            [
              'temporaryPassword',
              'Временный пароль',
              'password',
              'current-password',
            ],
            ['newPassword', 'Новый пароль', 'password', 'new-password'],
            [
              'confirmPassword',
              'Повторите новый пароль',
              'password',
              'new-password',
            ],
          ] as const
        ).map(([name, label, type, autoComplete]) => (
          <div className="space-y-2.5" key={name}>
            <Label htmlFor={name} className="text-sm font-semibold">
              {label}
            </Label>
            <Input
              id={name}
              type={type}
              autoComplete={autoComplete}
              className="h-12 rounded-xl bg-card px-4"
              aria-invalid={!!form.formState.errors[name]}
              aria-describedby={
                form.formState.errors[name] ? `${name}-error` : undefined
              }
              {...form.register(name)}
            />
            {form.formState.errors[name] && (
              <p id={`${name}-error`} className="text-xs text-destructive">
                {form.formState.errors[name]?.message}
              </p>
            )}
          </div>
        ))}
        <Button
          type="submit"
          disabled={form.formState.isSubmitting}
          className="h-12 w-full justify-between rounded-xl px-5 text-sm font-bold"
        >
          {form.formState.isSubmitting ? 'Сохраняем…' : 'Сменить пароль'}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </form>
      <Link
        to="/sign-in"
        className="mt-6 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline"
      >
        Вернуться ко входу
      </Link>
    </AuthLayout>
  );
}
