// One icon set for the whole app: 24 px grid, rounded 2 px lines, text colour.
const PATHS = {
  settings: <><path d="M4 7h9m5 0h2M4 17h2m5 0h9" /><circle cx="15.500" cy="7" r="2.500" /><circle cx="8.500" cy="17" r="2.500" /></>,
  train: <><rect x="6" y="3.500" width="12" height="13.500" rx="3" /><path d="M6 11h12M8.500 20.500 10 17m5.500 3.500L14 17" /><path d="M9 14.100h.01m5.980 0h.01" strokeWidth="2.600" /></>,
  pushpin: <path d="M9 3.500h6l-.8 6 3.300 3.500v1.500h-11V13l3.300-3.500zM12 14.500V21" />,
  pin: <><path d="M12 21.5s7-6.4 7-12a7 7 0 1 0-14 0c0 5.6 7 12 7 12z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  pinCheck: <path d="M12 21.5s7-6.4 7-12a7 7 0 1 0-14 0c0 5.6 7 12 7 12zM9 9.7l2.1 2.1L15 7.9" />,
  map: <path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6zM9 4v14m6-12v14" />,
  bus: <><path d="M5 17V6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5V17zM5 11.5h14M7.5 17v2.5m9-2.5v2.5" /><path d="M8.5 14.3h.01m6.98 0h.01" strokeWidth="2.6" /></>,
  book: <path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zm0 0V20" />,
  home: <path d="M3.500 11.500 12 4l8.500 7.500M6 9.500V20h12V9.500M10 20v-5.500h4V20" />,
  work: <><rect x="3.500" y="7.500" width="17" height="12" rx="2" /><path d="M9 7.500V5.500A1.500 1.500 0 0 1 10.500 4h3A1.500 1.500 0 0 1 15 5.500v2M3.500 12.500h17" /></>,
  walk: <><circle cx="13" cy="4.200" r="1.700" /><path d="M9 21l2.300-5.500M11.300 15.500 9.800 12l1-4.500 3 .8 1.200 2.700 2.500 1M10.800 7.500 7.800 9.300 7 12.300M11.300 13l3 2.700 1.200 5.300" /></>,
  directions: <path d="M20.500 3.500 3.500 10.500l7 3 3 7z" />,
  search: <><circle cx="11" cy="11" r="6.500" /><path d="m16 16 4.500 4.500" /></>,
  locate: <><circle cx="12" cy="12" r="6" /><path d="M12 2.500V6m0 12v3.500M2.500 12H6m12 0h3.500" /></>,
  refresh: <path d="M20 5v5h-5M19.500 10A8 8 0 1 0 20 14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="m14.500 5-7 7 7 7" />,
  next: <path d="m9.500 5 7 7-7 7" />,
  down: <path d="m5 9 7 7 7-7" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  check: <path d="m5 12.500 4.500 4.500L19 7.500" />,
  alert: <path d="M12 6.500v7M12 17.500v.01" />,
  star: <path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z" />,
  share: <path d="M12 3.500V15M7.500 8 12 3.500 16.500 8M5 13v5a2.500 2.500 0 0 0 2.500 2.500h9A2.500 2.500 0 0 0 19 18v-5" />,
  umbrella: <path d="M12 3v1.500M3.500 13a8.500 8.500 0 0 1 17 0zM12 13v5.500a2 2 0 0 0 4 0" />,
  bin: <path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10.300 11v5m3.400-5v5" />,
  seat: <path d="M5 4v9h14V4M5 13v7m14-7v7M5 8.500h14" />,
  clock: <><circle cx="12" cy="12" r="8.500" /><path d="M12 7v5.300l3.300 2" /></>,
  people: <><circle cx="9" cy="8" r="3.200" /><path d="M3 19.500c0-3.500 2.700-5.500 6-5.500s6 2 6 5.500M15.500 5a3.200 3.200 0 0 1 0 6M17.500 14.300c2.100.7 3.500 2.500 3.500 5.200" /></>,
  wheelchair: <><circle cx="10" cy="3.800" r="1.500" /><path d="M10 7.500v6.500h5.500l2.500 5.500h2M10 10.500h5M7 11.500a5 5 0 1 0 6.800 6.500" /></>,
  lock: <><rect x="5" y="10.500" width="14" height="10" rx="2.500" /><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3" /></>,
  bell: <path d="M6 16.500V11a6 6 0 1 1 12 0v5.500l1.500 1.500h-15zM10 21h4" />,
  globe: <><circle cx="12" cy="12" r="8.500" /><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17-5-5-5-12 0-17z" /></>,
  flag: <path d="M5.500 21V4.500h12l-2.500 4 2.500 4h-12" />,
  phone: <><rect x="6.500" y="2.500" width="11" height="19" rx="2.500" /><path d="M11 18.500h2" /></>,
  chat: <path d="M4 5.500h16v11h-8.500L7 20.500v-4H4z" />,
  heart: <path d="M12 20S3.500 15 3.500 9a4.500 4.500 0 0 1 8.500-2 4.500 4.500 0 0 1 8.500 2c0 6-8.500 11-8.500 11z" />,
  camera: <><path d="M4 7.500h3.500L9 5h6l1.500 2.500H20v12H4z" /><circle cx="12" cy="13" r="3.500" /></>,
  plane: <path d="M10.500 13.500 3 11.500l1.500-1.500 7 .5 4.800-4.800c1-1 2.700-1.200 3.200-.700s.3 2.200-.7 3.200L14 13l.5 7-1.500 1.500-2-7.500-2.500 2.500V19L7 20.500 6 18l-2.500-1L5 15.500h2.500z" />,
}

export default function Icon({ name, className = 'h-5 w-5', filled = false, strokeWidth = 2 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  )
}
