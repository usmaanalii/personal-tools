export type SupabaseConfig = ReturnType<typeof getSupabaseConfig>

export function getSupabaseConfig() {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

  if (!supabaseUrl || !supabasePublishableKey) return undefined

  return { supabaseUrl, supabasePublishableKey }
}
