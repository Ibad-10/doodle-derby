import type { SupabaseClient, User } from '@supabase/supabase-js'

// Accounts are optional. A guest never downloads the Supabase client and never sends it anything.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
export const accounts = !!(url && key)
export type Player = { id: string; name: string }

let client: Promise<SupabaseClient> | undefined
export const connect = () =>
  (client ??= import('@supabase/supabase-js').then((m) => m.createClient(url!, key!)))

let player: Player | undefined
const watchers = new Set<() => void>()
export const currentPlayer = () => player
export function watchPlayer(tell: () => void) {
  watchers.add(tell)
  return () => void watchers.delete(tell)
}
function become(user?: User | null) {
  player = user ? { id: user.id, name: String(user.user_metadata?.nickname || 'Player').slice(0, 20) } : undefined
  watchers.forEach((tell) => tell())
  return player
}

function remembered() {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
  } catch {
    return false
  }
}
let started: Promise<Player | undefined> | undefined
/** Who was signed in when the page opened. Guests resolve at once. */
export function restorePlayer() {
  return (started ??= (async () => {
    if (!accounts || !remembered()) return
    try {
      const { data } = await (await connect()).auth.getSession()
      return become(data.session?.user)
    } catch {
      return
    }
  })())
}

function explain(error: { code?: string; message: string }) {
  switch (error.code) {
    case 'invalid_credentials':
      return 'That email and password do not match.'
    case 'user_already_exists':
    case 'email_exists':
      return 'This email already has an account. Log in instead.'
    case 'weak_password':
      return 'Choose a longer password.'
    case 'email_not_confirmed':
      return 'Open the link in your email first, then log in.'
    case 'email_address_invalid':
    case 'email_address_not_authorized':
      return 'This email address cannot be used. Try another one, or play as a guest.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many tries. Wait a minute, or play as a guest.'
    default:
      return 'Could not reach your account. Try again, or play as a guest.'
  }
}

/** Returns the player, or undefined when the email still has to be confirmed. */
export async function signUp(email: string, password: string, nickname: string) {
  const { data, error } = await (await connect()).auth.signUp({
    email,
    password,
    options: { data: { nickname: nickname.trim().slice(0, 20) }, emailRedirectTo: location.origin },
  })
  if (error) throw Error(explain(error))
  return data.session ? become(data.user) : undefined
}
export async function logIn(email: string, password: string) {
  const { data, error } = await (await connect()).auth.signInWithPassword({ email, password })
  if (error) throw Error(explain(error))
  return become(data.user)
}
export async function logOut() {
  await (await connect()).auth.signOut({ scope: 'local' })
  become()
}
