import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/shared/lib/theme';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const CurrentIcon = theme === 'dark' ? Moon : Sun;
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  const label =
    theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="size-10 rounded-xl border-border/70 bg-card/70"
      aria-label={label}
      title={label}
      onClick={() => setTheme(nextTheme)}
    >
      <CurrentIcon className="size-4.5" aria-hidden="true" />
    </Button>
  );
}
