// The logo mark: a coral rounded square with a terminal prompt (>_).
// Keep it the same as public/favicon.svg, which is the browser-tab icon.
export default function LogoMark({ size = 34, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--coral)" />
      <g fill="none" stroke="var(--on-coral)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 11l6 5-6 5" />
        <path d="M18 22h6" />
      </g>
    </svg>
  )
}
