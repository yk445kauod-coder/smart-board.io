/**
 * One error vocabulary shared by the Worker and the browser.
 *
 * The API returns a stable `code`; the UI turns it into Arabic copy. Unknown
 * codes keep the server's human message so a new route never becomes opaque.
 */
export const ERROR_MESSAGES: Record<string, string> = {
  network_unavailable: 'لا يوجد اتصال بالإنترنت. السبورة محفوظة محلياً وسيُعاد المحاولة تلقائياً.',
  request_timeout: 'انتهت مهلة الاتصال. تحقق من الشبكة ثم أعد المحاولة.',
  request_aborted: 'تم إلغاء الطلب.',
  database_unavailable: 'تعذّر الوصول إلى قاعدة البيانات مؤقتاً. السبورة والحفظ المحلي يعملان.',
  storage_unavailable: 'تعذّر الوصول إلى التخزين الآن. حاول بعد قليل.',
  storage_accounting_failed: 'تم رفع الملف لكن تعذّر تحديث حساب التخزين. راجع الإدارة.',
  storage_quota: 'مساحة التخزين ممتلئة. احذف ملفات قديمة أو ارفع الحد.',
  search_unavailable: 'تعذّر البحث في المصادر الآن. يمكنك توليد الدرس بدون بحث.',
  ai_unavailable: 'تعذّر توليد الدرس من المزودين حالياً. السبورة لم تتأثر؛ أعد المحاولة.',
  ai_daily_limit_reached: 'وصلت للحد اليومي للذكاء الاصطناعي. السبورة والحفظ يعملان، ويمكنك المحاولة غداً.',
  ai_disabled: 'الوكيل الذكي متوقف مؤقتاً من إدارة المنصة.',
  ai_quota_unavailable: 'تعذّر التحقق من حصة الذكاء الاصطناعي. حاول بعد قليل.',
  ai_provider_billing: 'مزود CodeCraft يحتاج تفعيل الخطة المجانية أو إضافة رصيد. تم تجاوزه لمزود آخر.',
  rate_limited: 'طلبات كثيرة في وقت قصير. انتظر قليلاً ثم أعد المحاولة.',
  unauthorized: 'انتهت الجلسة. سجّل الدخول من جديد.',
  forbidden: 'ليس لديك صلاحية لهذا الإجراء.',
  platform_admin_required: 'هذا الإجراء متاح لمالك المنصة فقط.',
  already_member: 'هذا البريد عضو في المؤسسة بالفعل.',
  seat_limit: 'وصلت مساحة العمل للحد الأقصى من المقاعد. رقِّ الخطة أو احذف عضواً أولاً.',
  last_owner: 'لا يمكن ترك المؤسسة بدون مالك.',
  invalid_storage_size: 'حجم التخزين غير صالح.',
  storage_accounting: 'تعذّر تحديث حساب التخزين. راجع الإدارة.',
  project_not_found: 'المشروع غير موجود.',
  board_not_found: 'السبورة غير موجودة.',
  not_found: 'العنصر المطلوب غير موجود.',
  validation_error: 'البيانات غير صالحة. راجع الحقول وحاول مرة أخرى.',
  payload_too_large: 'الملف أو الطلب أكبر من الحد المسموح.',
  unsupported_media_type: 'نوع الملف غير مدعوم.',
  conflict: 'لا يمكن تنفيذ الإجراء في حالته الحالية.',
  stream_interrupted: 'انقطع البث قبل اكتمال الدرس. ما تم رسمه محفوظ ويمكنك المتابعة.',
  invalid_response: 'رد الخادم غير مفهوم. حاول مرة أخرى.',
  internal_error: 'حدث خطأ غير متوقع. حاول مرة أخرى.',
  service_unavailable: 'الخدمة غير متاحة مؤقتاً. حاول بعد قليل.',
  gateway_timeout: 'تأخر رد الخادم. حاول مرة أخرى.',
};

const STATUS_CODES: Record<number, string> = {
  400: 'validation_error',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'validation_error',
  429: 'rate_limited',
  500: 'internal_error',
  502: 'service_unavailable',
  503: 'service_unavailable',
  504: 'gateway_timeout',
};

export function isKnownErrorCode(value: unknown): value is string {
  return typeof value === 'string' && Object.hasOwn(ERROR_MESSAGES, value);
}

export function codeForStatus(status: number): string {
  return STATUS_CODES[status] ?? 'internal_error';
}

export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

export function errorMessage(code: string | undefined, detail?: string | null, fallback = 'حدث خطأ غير متوقع. حاول مرة أخرى.'): string {
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  const clean = detail?.trim();
  if (clean && ERROR_MESSAGES[clean]) return ERROR_MESSAGES[clean];
  if (clean && clean !== code && !/^[a-z0-9_]+$/i.test(clean)) return clean;
  return fallback;
}

export function codeFromError(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/** Turns an Error/ApiError into the Arabic copy, falling back to its detail. */
export function messageFromError(error: unknown, fallback: string): string {
  const code = codeFromError(error);
  const detail = error instanceof Error ? error.message : null;
  return errorMessage(code, detail, fallback);
}

const DATABASE_CODES = new Set([
  '53000', // insufficient_resources
  '53300', // too_many_connections
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
]);

const DATABASE_MESSAGE = /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|connection (terminated|closed|refused|timeout)|Neon.*(quota|CU-hours|network)/i;

export function isDatabaseUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = String((error as { code?: unknown }).code ?? '');
  if (DATABASE_CODES.has(code)) return true;
  const status = Number((error as { status?: unknown }).status ?? 0);
  if (status === 402) return true;
  const message = error instanceof Error ? error.message : String((error as { message?: unknown }).message ?? '');
  return DATABASE_MESSAGE.test(message);
}

/** 402 means the Neon quota is exhausted; retrying only burns time. */
export function isTransientDatabaseError(error: unknown): boolean {
  if (Number((error as { status?: unknown })?.status ?? 0) === 402) return false;
  return isDatabaseUnavailable(error);
}
