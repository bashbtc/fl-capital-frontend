import type { ReactNode } from 'react';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-main">
        <div className="auth-main__top">
          <BrandMark />
          <ThemeToggle />
        </div>
        <main className="auth-main__center">
          <div className="auth-card">{children}</div>
        </main>
        <p className="auth-main__foot">
          © 2026 FL Capital. Доступ только для пользователей сервиса.
        </p>
      </div>
    </div>
  );
}
