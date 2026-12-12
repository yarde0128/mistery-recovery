import type { Partner } from '../data/ghosts'

/** The same seal appears in the contract and on each of its cards. */
export function GhostMark({ id }: { id: Partner | 'solo' }) {
  return (
    <svg viewBox="0 0 160 72" className={`ghost-mark ghost-mark--${id}`} aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <g strokeWidth=".65" opacity=".55">
        <circle cx="80" cy="36" r="32" strokeDasharray="13 2 3 4 21 9" />
        <circle cx="80" cy="36" r="28.5" />
        <path d="M4 36h44m64 0h44M11 33h12m114 6h12M43 36l37-35 37 35-37 35Z" />
        <path d="m28 36 4-4 4 4-4 4Zm96 0 4-4 4 4-4 4Z" fill="currentColor" />
      </g>
      {id === 'hand' && (
        <g transform="rotate(12 80 36)">
          <path fill="currentColor" stroke="none" d="M71 66c1-9-5-13-8-23l-5-11q-1-6 3-4l8 11-4-22q0-6 4-4l7 21-2-25q2-5 5-2l4 26 3-23q3-5 5 0l-1 25 6-16q6-6 5 3l-4 20q-1 7-6 15l1 9-9-4-2-5-1 6Z" />
          <path stroke="#302526" d="m71 32 2 6 4 1 3-6 3 4 3-2 4 3m-17 6q8-8 17-1-8 10-17 1zm6-3q-1 7 4 5l1-5m-6 8 4 3 5-4M65 30l-2 2m9-5 3-1m5-4 2-1m5 5h3" />
          <circle cx="82" cy="44" r="2" fill="#302526" stroke="none" />
        </g>
      )}
      {id === 'rope' && (
        <g strokeWidth="3.8">
          <path d="M57-1C72 11 104 29 101 46s-33 17-28-5c6-21 30-18 28-30s-16-8-22 3C72 28 48 48 66 59c17 9 33-14 19-24C67 19 47 63 90 74" stroke="#11181a" strokeWidth="7" />
          <path d="M57-1C72 11 104 29 101 46s-33 17-28-5c6-21 30-18 28-30s-16-8-22 3C72 28 48 48 66 59c17 9 33-14 19-24C67 19 47 63 90 74" strokeDasharray="3 1.4" />
          <path d="m73 26 14-7m-12 11 15-7m-14 11 15-7" stroke="#182122" strokeWidth="6" />
          <path d="m73 26 14-7m-12 11 15-7m-14 11 15-7" strokeWidth="2.5" />
        </g>
      )}
      {id === 'shadow' && (
        <>
          <path fill="currentColor" stroke="none" d="m45 60 14-28 9-5 7-4 1-5 10 1-2 6 14 6 11 23-10-6-1-6-2 12-3-10-3 17-5-7-1 13-9-13-6 8-1-21-6 17-2-11Z" />
          <path stroke="#171e20" strokeWidth="2" d="m58 38 19-5-12 7 23-4-14 10 13-2m-12-24 12 2" />
          <path d="m63 12 34-3-20 6 15-1m-44 8 12-3m36 3 15-6M53 64l8-5" />
        </>
      )}
      {id === 'solo' && (
        <>
          <path d="M48 36Q80 4 112 36 80 68 48 36Z" strokeWidth="2.5" />
          <circle cx="80" cy="36" r="13" strokeDasharray="3 2" strokeWidth="3" />
          <path d="M80 26q-9 9 0 20 9-11 0-20" fill="currentColor" />
        </>
      )}
    </svg>
  )
}
