export function Coach({ speaking, desert }: { speaking: boolean; desert?: boolean }) {
  return (
    <svg
      className={'coach ' + (speaking ? 'talking' : '')}
      aria-label="Coach with a whistle"
      viewBox="0 0 90 90"
    >
      <path d="M5 87Q9 55 44 56T85 87" fill="#1c6959" />
      <path d="M25 58L54 82 65 56" stroke="#ffc456" strokeWidth="3" fill="none" />
      <circle cx="43" cy="39" r="29" fill="#f6bc88" />
      <path d="M17 41Q6 45 11 60Q16 75 32 73L44 83Q77 73 72 44Q56 60 44 48Q31 59 17 41" fill="#fff" />
      {desert ? <>
        <rect x="16" y="3" width="54" height="26" rx="10" fill="#ffda81" />
        <path d="M16 18H70V26H16Z" fill="#ce3441" />
        <ellipse cx="43" cy="28" rx="43" ry="6" fill="#eb9d32" />
      </> : <>
        <path d="M13 29Q12 1 45 3L77 13 63 14 73 29" fill="#ce3441" />
        <circle cx="78" cy="14" r="8" fill="white" />
        <rect x="10" y="21" width="65" height="12" rx="6" fill="#fff" />
      </>}
      {[32, 55].map((x) => (
        <g key={x}>
          <circle cx={x} cy="41" r="10" stroke="#492c24" strokeWidth="2" fill="#fff5dc" />
          <ellipse cx={x + 1} cy="41" rx="3" ry="5" fill="#322f31" />
        </g>
      ))}
      <ellipse cx="44" cy="49" rx="8" ry="6" fill="#ec7954" />
      <g className="whistle">
        <path d="M44 60L69 56V65H44Z" fill="#e29131" />
        <circle cx="68" cy="63" r="10" fill="#ffc449" stroke="#925127" strokeWidth="2" />
        <rect x="65" y="57" width="7" height="4" rx="1" fill="#793e27" />
      </g>
    </svg>
  )
}
