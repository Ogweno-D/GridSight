/** Topographic grid mark: contour lines on a forest-green tile with an emerald node. */
export default function LogoMark({size=28}:{size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <rect x="1" y="1" width="30" height="30" rx="8" fill="#15803D"/>
    <g fill="none" stroke="#FAF8F2" strokeWidth="1.4" strokeLinecap="round">
      <path d="M5 11c4-3 7 3 11 0s6-2 11 1"/>
      <path d="M5 16c4-3 7 3 11 0s6-2 11 1"/>
      <path d="M5 21c4-3 7 3 11 0s6-2 11 1"/>
    </g>
    <circle cx="23" cy="9" r="2.2" fill="#10B981"/>
  </svg>
}
