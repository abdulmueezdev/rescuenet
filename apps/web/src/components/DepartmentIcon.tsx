const art = {
  Hospital: <path fill="#fff" d="M21 5h22v16h16v22H43v16H21V43H5V21h16z" />,
  Police: (
    <>
      <path fill="#fff" d="M32 4Q41 12 55 12V29Q55 48 32 60Q9 48 9 29V12Q23 12 32 4Z" />
      <path fill="#ffd731" d="m32 16 5 9 10 2-7 8 1 10-9-5-9 5 1-10-7-8 10-2z" />
    </>
  ),
  Fire: (
    <>
      <path
        fill="#fb4903"
        d="M32 60C8 60 2 36 20 19Q19 28 26 29Q36 17 30 3Q48 9 45 27Q51 25 51 19C63 39 55 60 32 60Z"
      />
      <path fill="#fff" d="M32 60Q16 56 31 34Q32 41 38 43Q40 40 40 37Q49 56 32 60Z" />
    </>
  ),
  Rescue: (
    <>
      <circle cx="32" cy="32" r="27" fill="#fff" />
      <path
        fill="#fb4903"
        d="M21 7Q32 2 43 7L36 23H28ZM7 21Q2 32 7 43L23 36V28ZM57 21Q62 32 57 43L41 36V28ZM21 57Q32 62 43 57L36 41H28Z"
      />
      <circle cx="32" cy="32" r="11" fill="#55db9c" />
    </>
  ),
}

export function DepartmentIcon({ name, size = 60 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="0 0 64 64"
      stroke="black"
      strokeWidth="2.5"
      strokeLinejoin="round"
    >
      {art[name as keyof typeof art]}
    </svg>
  )
}
