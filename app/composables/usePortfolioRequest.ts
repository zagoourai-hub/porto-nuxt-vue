import { demoFetch } from '~/utils/demoClient'

export function usePortfolioRequest() {
  const request = useRequestFetch()
  // useFetch only invokes this transport; raw/create remain on the real server client.
  return useRuntimeConfig().public.demo ? demoFetch as typeof request : request
}
