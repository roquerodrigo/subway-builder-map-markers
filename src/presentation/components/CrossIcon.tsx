import { h } from '@/infrastructure/ui/react';

export interface CrossIconProps {
  size: number;
  strokeWidth?: string;
}

export function CrossIcon({ size, strokeWidth = '2' }: CrossIconProps): JSX.Element {
  return (
    <svg
      fill="none"
      height={size}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      viewBox="0 0 24 24"
      width={size}
    >
      <line
        x1="6"
        x2="18"
        y1="6"
        y2="18"
      />
      <line
        x1="18"
        x2="6"
        y1="6"
        y2="18"
      />
    </svg>
  );
}
