import { useEffect, useState } from 'react'
import { z } from 'zod'
import { useAccountToken } from '../src/app/prototype-layout'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { recitation, rule, type Rule, type Recitation } from './recitations'

const records = z.object({ sessions: recitation.array(), rules: rule.array() })
type Records = z.infer<typeof records>
type Entry = Recitation | Rule

function merge(data: Records, entry: Entry): Records {
  if ('id' in entry)
    return {
      ...data,
      sessions: [entry, ...data.sessions.filter((s) => s.id !== entry.id)],
    }
  return {
    ...data,
    rules: [entry, ...data.rules.filter((r) => r.surah !== entry.surah)],
  }
}

const empty: Records = { sessions: [], rules: [] }

function loadLocal(key: string) {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return records.parse(JSON.parse(raw))
  } catch {
    // Blocked storage should not prevent a recitation.
  }
  return empty
}

type Token = NonNullable<ReturnType<typeof useAccountToken>>

async function request(
  owner: string,
  token: Token,
  signal: AbortSignal,
  table: 'sessions' | 'thresholds',
  entry?: Entry,
  offset = 0,
) {
  const config = getSupabaseConfig()
  if (!config) throw new Error('Missing Supabase configuration')
  const url = new URL(
    `/rest/v1/prototype_hifdh_companion__${table}`,
    config.supabaseUrl,
  )
  if (!entry) {
    url.searchParams.set('user_id', `eq.${owner}`)
    url.searchParams.set(
      'order',
      table === 'sessions' ? 'ended_at.desc,id' : 'surah',
    )
    url.searchParams.set('limit', '100')
    url.searchParams.set('offset', String(offset))
  }
  const response = await fetch(url, {
    signal,
    method: entry ? 'POST' : 'GET',
    body: entry ? JSON.stringify({ ...entry, user_id: owner }) : null,
    headers: {
      authorization: `Bearer ${await token(owner)}`,
      apikey: config.supabasePublishableKey,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
  })
  if (!response.ok) throw new Error('Could not sync recitations')
  return response
}

async function readAll<T>(
  owner: string,
  token: Token,
  signal: AbortSignal,
  table: 'sessions' | 'thresholds',
  schema: z.ZodType<T>,
) {
  const rows: T[] = []
  for (;;) {
    const response = await request(
      owner,
      token,
      signal,
      table,
      undefined,
      rows.length,
    )
    const batch = schema.array().parse(await response.json())
    rows.push(...batch)
    if (batch.length < 100) return rows
  }
}

// Mount under an account key. Guests keep a device history. Signed-in readers
// keep only unacknowledged edits on the device, under their own account ID.
export function useHistory(owner: string | undefined) {
  const token = useAccountToken()
  const key = `hifdh-companion:history:${owner ?? 'guest'}`
  const [pending, setPending] = useState(() => loadLocal(key))
  const [data, setData] = useState(pending)

  const [loadFailed, setLoadFailed] = useState(false)
  const [writeFailed, setWriteFailed] = useState(false)
  const [localFailed, setLocalFailed] = useState(false)
  const [loading, setLoading] = useState(!!owner && !!token)
  const entry = pending.sessions[0] ?? pending.rules[0]

  useEffect(() => {
    function online() {
      setLoadFailed(false)
      setWriteFailed(false)
    }
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [])

  useEffect(() => {
    if (!owner || !token || loadFailed) return
    const controller = new AbortController()
    const { signal } = controller
    setLoading(true)
    Promise.all([
      readAll(owner, token, signal, 'sessions', recitation),
      readAll(owner, token, signal, 'thresholds', rule),
    ])
      .then(([sessions, rules]) => {
        if (signal.aborted) return
        setData((current) => {
          // Preserve saves made during the request.
          const ids = new Set(current.sessions.map((s) => s.id))
          const custom = new Set(current.rules.map((r) => r.surah))
          return {
            sessions: [
              ...current.sessions,
              ...sessions.filter((s) => !ids.has(s.id)),
            ],
            rules: [
              ...current.rules,
              ...rules.filter((r) => !custom.has(r.surah)),
            ],
          }
        })
        setLoadFailed(false)
      })
      .catch(() => {
        if (!signal.aborted) setLoadFailed(true)
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [owner, token, loadFailed])

  useEffect(() => {
    try {
      if (entry) localStorage.setItem(key, JSON.stringify(pending))
      else localStorage.removeItem(key)
      setLocalFailed(false)
    } catch {
      setLocalFailed(!!entry)
    }
  }, [key, entry, pending])

  // Finish an in-flight upsert before sending a correction to the same row.
  const [sending, setSending] = useState<Entry>()
  useEffect(() => {
    if (!sending && owner && token && !writeFailed && entry) setSending(entry)
  }, [owner, token, writeFailed, entry, sending])

  useEffect(() => {
    if (!owner || !token || !sending) return
    const controller = new AbortController()
    const { signal } = controller
    request(
      owner,
      token,
      signal,
      'id' in sending ? 'sessions' : 'thresholds',
      sending,
    )
      .then(() => {
        if (signal.aborted) return
        setSending(undefined)
        setPending((p) => ({
          sessions: p.sessions.filter((s) => s !== sending),
          rules: p.rules.filter((r) => r !== sending),
        }))
      })
      .catch(() => {
        if (!signal.aborted) {
          setWriteFailed(true)
          setSending(undefined)
        }
      })
    return () => controller.abort()
  }, [owner, token, sending])

  function save(entry: Entry) {
    setData((current) => merge(current, entry))
    setPending((current) => merge(current, entry))
  }

  return {
    ...data,
    save,
    loading,
    warning: localFailed
      ? 'Device storage unavailable. Keep this tab open.'
      : (owner && !token) || writeFailed || loadFailed
        ? 'History has not fully synced.'
        : undefined,
    retry: () => {
      setLoadFailed(false)
      setWriteFailed(false)
    },
  }
}
