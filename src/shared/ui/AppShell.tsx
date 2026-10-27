import { useEffect, useState, type ReactNode } from 'react';
import { House, LogOut, Menu, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

interface AppShellProps {
  children: ReactNode;
  email: string;
  onSignOut: () => void;
  signingOut: boolean;
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="app-rail__nav" aria-label="Основная навигация">
      <Link
        to="/"
        onClick={onNavigate}
        className="flex items-center gap-3 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-accent-foreground"
        aria-current="page"
      >
        <House className="size-4" aria-hidden="true" />
        Главная
      </Link>
    </nav>
  );
}

function AccountPanel({
  email,
  onSignOut,
  signingOut,
}: Omit<AppShellProps, 'children'>) {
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
          <Navigation onNavigate={() => setOpen(false)} />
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
}: AppShellProps) {
  return (
    <div className="app-frame">
      <aside className="app-rail">
        <BrandMark />
        <Navigation />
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
            />
            <BrandMark compact />
          </div>
          <div className="hidden lg:block">
            <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Рабочее пространство
            </p>
            <p className="mt-0.5 text-sm font-bold">Главная</p>
          </div>
          <ThemeToggle />
        </header>
        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
