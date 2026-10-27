import { ArrowUpRight, Check, CircleDashed, ShieldCheck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function HomePage({ email, role }: { email: string; role: string }) {
  const roleLabel = role === 'administrator' ? 'Администратор' : 'Пользователь';
  const today = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-7 sm:space-y-9">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold tracking-[0.16em] text-primary uppercase">
            FL Capital / Кабинет
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.025em] sm:text-4xl">
            Добро пожаловать
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{today}</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground">
          <span className="size-2 rounded-full bg-emerald-500" />
          Аккаунт активен
        </span>
      </div>

      <section className="dashboard-hero p-7 sm:p-10">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#d3f2e6]">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Безопасный доступ
          </span>
          <h2 className="mt-7 max-w-xl text-3xl font-medium tracking-[-0.025em] sm:text-4xl">
            Ваше рабочее пространство готово.
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-7 text-[#c8e2dc]">
            Основные разделы появятся здесь по мере подключения возможностей FL
            Capital.
          </p>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-[1.1fr_0.9fr]">
        <Card className="border border-border bg-card shadow-sm ring-0">
          <CardContent className="p-6 sm:p-7">
            <div className="flex items-start justify-between">
              <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary">
                <CircleDashed className="size-5" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <h3 className="mt-6 text-lg font-semibold tracking-[-0.03em]">
              Разделы в подготовке
            </h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              Данные и инструменты для работы с капиталом появятся после
              подключения соответствующих функций сервиса.
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border bg-card shadow-sm ring-0">
          <CardContent className="p-6 sm:p-7">
            <span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">
              <Check className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-6 text-lg font-semibold tracking-[-0.03em]">
              Ваш аккаунт
            </h3>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2 border-b border-border pb-3">
                <dt className="text-muted-foreground">Почта</dt>
                <dd className="max-w-full break-all font-semibold">{email}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Роль</dt>
                <dd className="font-semibold">{roleLabel}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
