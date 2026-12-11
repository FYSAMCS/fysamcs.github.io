import { useFocusedQuery } from '../focused-query';
import { useScopedQuery } from './use-scoped-query';

function useUncachedQuery<T>(
  _domain: 'resources',
  _scope: string,
  _params: string,
  load: (signal: AbortSignal) => Promise<T>,
  _cacheable: boolean,
) {
  return { ...useFocusedQuery(load), updating: false };
}

// Expo inlines these flags at build time. A rebuilt client starts with an
// empty in-memory cache.
export const useResourceQuery =
  process.env.EXPO_PUBLIC_RESOURCE_QUERY_V2 === '1'
    ? useUncachedQuery
    : useScopedQuery;
