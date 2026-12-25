import { createContext } from 'react'
import { GROUND, type World } from '../../../shared/worlds'

export const CourseWorld = createContext<World | undefined>(undefined)

export function requestedWorld(value: string | null) {
  return value && Object.hasOwn(GROUND, value) ? value as World : undefined
}
