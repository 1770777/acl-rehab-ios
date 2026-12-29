import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function BaseIcon({ size = 20, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconToday(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="4" y="4" width="16" height="16" rx="2.5" />
      <path d="M8.5 12.2l2.3 2.3 4.7-4.8" />
    </BaseIcon>
  );
}

export function IconChart(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 19h16" />
      <path d="M5 15l4.5-4.5 3.5 2.5L19 6.5" />
      <circle cx="9.5" cy="10.5" r="1.2" fill="currentColor" />
      <circle cx="19" cy="6.5" r="1.2" fill="currentColor" />
    </BaseIcon>
  );
}

export function IconPlan(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 6h14" />
      <path d="M5 12h10" />
      <path d="M5 18h14" />
      <circle cx="18" cy="12" r="1.5" fill="currentColor" />
    </BaseIcon>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 7h10" />
      <circle cx="17" cy="7" r="2.2" />
      <path d="M20 17H10" />
      <circle cx="7" cy="17" r="2.2" />
    </BaseIcon>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3.5L21 19H3L12 3.5Z" />
      <path d="M12 9.5v4.2" />
      <circle cx="12" cy="16.5" r="0.8" fill="currentColor" />
    </BaseIcon>
  );
}

export function IconShield(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3l7 3v5.5c0 4.6-2.9 7.8-7 9.5-4.1-1.7-7-4.9-7-9.5V6l7-3Z" />
      <path d="M9.5 12l1.8 1.8 3.6-3.8" />
    </BaseIcon>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 12.5l4.2 4.2L19 7" />
    </BaseIcon>
  );
}

export function IconTimer(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 9.5V13l2.4 1.6" />
      <path d="M9.5 3h5" />
    </BaseIcon>
  );
}

export function IconVolumeOn(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 9.5v5h3.5L13 18V6L8.5 9.5H5Z" />
      <path d="M16.5 9a4.2 4.2 0 0 1 0 6" />
      <path d="M19 6.8a7.4 7.4 0 0 1 0 10.4" />
    </BaseIcon>
  );
}

export function IconVolumeOff(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 9.5v5h3.5L13 18V6L8.5 9.5H5Z" />
      <path d="M16.5 9.5l4 5" />
      <path d="M20.5 9.5l-4 5" />
    </BaseIcon>
  );
}

export function IconChevron(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6 9l6 6 6-6" />
    </BaseIcon>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 4v11" />
      <path d="M8 11.5l4 4 4-4" />
      <path d="M5 19.5h14" />
    </BaseIcon>
  );
}

export function IconCopy(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" />
    </BaseIcon>
  );
}

export function IconClose(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </BaseIcon>
  );
}
