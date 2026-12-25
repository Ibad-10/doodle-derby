import { useContext, useEffect, useRef } from 'react'
import { CourseWorld } from '../course/setting'
import { valley } from './valley.js'
import './backdrop.css'

// Keep the room light while the race canvas warms up behind it.
export function World({ mood }: { mood?: string }) {
  const world = useContext(CourseWorld)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const resize = new ResizeObserver(() => {
      if (canvas.clientWidth && canvas.clientHeight)
        valley(canvas,canvas.clientWidth,canvas.clientHeight,mood === 'cheer',world)
    })
    resize.observe(canvas)
    return () => resize.disconnect()
  }, [world,mood])
  return <canvas className="round-land" data-world={world} ref={ref} aria-hidden/>
}
