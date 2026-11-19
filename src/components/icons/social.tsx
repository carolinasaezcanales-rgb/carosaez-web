import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function InstagramIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function WhatsAppIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden {...props}>
      <path
        strokeLinejoin="round"
        d="M3.6 20.4l1.2-4.3A8.6 8.6 0 1 1 8 19.3l-4.4 1.1Z"
      />
      <path
        fill="currentColor"
        stroke="none"
        d="M9.1 7.7c.2 0 .4 0 .5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c-.1.1-.2.3 0 .5.4.8 1.1 1.6 2 2.2.5.3.9.5 1.2.6.2.1.4 0 .5-.1l.7-.8c.1-.2.3-.2.5-.1l1.6.8c.2.1.3.2.3.4 0 .9-.7 1.8-1.6 1.9-.6.1-1.4.1-3.2-.7-2.3-1-3.8-3.4-3.9-3.5-.1-.2-1-1.3-1-2.5s.6-1.8.9-2c.1-.1.3-.2.5-.2h.4Z"
      />
    </svg>
  );
}

export function TikTokIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden {...props}>
      <path
        strokeLinejoin="round"
        d="M14 3v11.6a3.4 3.4 0 1 1-3.4-3.4M14 3c.4 2.6 2.2 4.4 5 4.6"
      />
    </svg>
  );
}

export function PinterestIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden {...props}>
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" d="M10.6 9.8c.4-1.6 3.6-1.9 4.2.2.5 1.9-1 4.4-2.8 4.2-1.1-.1-1.3-1-1.1-1.8M11.4 11.5 9.8 18.6" />
    </svg>
  );
}
