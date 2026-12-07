import { describe, expect, it } from 'vitest';
import { editOtpDigits, extractOtpCode, formatOtpCountdown, toOtpDigits } from '../../src/app/components/OtpInput';

describe('OTP input helpers', () => {
  it('keeps only digits and pads to six slots', () => {
    expect(toOtpDigits('12a34')).toEqual(['1', '2', '3', '4', '', '']);
    expect(toOtpDigits('12345678')).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(toOtpDigits('')).toEqual(['', '', '', '', '', '']);
  });

  it('types one digit and advances focus', () => {
    const result = editOtpDigits(['1', '2', '', '', '', ''], 2, '3');
    expect(result.digits).toEqual(['1', '2', '3', '', '', '']);
    expect(result.focus).toBe(3);
  });

  it('fills multiple pasted digits from the current slot', () => {
    const result = editOtpDigits(['1', '2', '', '', '', ''], 2, '3 4-5 6');
    expect(result.digits).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(result.focus).toBe(5);
  });

  it('clears the current slot and keeps focus there', () => {
    const result = editOtpDigits(['1', '2', '3', '', '', ''], 1, '');
    expect(result.digits).toEqual(['1', '', '3', '', '', '']);
    expect(result.focus).toBe(1);
  });

  it('extracts only an exact six-digit code', () => {
    expect(extractOtpCode('رمزك 123 456')).toBe('123456');
    expect(extractOtpCode('12345')).toBe('');
    expect(extractOtpCode('1234567')).toBe('');
  });

  it('formats the resend countdown', () => {
    expect(formatOtpCountdown(30)).toBe('0:30');
    expect(formatOtpCountdown(5)).toBe('0:05');
    expect(formatOtpCountdown(-1)).toBe('0:00');
  });
});
