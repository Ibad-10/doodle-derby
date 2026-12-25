import { useSyncExternalStore } from 'react'

const preference = matchMedia('(prefers-reduced-motion: reduce)')
function subscribe(update: () => void) {
  preference.addEventListener('change',update)
  return () => preference.removeEventListener('change',update)
}
export function useStill() {
  return useSyncExternalStore(subscribe, () => preference.matches)
}
