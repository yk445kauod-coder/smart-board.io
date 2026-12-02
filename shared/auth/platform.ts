export interface PlatformAdminEnv {
  PLATFORM_ADMIN_EMAILS?: string;
  PLATFORM_ADMIN_USER_IDS?: string;
}

function list(value: string | undefined): string[] {
  return (value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
}

/** Platform control is an explicit allow-list, never "any org owner". */
export function isPlatformAdmin(
  user: { id: string; email: string },
  env: PlatformAdminEnv,
): boolean {
  const email = user.email.trim().toLowerCase();
  return list(env.PLATFORM_ADMIN_EMAILS).some((item) => item.toLowerCase() === email)
    || list(env.PLATFORM_ADMIN_USER_IDS).includes(user.id);
}
