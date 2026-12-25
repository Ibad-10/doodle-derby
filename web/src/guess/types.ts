import type { Doodle, Stroke } from '../../../shared/protocol'
import type { GuessLevel, Judge } from '../../../shared/guess'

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
}

export type RoundDoodle = Doodle & { level?: GuessLevel }
export type GuessResult = Judge | void
