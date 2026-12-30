import { api } from '@/lib/api';
import type { ApiSuccess } from '@/types/api';

/** What GET /api/health returns in `data`. */
export interface ApiHealth {
  status: string;
  uptime: number;
  timestamp: string;
}

/**
 * Services are the only files that know the backend's URLs. Each function makes
 * one request and returns the `data` part of the answer, already typed.
 */
export async function getApiHealth(): Promise<ApiHealth> {
  const response = await api.get<ApiSuccess<ApiHealth>>('/health');
  return response.data.data;
}
