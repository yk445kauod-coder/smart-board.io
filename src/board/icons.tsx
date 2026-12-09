import type { ReactNode, SVGProps } from 'react';

export type IconName =
  | 'select' | 'pen' | 'highlighter' | 'eraser' | 'text' | 'sticky'
  | 'rect' | 'ellipse' | 'triangle' | 'line' | 'arrow' | 'pan'
  | 'undo' | 'redo' | 'zoom-in' | 'zoom-out' | 'fit' | 'trash'
  | 'copy' | 'save' | 'back' | 'download' | 'library' | 'check' | 'cloud-off' | 'sparkles' | 'pdf' | 'live'
  | 'more' | 'palette' | 'shapes' | 'close' | 'atom' | 'svg';

const paths: Record<IconName, ReactNode> = {
  select: <path d="M5 3l14 9-6 1.5L10 20 5 3z" />,
  pen: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z" /></>,
  highlighter: <><path d="M9 11l7-7 4 4-7 7H9v-4z" /><path d="M3 21h8" /></>,
  eraser: <><path d="M7 21h13" /><path d="M3 15l6-6 7 7-6 6H7l-4-4z" /></>,
  text: <><path d="M4 6h16" /><path d="M12 6v13" /><path d="M8 19h8" /></>,
  sticky: <><path d="M4 4h16v10l-6 6H4V4z" /><path d="M20 14h-6v6" /></>,
  rect: <rect x="4" y="5" width="16" height="14" rx="2" />,
  ellipse: <ellipse cx="12" cy="12" rx="8" ry="6" />,
  triangle: <path d="M12 4l8 16H4l8-16z" />,
  line: <path d="M4 20L20 4" />,
  arrow: <><path d="M4 20L20 4" /><path d="M14 4h6v6" /></>,
  pan: <><path d="M12 3v18M3 12h18" /><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></>,
  undo: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 010 12h-3" /></>,
  redo: <><path d="M15 14l5-5-5-5" /><path d="M20 9H10a6 6 0 000 12h3" /></>,
  'zoom-in': <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M11 8v6M8 11h6" /></>,
  'zoom-out': <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M8 11h6" /></>,
  fit: <><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></>,
  trash: <><path d="M3 6h18" /><path d="M8 6V4h8v2M6 6l1 15h10l1-15" /></>,
  copy: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 012-2h8" /></>,
  save: <><path d="M4 4h12l4 4v12H4V4z" /><path d="M8 4v6h8V4M8 20v-6h8v6" /></>,
  back: <><path d="M19 12H5" /><path d="M11 6l-6 6 6 6" /></>,
  download: <><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 21h16" /></>,
  library: <><path d="M4 4h4v16H4zM10 4h4v16h-4zM16 4l4 1-2 15-4-1z" /></>,
  check: <path d="M4 12l5 5L20 6" />,
  'cloud-off': <><path d="M3 3l18 18" /><path d="M7 18a5 5 0 01-1-9.9A6 6 0 0118 9a4 4 0 011 7.9" /></>,
  sparkles: <><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" /><path d="M5 14l.6 1.4L7 16l-1.4.6L5 18l-.6-1.4L3 16l1.4-.6L5 14z" /></>,
  pdf: <><path d="M6 2h8l4 4v16H6z" /><path d="M14 2v5h5" /><path d="M8 13h8M8 17h5" /></>,
  live: <><circle cx="12" cy="12" r="2" /><path d="M8.5 8.5a5 5 0 000 7M15.5 8.5a5 5 0 010 7M5.5 5.5a9 9 0 000 13M18.5 5.5a9 9 0 010 13" /></>,
  more: <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>,
  palette: <><path d="M12 3a9 9 0 100 18h1.5a2.5 2.5 0 000-5H12a2 2 0 010-4h4.5A4.5 4.5 0 0021 7.5C21 5 17 3 12 3z" /><circle cx="7.5" cy="10" r="1" fill="currentColor" /><circle cx="9.5" cy="6.5" r="1" fill="currentColor" /><circle cx="14" cy="6.5" r="1" fill="currentColor" /></>,
  shapes: <><rect x="3" y="3" width="8" height="8" rx="1" /><circle cx="17" cy="17" r="4" /><path d="M3 21l4-8 4 8H3z" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>,
  atom: <><circle cx="12" cy="12" r="1.7" fill="currentColor" /><ellipse cx="12" cy="12" rx="9" ry="3.8" /><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)" /></>,
  svg: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M6 16l3.5-5 2.5 2.5 3-4.5 3 7" /></>,
};

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
