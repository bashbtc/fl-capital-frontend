import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getPaginationItems } from './directory-state';

interface UserPaginationProps {
  page: number;
  pages: number;
  total: number;
  onPageChange: (page: number) => void;
  label?: string;
}

export function UserPagination({
  page,
  pages,
  total,
  onPageChange,
  label = 'Страницы пользователей',
}: UserPaginationProps) {
  function controls(windowSize: number, className: string) {
    return (
      <nav className={className} aria-label={label}>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8 rounded-lg max-sm:size-7"
          aria-label="Предыдущая страница"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        {getPaginationItems(page, pages, windowSize).map((item, index) =>
          item === 'ellipsis' ? (
            <span
              key={`ellipsis-${index}`}
              className="grid size-8 place-items-center text-sm text-muted-foreground max-sm:size-7"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <Button
              key={item}
              type="button"
              variant={item === page ? 'default' : 'outline'}
              size="icon"
              className="size-8 rounded-lg max-sm:size-7"
              aria-label={`Страница ${item}`}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => {
                if (item !== page) onPageChange(item);
              }}
            >
              {item}
            </Button>
          ),
        )}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8 rounded-lg max-sm:size-7"
          aria-label="Следующая страница"
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </nav>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-5">
      {controls(3, 'flex items-center gap-1 md:hidden')}
      {controls(5, 'hidden items-center gap-1 md:flex')}
      <span aria-live="polite">
        Страница {page} из {pages} · {total} записей
      </span>
    </div>
  );
}
