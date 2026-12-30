import { useQuery } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/constants/queryKeys';
import { getApiHealth } from '@/services/health.service';

/** Asks the backend whether it is up. Used by the temporary home page. */
export function useApiHealth() {
  return useQuery({
    queryKey: QUERY_KEYS.apiHealth,
    queryFn: getApiHealth,
    // A status check should answer quickly, not after several silent retries.
    retry: false,
    staleTime: 0,
  });
}
