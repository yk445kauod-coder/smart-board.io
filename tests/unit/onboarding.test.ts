import { describe, expect, it } from 'vitest';
import { OnboardingInput, splitOnboardingValues } from '../../shared/onboarding/model';

describe('onboarding contract', () => {
  it('trims answers and applies safe defaults', () => {
    const parsed = OnboardingInput.parse({ role: 'teacher', subject: '  رياضيات  ', grades: ' الخامس ', goal: '' });
    expect(parsed).toEqual({ role: 'teacher', subject: 'رياضيات', grades: 'الخامس', goal: '', skipped: false });
  });

  it('rejects an unknown role', () => {
    expect(OnboardingInput.safeParse({ role: 'owner' }).success).toBe(false);
  });

  it('bounds long answers', () => {
    expect(OnboardingInput.safeParse({ role: 'teacher', subject: 'س'.repeat(81) }).success).toBe(false);
  });
});

describe('splitOnboardingValues', () => {
  it('splits Arabic and Latin separators and removes duplicates', () => {
    expect(splitOnboardingValues('الخامس، السادس; الخامس\nالسابع')).toEqual(['الخامس', 'السادس', 'السابع']);
  });

  it('drops empty pieces and caps the result', () => {
    expect(splitOnboardingValues(' , الأول, الثاني, الثالث ', 2)).toEqual(['الأول', 'الثاني']);
  });

  it('normalises repeated whitespace', () => {
    expect(splitOnboardingValues('الصف   الخامس')).toEqual(['الصف الخامس']);
  });
});
