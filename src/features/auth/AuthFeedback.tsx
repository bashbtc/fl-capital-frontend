import { CircleAlert, CircleCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export function AuthFeedback({
  children,
  tone,
}: {
  children: string;
  tone: 'error' | 'success';
}) {
  const Icon = tone === 'error' ? CircleAlert : CircleCheck;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mt-6 flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm leading-6 text-foreground',
        tone === 'error'
          ? 'border-destructive/30 bg-destructive/5'
          : 'border-primary/30 bg-accent/50',
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 size-4.5 shrink-0',
          tone === 'error' ? 'text-destructive' : 'text-primary',
        )}
        aria-hidden="true"
      />
      <span>{children}</span>
    </div>
  );
}
