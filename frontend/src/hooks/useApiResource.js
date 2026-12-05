import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs an async loader and tracks loading / error / data. A `reload` function
 * is returned for retry buttons. The loader receives an AbortSignal so real
 * fetch calls can be cancelled when a screen unmounts.
 */
export default function useApiResource(loader, deps = [], { immediate = true } = {}) {
  const [state, setState] = useState({ data: null, loading: immediate, error: null });
  const mounted = useRef(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async () => {
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: null }));
    try {
      const data = await loaderRef.current({ signal: controller.signal });
      if (mounted.current) setState({ data, loading: false, error: null });
      return data;
    } catch (error) {
      if (mounted.current && error?.name !== 'AbortError') {
        setState({ data: null, loading: false, error });
      }
      return null;
    }
  }, []);

  useEffect(() => {
    if (immediate) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { ...state, reload: run, setData: (data) => setState({ data, loading: false, error: null }) };
}
