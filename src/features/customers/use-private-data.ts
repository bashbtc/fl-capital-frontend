import { useCallback, useEffect, useRef, useState } from 'react';

export function usePrivateData<T>(loader: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T | null>(null),
    [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>(null);
  const controller = useRef<AbortController | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    generation = useRef(0);
  const hide = useCallback(() => {
    generation.current++;
    controller.current?.abort();
    controller.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setData(null);
    setPending(false);
    setError(null);
  }, []);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden) hide();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', hide);
      controller.current?.abort();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [hide]);
  async function reveal() {
    const ticket = ++generation.current,
      request = new AbortController();
    controller.current?.abort();
    controller.current = request;
    if (timer.current) clearTimeout(timer.current);
    setPending(true);
    setError(null);
    try {
      const result = await loader(request.signal);
      if (
        ticket !== generation.current ||
        request.signal.aborted ||
        document.hidden
      )
        return;
      setData(result);
      timer.current = setTimeout(hide, 5 * 60000);
    } catch (cause) {
      if (!request.signal.aborted && ticket === generation.current)
        setError(cause);
    } finally {
      if (ticket === generation.current) setPending(false);
    }
  }
  return { data, pending, error, hide, reveal };
}
