import { useEffect, useState } from 'react';
import { medicineApi, USE_MOCK } from '../services/api';
import { MEDICINES } from '../services/mockData';

/**
 * Loads the medicine catalogue from the API when API mode is enabled.
 * Demo mode keeps the Phase 1 illustrative catalogue so the UI still works
 * without a backend. Failures fall back to the demo catalogue only in demo mode.
 */
export function useCatalogue({ limit = 100 } = {}) {
  const [medicines, setMedicines] = useState(() => (USE_MOCK ? MEDICINES : []));
  const [loading, setLoading] = useState(!USE_MOCK);

  useEffect(() => {
    if (USE_MOCK) return undefined;
    let active = true;
    setLoading(true);
    medicineApi
      .list(limit)
      .then((items) => {
        if (active) setMedicines(items);
      })
      .catch(() => {
        if (active) setMedicines([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [limit]);

  return { medicines, loading };
}

export default useCatalogue;
