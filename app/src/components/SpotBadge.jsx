import { COLOURS } from '../colours.js'
import Icon from './Icon.jsx'

const ICONS = { dsa: 'check', community: 'people', open: 'pin' }

// A spot's kind as a coloured circle: its number in the list, or an icon.
export default function SpotBadge({ kind, n, className = 'h-10 w-10' }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-extrabold text-white ${className}`} style={{ backgroundColor: COLOURS[kind] }} aria-hidden="true">
      {n ?? <Icon name={ICONS[kind]} strokeWidth={2.5} />}
    </span>
  )
}
