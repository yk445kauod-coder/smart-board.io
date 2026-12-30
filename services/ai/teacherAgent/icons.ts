/**
 * Built-in vector icons for lesson pages. They are drawn as small SVG files inside the
 * board (no network), in one stroke style: 24 x 24 grid, 2px stroke, round caps.
 * Icons are picked from plain words in the lesson text, so a page about the sun or
 * leaves gets a matching picture without a model call.
 */

export type IconName =
  | 'sun' | 'leaf' | 'water' | 'arrow' | 'atom' | 'flask' | 'book' | 'math'
  | 'globe' | 'bulb' | 'check' | 'star' | 'picture' | 'clock' | 'chat' | 'hourglass';

const BODY: Record<IconName, string> = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  leaf: '<path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14z"/><path d="M5 19l8-8"/>',
  water: '<path d="M12 3s-6 6.8-6 11.5a6 6 0 0 0 12 0C18 9.8 12 3 12 3z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/>',
  arrow: '<path d="M4 12h15"/><path d="M13 6l6 6-6 6"/>',
  atom: '<circle cx="12" cy="12" r="1.8"/><ellipse cx="12" cy="12" rx="9" ry="3.8"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-60 12 12)"/>',
  flask: '<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z"/><path d="M4 5v16"/>',
  math: '<path d="M4 6h16"/><path d="M8 6l-3 13"/><path d="M16 6l3 13"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.4 1 2.5h6c0-1.1.4-1.9 1-2.5A6 6 0 0 0 12 3z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8 6.8 19.5l1-5.8-4.2-4.1 5.8-.8z"/>',
  picture: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="M21 16l-5-5-8 8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  hourglass: '<path d="M7 3h10M7 21h10"/><path d="M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9"/>',
};

/** Words that suggest each icon (Arabic and English, matched as substrings). */
const KEYWORDS: Array<[IconName, RegExp]> = [
  ['sun', /(شمس|حرار|sun|light|solar)/i],
  ['leaf', /(ورق|نبات|ضوئ|أوراق|leaf|leaves|plant|photosynth)/i],
  ['water', /(ماء|مياه|جذور|رطوب|water|rain)/i],
  ['atom', /(ذر|جزيء|جزئ|عنصر|atom|molecul|element)/i],
  ['flask', /(تجرب|مختبر|كيمي|معمل|experiment|lab|chemi)/i],
  ['arrow', /(تفاعل|معادل|ينتج|تحول|→|reaction|arrow|process)/i],
  ['math', /(رياض|عدد|حساب|كسر|معادل|math|number|fraction|equation)/i],
  ['book', /(كتاب|درس|نص|قواعد|lesson|book|reading|grammar)/i],
  ['globe', /(خريط|قار|دول|جغراف|map|globe|continent|geograph)/i],
  ['hourglass', /(تاريخ|history|قديم)/i],
  ['clock', /(وقت|زمن|مراحل|time|timeline)/i],
  ['bulb', /(فكرة|مثال|فكر|idea|example|tip)/i],
  ['chat', /(سؤال|حوار|question|talk)/i],
];

export const ICON_NAMES = Object.keys(BODY) as IconName[];

/** Best icon for a piece of lesson text, or null when no word matches. */
export function iconForText(text: string): IconName | null {
  const hit = KEYWORDS.find(([, re]) => re.test(text));
  return hit ? hit[0] : null;
}

/** Stand-alone SVG markup for one icon in one colour. */
export function iconSvg(name: IconName, color: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${BODY[name]}</svg>`;
}

/** Data address for an icon: it loads with no network and stays crisp at any size. */
export function iconDataUrl(name: IconName, color: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg(name, color))}`;
}
