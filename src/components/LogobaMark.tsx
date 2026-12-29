/**
 * Crisp geometric Logoba emblem inspired by Burkina Faso's tricolor and golden star.
 */
export function LogobaMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="18" rx="8" fill="#C81E2B" />
      <rect y="18" width="36" height="18" rx="8" fill="#008A3E" />
      <rect y="12" width="36" height="12" fill="#C81E2B" />
      <rect y="18" width="36" height="6" fill="#008A3E" />
      <path
        d="M18 9.2L20.12 15.14L26.42 15.32L21.43 19.16L23.21 25.21L18 21.65L12.79 25.21L14.57 19.16L9.58 15.32L15.88 15.14L18 9.2Z"
        fill="#F2C200"
      />
    </svg>
  );
}
