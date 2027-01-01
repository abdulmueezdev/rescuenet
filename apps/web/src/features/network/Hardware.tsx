import type { Device } from '../../lib/api'

export function Hardware({ type, color }: { type: Device['type']; color: string }) {
  return (
    <g stroke="black" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" fill={color}>
      {type === 'Router' ? (
        <>
          <path d="M-32 -10v21a32 12 0 0 0 64 0v-21" />
          <ellipse rx="32" ry="13" cy="-10" fill="white" />
          <path
            d="M-20 -10h12m-9 -3 -4 3 4 3m37 -3h-12m9 -3 4 3 -4 3M0 -19v6m-4 -2 4 3 4 -3M0 -1v-6m-4 2 4 -3 4 3"
            fill="none"
          />
          <path d="M-24 9l2 1m4 1 2 1m27 0 12 -3" strokeWidth="3" />
        </>
      ) : type === 'Switch' ? (
        <>
          <path d="M-35 -7h56v22h-56zM21 -7l14 -10V5L21 15Z" />
          <path d="M-35 -7l14 -10h56L21 -7Z" fill="white" />
          {[-30, -20, -10, 0, 10].map((x) => (
            <rect key={x} x={x} y="0" width="6" height="7" fill="#141414" />
          ))}
        </>
      ) : type === 'Pc' ? (
        <>
          <rect x="-25" y="-24" width="50" height="37" rx="4" fill="white" />
          <path d="M-20 -19h40V6h-40zM-5 13v6h-10v4h30v-4H5v-6" />
          <path d="m-13 -6 5 4 -5 4M-3 2h7" fill="none" />
        </>
      ) : type === 'Server' ? (
        <>
          <path d="M-21 -20h32v46h-32zM11 -20l10 -7v45l-10 8Z" />
          <path d="M-21 -20l10 -7h32l-10 7Z" fill="white" />
          {[-13, -1, 11].map((y) => (
            <g key={y}>
              <rect x="-17" y={y} width="24" height="8" rx="2" fill="white" />
              <path d={`M-12 ${y + 4}h2`} />
            </g>
          ))}
        </>
      ) : (
        <>
          <rect x="-26" y="-12" width="52" height="24" rx="6" />
          {[-16, 0, 16].map((x) => (
            <circle key={x} cx={x} r="5" fill="white" />
          ))}
        </>
      )}
    </g>
  )
}
