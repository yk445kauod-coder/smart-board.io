import { z } from 'zod';

export const ONBOARDING_ROLES = ['teacher', 'center', 'student'] as const;
export type OnboardingRole = (typeof ONBOARDING_ROLES)[number];

export const OnboardingInput = z.object({
  role: z.enum(ONBOARDING_ROLES),
  subject: z.string().trim().max(80).default(''),
  grades: z.string().trim().max(120).default(''),
  goal: z.string().trim().max(600).default(''),
  skipped: z.boolean().default(false),
});

export type OnboardingInput = z.infer<typeof OnboardingInput>;

export interface OrgOnboardingProfile {
  orgId: string;
  role: OnboardingRole;
  subject: string;
  grades: string;
  goal: string;
  skipped: boolean;
  completedAt: string | null;
  updatedAt: string;
}

export interface OrgOnboardingRecord {
  id: string;
  name: string;
}

export interface OrgOnboarding {
  profile: OrgOnboardingProfile | null;
  classes: OrgOnboardingRecord[];
  subjects: OrgOnboardingRecord[];
}

const SEPARATOR = /[,،;؛\n]+/;

/** Turns a free-text grades field into bounded, de-duplicated class names. */
export function splitOnboardingValues(value: string, maxItems = 12): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of value.split(SEPARATOR)) {
    const name = part.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!name) continue;
    const key = name.toLocaleLowerCase('ar');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
    if (result.length >= maxItems) break;
  }
  return result;
}
