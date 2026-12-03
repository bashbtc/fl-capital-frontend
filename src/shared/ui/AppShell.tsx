import { useEffect, useState, type ReactNode } from 'react';
import { House, LogOut, Menu, Users, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { NavLink, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

interface AppShellProps {
  children: ReactNode;
  email: string;
  onSignOut: () => void;
  signingOut: boolean;
  isAdministrator: boolean;
  canManageCustomers?: boolean;
}

function Navigation({
  isAdministrator,
  canManageCustomers = false,
  onNavigate,
}: {
  isAdministrator: boolean;
  canManageCustomers?: boolean;
  onNavigate?: () => void;
}) {
  const links = [
    { to: '/', label: 'Главная', Icon: House },
    ...(canManageCustomers
      ? [{ to: '/clients', label: 'Клиенты', Icon: Users }]
      : []),
    ...(isAdministrator
      ? [{ to: '/users', label: 'Сотрудники', Icon: Users }]
      : []),
  ];
  return (
    <nav className="app-rail__nav" aria-label="Основная навигация">
      {links.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors ${isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`
          }
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function AccountPanel({
  email,
  onSignOut,
  signingOut,
}: Pick<AppShellProps, 'email' | 'onSignOut' | 'signingOut'>) {
  return (
    <div className="mt-auto overflow-hidden rounded-2xl border border-border bg-background/70">
      <div className="p-4">
        <p className="text-[0.65rem] font-extrabold tracking-[0.16em] text-muted-foreground uppercase">
          Вы вошли как
        </p>
        <p className="mt-2 truncate text-sm font-semibold" title={email}>
          {email}
        </p>
      </div>
      <Button
        variant="ghost"
        type="button"
        className="h-12 w-full justify-start gap-3 rounded-none border-t border-border px-4 text-muted-foreground hover:text-foreground"
        onClick={onSignOut}
        disabled={signingOut}
      >
        <LogOut className="size-4" aria-hidden="true" />
        <span>{signingOut ? 'Выходим…' : 'Выйти'}</span>
      </Button>
    </div>
  );
}

function MobileMenu({
  email,
  onSignOut,
  signingOut,
  isAdministrator,
  canManageCustomers = false,
}: Omit<AppShellProps, 'children'>) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10 rounded-xl lg:hidden"
          aria-label="Открыть меню"
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="app-drawer-overlay" />
        <Dialog.Content className="app-drawer">
          <Dialog.Title className="sr-only">Меню</Dialog.Title>
          <Dialog.Description className="sr-only">
            Навигация по кабинету
          </Dialog.Description>
          <div className="flex items-center justify-between gap-3">
            <BrandMark />
            <Dialog.Close asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-10 rounded-xl"
                aria-label="Закрыть меню"
              >
                <X className="size-5" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          <Navigation
            isAdministrator={isAdministrator}
            canManageCustomers={canManageCustomers}
            onNavigate={() => setOpen(false)}
          />
          <AccountPanel
            email={email}
            signingOut={signingOut}
            onSignOut={() => {
              setOpen(false);
              onSignOut();
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AppShell({
  children,
  email,
  onSignOut,
  signingOut,
  isAdministrator,
  canManageCustomers = false,
}: AppShellProps) {
  const location = useLocation();
  const title = location.pathname.startsWith('/users')
    ? 'Сотрудники'
    : location.pathname.startsWith('/clients')
      ? 'Клиенты'
      : location.pathname === '/instructions'
        ? 'Инструкции'
        : 'Главная';
  return (
    <div className="app-frame">
      <aside className="app-rail">
        <BrandMark />
        <Navigation
          isAdministrator={isAdministrator}
          canManageCustomers={canManageCustomers}
        />
        <AccountPanel
          email={email}
          onSignOut={onSignOut}
          signingOut={signingOut}
        />
      </aside>
      <div className="app-main">
        <header className="app-header">
          <div className="flex items-center gap-3 lg:hidden">
            <MobileMenu
              email={email}
              onSignOut={onSignOut}
              signingOut={signingOut}
              isAdministrator={isAdministrator}
              canManageCustomers={canManageCustomers}
            />
            <BrandMark compact />
          </div>
          <div className="hidden lg:block">
            <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Рабочее пространство
            </p>
            <p className="mt-0.5 text-sm font-bold">{title}</p>
          </div>
          <ThemeToggle />
        </header>
        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
