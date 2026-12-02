export interface AiLimits {
  platform: number;
  org: number;
  user: number;
}

export const DEFAULT_AI_LIMITS: AiLimits = {
  platform: 3000,
  org: 300,
  user: 60,
};

function positive(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function parseAiLimits(values: {
  AI_DAILY_PLATFORM_LIMIT?: string;
  AI_DAILY_ORG_LIMIT?: string;
  AI_DAILY_USER_LIMIT?: string;
}): AiLimits {
  return {
    platform: positive(values.AI_DAILY_PLATFORM_LIMIT, DEFAULT_AI_LIMITS.platform),
    org: positive(values.AI_DAILY_ORG_LIMIT, DEFAULT_AI_LIMITS.org),
    user: positive(values.AI_DAILY_USER_LIMIT, DEFAULT_AI_LIMITS.user),
  };
}
