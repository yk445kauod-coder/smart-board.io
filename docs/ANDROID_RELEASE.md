# SmartBoard AI — Android release

> APK مخصص للاختبار والتوزيع المباشر. ليس منشوراً على Google Play.

## الملفات (1.0.2)
- `smartboard-ai-1.0.2-arm64-v8a.apk` — **الموصى به** لهواتف Android الحديثة
  (Samsung M11 وغيره).
- `smartboard-ai-1.0.2-armeabi-v7a.apk` — للأجهزة 32-bit فقط.
- ملف `.sha256` بجوار كل APK يحتوي الهاش فقط.
- arm64: 22,141,192 بايت (21.1 MiB)، SHA-256
  `1f7a1ca3e384cbabdc7dc4ac5a6032426f61074fe0f1cc67b6dff9e551d23913`.
- armv7: 20,732,170 بايت (19.8 MiB)، SHA-256
  `c21f53ca38e8fff12dfc057ebc18a73dffbb1e13236e38c80e2ace2548f43a7d`.

> لا تثبّت نسختي arm64 وarmv7 فوق بعضهما: لكل منهما نفس `applicationId`
> ونفس `versionCode`. اختر ملفاً واحداً يناسب معمارية الجهاز.

## ما الجديد في 1.0.2
- **المحتوى يُحدَّث من الويب:** `src-tauri/tauri.android.conf.json` يجعل نافذة
  Android تحمّل `https://smartboard-eg.pages.dev`. أي نشر جديد على Cloudflare Pages
  يظهر داخل التطبيق دون بناء APK جديد.
- تحديث الـshell الأصلي فقط (أيقونة، إذن، كود Rust، إصدار WebView) يحتاج APK جديداً.
- **مهم:** الإصدار 1.0.1 المثبت لا يحتوي هذا الإعداد. ثبّت 1.0.2 مرة واحدة؛ بعده
  تصبح تحديثات المحتوى تلقائية. إذا كان مفتاح التوقيع مختلفاً عن 1.0.1، احذف النسخة
  القديمة أولاً ثم ثبّت 1.0.2.

## التوافق
- **minSdk 24** (Android 7.0+) و**targetSdk 37**.
- `arm64-v8a` للهواتف 64-bit (منها Samsung M11)، و`armeabi-v7a` للأجهزة 32-bit.
- أُزيلت `x86`/`x86_64` من الإصدار لتقليل الحجم؛ المحاكي x86 يحتاج بناءً خاصاً.
- WebView مطلوب (متوفر افتراضياً على Android 7+).
- المكتبات الأصلية مرتبطة بـ16 KB (`max-page-size=16384`) ومُحاذاة بـ
  `zipalign -P 16`، لتوافق أجهزة Android 15+ ذات صفحات 16 KB.

## التثبيت
1. نزّل ملف `arm64-v8a` من GitHub Releases (أو `armeabi-v7a` لجهاز 32-bit).
2. اسمح بتثبيت التطبيقات من هذا المصدر (Install unknown apps).
3. افتح الـAPK ثم Install.
4. إن ظهر «التطبيق غير مثبت»: تحقق من المعمارية، أو احذف النسخة القديمة إذا
   كان مفتاح التوقيع مختلفاً.

## البناء من المصدر
```bash
pnpm install
pnpm android:init
ANDROID_TARGETS="aarch64 armv7" pnpm android:release
```
- البناء يحتاج Android SDK/NDK 27 وJava 21 وRust targets: `aarch64-linux-android`
  و`armv7-linux-androideabi`.
- `scripts/android-release.sh` يبني APK منفصلاً لكل ABI (`--split-per-abi`)،
  ثم يحاذي ويوقّع كل ملف. يولد مفتاح توقيع محلياً في
  `~/.config/smartboard-android/` إن لم يوجد. احتفظ به لتحديثات لاحقة.
- في CI مرّر `ANDROID_KEYSTORE_BASE64` و`ANDROID_KEYSTORE_PASSWORD`
  و`ANDROID_KEY_ALIAS` و`ANDROID_KEY_PASSWORD` كـGitHub Secrets. إن لم توجد،
  يُنشأ مفتاح مؤقت للبناء فقط، ولن تُثبّت التحديثات فوقه لاحقاً.
- لا تُرفع `smartboard-release.jks` أو كلمة مروره إلى Git.

## الرابط
https://github.com/yk445kauod-coder/smart-board.io/releases/tag/android-v1.0.2

## التحقق
- `pnpm typecheck` ✅
- `pnpm lint` ✅
- `pnpm test` ✅
- `pnpm build` ✅
- CI: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/47707365101 ✅
- `aapt2 dump badging` للـAPK المنشور: `versionCode=1000002`، `versionName=1.0.2`،
  `minSdk=24`، `targetSdk=37`.
- `assets/tauri.conf.json` داخل APK: `"url":"https://smartboard-eg.pages.dev/"`.
- `zipalign -c -P 16` و`apksigner verify` ناجحان داخل CI.
- **غير مختبر على جهاز Android فعلي في هذه الجلسة**؛ يلزم تثبيت الـAPK على
  Samsung M11 للتأكيد النهائي.

## حدود معروفة
- التطبيق يعرض الموقع المنشور داخل Tauri WebView ويحتاج إنترنت عند الفتح.
- التوقيع الحالي بمفتاح مؤقت إذا لم تُضف أسرار التوقيع؛ أضفها قبل توزيع تحديثات
  حقيقية فوق نسخة قديمة.
- إذا كان جهازك 32-bit فقط استخدم ملف `armeabi-v7a`؛ لا يوجد APK عالمي في 1.0.2.
