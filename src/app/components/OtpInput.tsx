import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';

export const OTP_LENGTH = 6;

export function toOtpDigits(raw: string): string[] {
  const digits = raw.replace(/\D/g, '').slice(0, OTP_LENGTH);
  return Array.from({ length: OTP_LENGTH }, (_, index) => digits[index] ?? '');
}

export function editOtpDigits(
  digits: string[],
  index: number,
  raw: string,
): { digits: string[]; focus: number } {
  const typed = raw.replace(/\D/g, '').slice(0, OTP_LENGTH - index);
  const next = [...digits];
  if (!typed) {
    next[index] = '';
    return { digits: next, focus: index };
  }
  for (let offset = 0; offset < typed.length; offset += 1) {
    next[index + offset] = typed.charAt(offset);
  }
  return { digits: next, focus: Math.min(index + typed.length, OTP_LENGTH - 1) };
}

export function formatOtpCountdown(seconds: number): string {
  return `0:${String(Math.max(0, seconds)).padStart(2, '0')}`;
}

export function extractOtpCode(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length === OTP_LENGTH ? digits : '';
}

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: () => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}

export function OtpInput({ value, onChange, onComplete, disabled = false, invalid = false, autoFocus = false }: OtpInputProps) {
  const [digits, setDigits] = useState(() => toOtpDigits(value));
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const completed = useRef(false);

  useEffect(() => {
    // The parent can reset the code (for example after a resend).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (toOtpDigits(value).join('') !== digits.join('')) setDigits(toOtpDigits(value));
  }, [value, digits]);

  useEffect(() => {
    if (autoFocus) inputs.current[0]?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const isComplete = digits.every(Boolean);
    if (isComplete && !completed.current) {
      completed.current = true;
      onComplete?.();
    } else if (!isComplete) {
      completed.current = false;
    }
  }, [digits, onComplete]);

  const update = (next: string[], focus: number) => {
    setDigits(next);
    onChange(next.join(''));
    window.requestAnimationFrame(() => inputs.current[focus]?.focus());
  };

  const handleChange = (index: number, raw: string) => {
    const result = editOtpDigits(digits, index, raw);
    update(result.digits, result.focus);
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      const next = [...digits];
      next[index - 1] = '';
      update(next, index - 1);
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      inputs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault();
      inputs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const pasted = toOtpDigits(event.clipboardData.getData('text'));
    if (!pasted.some(Boolean)) return;
    event.preventDefault();
    let last = 0;
    pasted.forEach((digit, index) => {
      if (digit) last = index;
    });
    update(pasted, last);
  };

  return (
    <div
      className={`flex items-center gap-2 ${invalid ? 'otp-shake' : ''}`}
      dir="ltr"
      role="group"
      aria-label="رمز التحقق"
      onPaste={handlePaste}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(node) => {
            inputs.current[index] = node;
          }}
          className={`otp-slot h-14 min-w-0 flex-1 rounded-2xl border-2 bg-white text-center font-display text-2xl font-bold text-slate-900 outline-none ${
            digit ? 'otp-slot-filled border-emerald-200 bg-emerald-50/60' : ''
          } ${
            invalid
              ? 'border-rose-300 focus:border-rose-500 focus:ring-4 focus:ring-rose-100'
              : 'border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100'
          } disabled:opacity-60`}
          id={index === 0 ? 'otp-code' : undefined}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`الرقم ${index + 1} من ${OTP_LENGTH}`}
          aria-invalid={invalid || undefined}
          value={digit}
          disabled={disabled}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onFocus={(event) => event.currentTarget.select()}
        />
      ))}
    </div>
  );
}
