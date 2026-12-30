import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/index.jsx'

const ORDER = ['peek', 'half', 'full']
const TAP_PX = 6

// A panel over the map that is dragged up and down by its top part, or stepped
// with a tap on the handle. `heights`: pixels for peek, half and full.
// `header` is the part to drag; only `children` scrolls.
export default function BottomSheet({ heights, snap, onSnap, header, children }) {
  const { t } = useI18n()
  const [dragH, setDragH] = useState(null)
  const [held, setHeld] = useState(false)
  const drag = useRef(null)
  const scroller = useRef(null)
  const height = dragH ?? heights[snap]

  const down = (e) => {
    if (e.button) return
    dragged.current = false
    drag.current = { y: e.clientY, h: heights[snap], lastY: e.clientY, lastT: e.timeStamp, speed: 0, moved: false }
    setHeld(true)
  }
  const move = (e) => {
    const d = drag.current
    if (!d) return
    if (!d.moved) {
      if (Math.abs(e.clientY - d.y) < TAP_PX) return
      d.moved = true
      dragged.current = true
    }
    d.speed = (d.lastY - e.clientY) / Math.max(1, e.timeStamp - d.lastT) // px per ms, up is positive
    d.lastY = e.clientY
    d.lastT = e.timeStamp
    setDragH(Math.min(heights.full, Math.max(heights.peek, d.h + d.y - e.clientY)))
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    setHeld(false)
    if (!d?.moved) return
    // A flick carries on in its direction; otherwise settle on the closest stop.
    const aim = (dragH ?? d.h) + d.speed * 180
    const next = ORDER.reduce((a, b) => (Math.abs(heights[b] - aim) < Math.abs(heights[a] - aim) ? b : a))
    setDragH(null)
    if (next !== 'full') scroller.current?.scrollTo(0, 0)
    onSnap(next)
  }
  // Followed on the whole window: a quick mouse leaves the panel's top part.
  const latest = useRef(null)
  latest.current = { move, up }
  useEffect(() => {
    if (!held) return
    const onMove = (e) => latest.current.move(e)
    const onUp = () => latest.current.up()
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [held])

  // A drag that began on the handle can end in a click; that isn't a tap.
  const dragged = useRef(false)
  const step = () => !dragged.current && onSnap(snap === 'full' ? 'half' : ORDER[ORDER.indexOf(snap) + 1])

  return (
    <section
      className={`absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-[1.75rem] bg-white shadow-[0_-8px_30px_-10px_rgb(20_58_41/0.35)] dark:bg-stone-900 ${
        dragH == null ? 'motion-safe:transition-[height] motion-safe:duration-300 motion-safe:ease-out' : ''
      }`}
      style={{ height }}
    >
      <div className="shrink-0 cursor-grab touch-none select-none px-4" onPointerDown={down}>
        <button type="button" onClick={step} aria-label={t(snap === 'full' ? 'near.showMap' : 'near.showList')} className="mx-auto flex h-7 w-24 items-center justify-center">
          <span className="h-1.5 w-12 rounded-full bg-stone-300 dark:bg-stone-700" />
        </button>
        {header}
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
        {children}
      </div>
    </section>
  )
}
