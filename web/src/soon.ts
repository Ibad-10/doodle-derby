import { lazy, type ComponentType } from 'react'

/** Like lazy(), but a screen fetched ahead with fetchAhead() is there at once. lazy() alone always shows its fallback first, for 0.3 s, even when the code has long arrived. */
export function soon<C extends ComponentType<any>>(load: () => Promise<{ default: C }>) {
  let ready: { default: C } | undefined
  const get = () => load().then((m) => (ready = m))
  // React calls then() itself and reads the answer straight away.
  const screen = lazy(() => (ready ? ({ then: (ok: (m: { default: C }) => void) => ok(ready!) } as Promise<{ default: C }>) : get()))
  return Object.assign(screen, { fetchAhead: () => void get().catch(() => {}) })
}
