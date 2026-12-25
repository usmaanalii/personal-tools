import { QueryClient } from '@tanstack/react-query'
import { useState } from 'react'

export function useAccountQueryClient() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
            networkMode: 'always',
            gcTime: 0,
          },
        },
      }),
  )

  return client
}
