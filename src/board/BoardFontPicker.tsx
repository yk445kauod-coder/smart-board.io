import type { CSSProperties } from 'react';
import { BOARD_FONT_CATEGORIES, BOARD_FONTS, boardFontStack } from '../../shared/board/fonts';

interface Props {
  value?: string;
  onPick: (id: string) => void;
  style?: CSSProperties;
}

/** Font chips grouped by category. Mouse-down is cancelled so the text box keeps focus and does not commit. */
export function BoardFontPicker({ value, onPick, style }: Props) {
  return (
    <div role="toolbar" aria-label="اختيار الخط" dir="rtl" onMouseDown={(event) => event.preventDefault()} className="z-30 flex max-w-[360px] items-center gap-1 overflow-x-auto rounded-lg bg-white/95 p-1 shadow-elev-3" style={style}>
      {BOARD_FONT_CATEGORIES.map((category) => (
        <div key={category.id} className="flex shrink-0 items-center gap-1 ps-1">
          <span className="shrink-0 text-[10px] font-bold text-slate-500">{category.labelAr}</span>
          {BOARD_FONTS.filter((font) => font.category === category.id).map((font) => (
            <button
              key={font.id}
              type="button"
              aria-pressed={value === font.id}
              title={font.name}
              onClick={() => onPick(font.id)}
              style={{ fontFamily: boardFontStack(font.id) }}
              className={`shrink-0 rounded-md px-2 py-1 text-sm ${value === font.id ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-800'}`}
            >
              {font.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
