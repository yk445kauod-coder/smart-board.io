# SmartBoard AI — Android release

> APK مخصص للاختبار والتوزيع المباشر. ليس منشوراً على Google Play.

## الملفات (1.0.1)
- `smartboard-ai-1.0.1-arm64-v8a.apk` — **الموصى به** لهواتف Android الحديثة
  (Samsung M11 وغيره). موقّع v2/v3، 22,133,000 بايت (21.1 MiB).
- `smartboard-ai-1.0.1-armeabi-v7a.apk` — للأجهزة 32-bit فقط، 20,723,978 بايت
  (19.8 MiB).
- ملف `.sha256` بجوار كل APK يحتوي الهاش فقط.

> لا تثبّت نسختي arm64 وarmv7 فوق بعضهما: لكل منهما نفس `applicationId`
> ونفس `versionCode`. اختر ملفاً واحداً يناسب معمارية الجهاز.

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
4. إن ظهر «التطبيق غير مثبت»: تحقق من المعمارية (`arm64-v8a` لمعظم الأجهزة)،
   ومن أن نسخة سابقة موقّعة بمفتاح مختلف ليست مثبتة. احذف النسخة القديمة أولاً
   إن كان المفتاح تغيّر.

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
https://github.com/yk445kauod-coder/smart-board.io/releases/tag/android-v1.0.1

## التحقق المنفّذ
- `pnpm typecheck` ✅
- `pnpm lint` ✅
- `pnpm test` ✅ 176/176
- `pnpm build` ✅
- CI: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/47669712015 ✅
- `aapt2 dump badging` ✅ package `io.smartboard.ai`، versionCode `1000001`،
  versionName `1.0.1`، targetSdk 37، native-code `arm64-v8a` / `armeabi-v7a`.
- `zipalign -c -P 16 -v 4` ✅ لكلا الملفين.
- `apksigner verify` ✅ v2/v3 داخل CI.
- SHA-256:
  - arm64: `f2ec95d9f710c59448907ada04d2c52cfe871fbb9b8be4cab0c20a78b1a0671c`
  - armv7: `8dea6e6d0011104b0aaefdbe7999ba54f35615f663796652288a7a8ea6ec6daa`
- **غير مختبر على جهاز Android فعلي في هذه الجلسة**؛ الاختبارات أعلاه ثابتة
  (ABIs/Manifest/التوقيع/المحاذاة). يلزم تثبيت الـAPK على Samsung M11 للتأكيد النهائي.

## حدود معروفة
- التطبيق يعرض واجهة الويب المحزومة داخل Tauri WebView، ويحتاج إنترنت للميزات
  السحابية (AI/الحساب/المزامنة)؛ السبورة المحلية تعمل دون إنترنت.
- التوقيع الحالي بمفتاح التطوير/المؤقت إذا لم تُضف أسرار التوقيع؛ أضفها قبل
  توزيع تحديثات حقيقية.
- إذا كان جهازك 32-bit فقط استخدم ملف `armeabi-v7a`؛ لا يوجد APK عالمي في 1.0.1.
