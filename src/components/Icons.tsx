import type { SVGProps } from 'react'

function Svg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    />
  )
}

export const MenuIcon = () => (
  <Svg>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
)

export const EditIcon = () => (
  <Svg width="20" height="20">
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
    <path d="M13.5 6.5l4 4" />
  </Svg>
)

export const CheckIcon = () => (
  <Svg width="18" height="18" strokeWidth="3">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
)

export const ChevronIcon = ({ open }: { open: boolean }) => (
  <Svg width="20" height="20" style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
)

export const CloudOffIcon = () => (
  <Svg width="18" height="18">
    <path d="M3 3l18 18" />
    <path d="M8.5 6.3A6 6 0 0 1 17.7 10H18a4 4 0 0 1 2.4 7.2M16 18H7a5 5 0 0 1-2.2-9.5" />
  </Svg>
)
