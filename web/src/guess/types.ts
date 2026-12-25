import type { Stroke } from '../../../shared/protocol'
import type { GuessLevel } from '../../../shared/guess'

export type FixtureDoodle = {
  key: string
  answer: string
  level: GuessLevel
  strokes: Stroke[]
}

export type GuessFixture = {
  license: string
  credit: string
  source: string
  note: string
  doodles: FixtureDoodle[]
}

export type GuessFeedItem = {
  player: string
  text: string
  right?: boolean
  close?: boolean
} | { player: string; emoji: string }

export const stepMs = 4000
