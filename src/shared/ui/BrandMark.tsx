import { cn } from '@/lib/utils';

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3" aria-label="FL Capital">
      <img
        src="/favicon.svg"
        alt=""
        width="40"
        height="40"
        className="size-10 shrink-0 rounded-xl shadow-sm shadow-primary/20"
      />
      <span
        className={cn(
          'text-[0.82rem] font-extrabold tracking-[0.2em] text-foreground',
          compact && 'hidden sm:inline',
        )}
      >
        FL CAPITAL
      </span>
    </div>
  );
}
