import { useEffect, useRef, useState } from 'react'
import { callOut } from './game'

type Take = { recorder?: MediaRecorder; stream?: MediaStream; timer?: number; parts: Blob[] }
function stop(take: Take) {
  clearTimeout(take.timer)
  if (take.recorder?.state === 'recording') take.recorder.stop()
  take.stream?.getTracks().forEach((track) => track.stop())
}

export function VoiceNote({ keep }: { keep: (clip?: Blob) => void }) {
  const active = useRef<Take | undefined>(undefined)
  const [clip, setClip] = useState<Blob>()
  const [phase, set] = useState('idle')
  const hint = 'Up to 2 seconds. Only in memory on this device. Never uploaded.'
  useEffect(
    () => () => {
      const take = active.current
      active.current = undefined
      if (take) stop(take)
    },
    [],
  )
  function release() {
    const take = active.current
    if (!take) return
    if (!take.recorder) {
      active.current = undefined
      set('idle')
    }
    stop(take)
  }
  async function begin() {
    if (active.current) return
    const take: Take = { parts: [] }
    active.current = take
    set('asking')
    try {
      const stream = (take.stream = await navigator.mediaDevices.getUserMedia({ audio: true }))
      if (active.current !== take) {
        stop(take)
        return
      }
      const recorder = (take.recorder = new MediaRecorder(stream))
      recorder.ondataavailable = (e) => {
        if (e.data.size) take.parts.push(e.data)
      }
      recorder.onstop = () => {
        if (active.current !== take) return
        active.current = undefined
        stop(take)
        const blob = new Blob(take.parts, { type: recorder.mimeType })
        if (!blob.size) {
          set('empty')
          return
        }
        setClip(blob)
        set('review')
        callOut({ recorded: blob })
      }
      recorder.start()
      set('recording')
      take.timer = window.setTimeout(release, 2000)
    } catch {
      stop(take)
      if (active.current === take) {
        active.current = undefined
        set('denied')
      }
    }
  }
  return (
    <div className="voice-note">
      <strong>Give your racer a voice</strong>
      {clip ? (
        <div>
          <button onClick={() => callOut({ recorded: clip })}>Listen</button>
          {phase === 'kept' ? (
            <b>Kept!</b>
          ) : (
            <button
              onClick={() => {
                keep(clip)
                set('kept')
              }}
            >
              Keep
            </button>
          )}
          <button
            onClick={() => {
              keep()
              setClip(undefined)
              set('idle')
            }}
          >
            Redo
          </button>
        </div>
      ) : (
        <button
          title={hint}
          aria-describedby="voice-hint"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.button === 0) {
              e.currentTarget.setPointerCapture(e.pointerId)
              void begin()
            }
          }}
          onLostPointerCapture={release}
          onPointerUp={release}
          onPointerCancel={release}
          onKeyDown={(e) => {
            if (['Space', 'Enter'].includes(e.code) && !e.repeat) void begin()
          }}
          onKeyUp={(e) => {
            if (['Space', 'Enter'].includes(e.code)) release()
          }}
          onBlur={release}
        >
          {phase === 'recording'
            ? 'Recording...'
            : phase === 'asking'
              ? 'Allow microphone'
              : 'Hold to record'}
        </button>
      )}
      <small id="voice-hint" role="status">
        {phase === 'denied'
          ? 'No microphone? Your racer can use its own sound. '
          : phase === 'empty'
            ? 'Try holding a little longer. '
            : ''}
        {hint}
      </small>
    </div>
  )
}
