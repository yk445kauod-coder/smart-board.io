# SmartBoard AI — Android release

> APK مخصص للاختبار والتوزيع المباشر. ليس منشوراً على Google Play.

## الملف
- `smartboard-ai-1.0.0-universal.apk` — APK موقّع (APK Signature Scheme v2/v3).
- `smartboard-ai-1.0.0-universal.apk.sha256` — تحقق SHA-256.

## التوافق
- **minSdk 24** (Android 7.0+) و**targetSdk 37**.
- ABI داخل نفس الـAPK: `arm64-v8a` (64-bit)، `armeabi-v7a` (32-bit ARM)،
  `x86` (32-bit x86)، `x86_64` (64-bit x86).
- لذلك يعمل على هواتف وأجهزة أندرويد 32-bit و64-bit، وأجهزة x86 اللوحية/المحاكيات.
- WebView مطلوب (متوفر افتراضياً على Android 7+).

## التثبيت
1. نزّل الـAPK من GitHub Releases.
2. اسمح بتثبيت التطبيقات من هذا المصدر (Install unknown apps).
3. افتح الـAPK ثم Install.
4. إن ظهر «التطبيق غير مثبت»: تأكد أن إصدار Android 7+، وأن WebView محدّث.

## البناء من المصدر
```bash
pnpm install
pnpm android:init
ANDROID_TARGETS="aarch64 armv7 i686 x86_64" pnpm android:release
```
- البناء يحتاج Android SDK/NDK 27 وJava 21 وRust targets الأربعة.
- `scripts/android-release.sh` يولّد مفتاح توقيع محلياً في
  `~/.config/smartboard-android/` إن لم يوجد. احتفظ به لتحديثات لاحقة.
- في CI يمكن تمرير `ANDROID_KEYSTORE_BASE64` و`ANDROID_KEYSTORE_PASSWORD`
  و`ANDROID_KEY_ALIAS` كـGitHub Secrets. إن لم توجد، يُنشأ مفتاح مؤقت للبناء فقط.
- لا تُرفع `smartboard-release.jks` أو كلمة مروره إلى Git.

## الرابط
https://github.com/yk445kauod-coder/smart-board.io/releases/tag/android-v1.0.0

## التحقق المنفّذ
- `pnpm typecheck` ✅
- `pnpm lint` ✅
- `pnpm test` ✅ 155/155
- `pnpm build` ✅
- بناء APK محلياً ✅ (أربع ABIs، 78.7MB)
- `apksigner verify` ✅ v2/v3
- CI: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/47575434778 ✅
- حجم الملف: 82,487,802 بايت (79MiB)
- SHA-256: `33b1b21128b30ce398e146274171f12cd6cb7a04bea9b1218f3419efe01565d3`
- `aapt dump badging` ✅ minSdk 24، targetSdk 37، package `io.smartboard.ai`
- **غير مختبر على جهاز Android فعلي في هذه الجلسة**؛ الاختبارات أعلاه ثابتة
  (ABIs/Manifest/التوقيع). يلزم تثبيت الـAPK على هاتف 32-bit و64-bit للتأكيد النهائي.

## حدود معروفة
- التطبيق يعرض واجهة الويب المحزومة داخل Tauri WebView، ويحتاج إنترنت للميزات
  السحابية (AI/الحساب/المزامنة)؛ السبورة المحلية تعمل دون إنترنت.
- APK عالمي كبير (~79MB) لأنه يحوي أربع معماريات. يمكن لاحقاً إنتاج APK لكل ABI
  لتقليل الحجم.
- التوقيع الحالي بمفتاح التطوير/المؤقت إذا لم تُضف أسرار التوقيع؛ أضفها قبل
  توزيع تحديثات حقيقية.
