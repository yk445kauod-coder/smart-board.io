# PLATFORMS — Desktop, Linux, webOS, ROS 2 and MCP

آخر تحديث: 2026-12-01. هذا الملف يحدد ما هو منفّذ، وما هو مقفول على قرار، ولا يعد
بميزة غير مختبرة.

## الحالة

| الهدف | المسار | الحالة |
|---|---|---|
| Linux desktop | Tauri 2 + WebKitGTK | ✅ بناء `.deb` و`.rpm` و`.AppImage`؛ تشغيل تحت Xvfb |
| Windows desktop | Tauri 2 + WebView2 | ⏳ لم يُبنَ بعد؛ يحتاج runner Windows |
| macOS desktop | Tauri 2 + WKWebView | ⏳ يحتاج Apple Developer للتوقيع/notarization |
| Web / PWA | Vite الحالي | ✅ موجود |
| LG webOS TV | حزمة web app (`ares-package`) | ❓ يحتاج تحديد المنصة |
| webOS OSE | Chromium web app | ❓ يحتاج تحديد العتاد |
| ROS 2 | `ros2/` bridge | ❓ يحتاج distro والعتاد |
| Android phone | Tauri 2 Android (APK مباشر) | 🟡 Release `android-v1.0.0`: APK موقّع 79MiB (arm64/armv7/x86/x86_64)؛ لم يُثبّت على جهاز/محاكي بعد |
| MCP | سيرفر TypeScript | ❌ لم يبدأ |

## Tauri — القرار والقيود

- **Tauri 2** يلف نفس React/Vite build؛ لا نعيد كتابة الواجهة.
- Linux يحتاج `libwebkit2gtk-4.1`؛ الأجهزة القديمة قد تحتاج توزيعة أحدث أو حزمة WebKit.
- Windows يحتاج WebView2 (مثبت افتراضياً في Windows 10/11 الحديث).
- macOS يحتاج Apple Developer ($99/سنة) للـnotarization؛ بدونها يظهر Gatekeeper.
- Windows بدون شهادة توقيع يظهر SmartScreen. هذا مقبول للتطوير فقط، وليس لتوزيع المدارس.
- **لا ندعي «أخف 10×»**. القياس الفعلي مرفق أدناه.

## القياس الفعلي (Linux x86_64، 2026-12-01)

```text
binary (stripped, lto)   3.5 MB
.deb                     14.15 MiB
.rpm                     14.16 MiB
.AppImage                115.00 MiB (يحزم WebKit/GStreamer)
RSS: main 175 MB + WebKit network 84 MB + Web process 352 MB ≈ 611 MB
```

الذاكرة ليست أخف 10× من Electron؛ الحجم على القرص هو المكسب الأساسي. يجب قياس
Windows/macOS على أجهزة حقيقية قبل أي رقم تسويقي.

## أوامر

```bash
pnpm desktop:dev      # Tauri dev + Vite
pnpm desktop:build    # Linux bundles (VITE_API_BASE production)
```

## شروط التوزيع

1. Linux: `.deb`/`.rpm` للمدارس، AppImage للاختبار.
2. Windows/macOS: لا توزيع إنتاجي بدون توقيع/notarization.
3. webOS: لا Tauri؛ حزمة web app من `dist` مع `ares-package` بعد تحديد المنصة.
4. ROS 2: جسر منفصل؛ لا نضع ROS داخل الـ Worker.
5. MCP: سيرفر مستقل، أدوات محدودة، auth وaudit، ولا مفاتيح في الواجهة.

## المفتوح

- **WebOS**: LG TV أم ChromeOS/PWA أم webOS OSE؟
- **ROS**: ROS 2 Humble/Jazzy؟ محاكاة أم روبوت؟ أي حساسات/أوامر؟
- **MCP**: محلي stdio فقط أم HTTP للمدارس؟
- **التوقيع**: هل توجد ميزانية لشهادة Windows وApple Developer؟

## Android — لماذا لا نستخدم APK Studio

`vaibhavpandeyvpz/apkstudio` هو **IDE لفك وتعديل APK موجود** (smali/jadx/apktool)،
ورخصته LGPL-3.0. ليس أداة بناء لتطبيق React/Vite، ولا ينتج حزمة من كودنا، ولا يصلح
لـCI. استخدامه كان سيعني إعادة تغليف APK جاهز وتعديل smali يدوياً — هش وغير قابل للتدقيق.
لذلك **لن نستخدمه** لبناء نسخة الهاتف.

## Android — التوزيع المباشر (بدون Google Play)

**القرار:** تطبيق Android واحد مبني بـ Tauri 2 من نفس واجهة React/Vite، يوزّع كـAPK
مباشر أو عبر MDM المدرسة. لا Google Play: رسوم التسجيل ليست صفر ميزانية، والمراجعة
تضيف تأخيراً لا يحتاجه التوزيع المدرسي. لا نستخدم APK Studio.

- الحزمة: `io.smartboard.ai`، `versionName 1.0.0`، `versionCode 1000000`، minSdk 24، targetSdk 37.
- المعماريات: `arm64-v8a` + `armeabi-v7a` + `x86` + `x86_64` في APK عالمي واحد (79MiB) ليعمل على أجهزة
  المدرسة الحديثة والقديمة. البناء بـ`aarch64` وحده كان 18.5MB لكنه يستبعد أجهزة 32-bit.
- التوقيع: APK Signature Scheme v2 + v3. مفتاح التوقيع **خارج الريبو** في
  `~/.config/smartboard-android/smartboard-release.jks` (أو `SMARTBOARD_ANDROID_KEYSTORE_DIR`)،
  وكلمة المرور في ملف `release-password` بجواره بصلاحية 600. **يجب نسخ احتياطي للملفين**؛
  فقدانهما يمنع إصدار تحديثات لنفس التطبيق.
- لا مفاتيح أو كلمات مرور في Git. `.gitignore` يمنع `*.jks` و`*.keystore` و`dist-android/`.

### بناء نسخة موقّعة

```bash
# المتطلبات: JDK 17+، Android SDK + NDK، Rust + targets:
# rustup target add aarch64-linux-android armv7-linux-androideabi
pnpm android:release
# → dist-android/smartboard-ai-1.0.0-universal.apk
adb install -r dist-android/smartboard-ai-1.0.0-universal.apk
```

السكربت يكتشف `ANDROID_HOME`/`NDK_HOME`/`JAVA_HOME` تلقائياً، يبني، يحاذي بـ`zipalign`،
يوقّع بـ`apksigner`، ثم يطبع شهادة التوقيع وSHA-256. أول تشغيل ينشئ مفتاح الإصدار
إذا لم يكن موجوداً.

### واجهة الهاتف

- شريط سفلي ثابت بثمانية أزرار: تحديد، قلم، هايلايتر، ممحاة، نص، ملاحظة، اللون، المزيد.
- الأزرار الثانوية (أشكال، تراجع/إعادة، نسخ/حذف، PDF Lab، المدرس الذكي، Live،
  تكبير/تصغير/ملاءمة، تنزيل صورة، المكتبة) داخل bottom sheets، وليست مخفية.
- شريط علوي مضغوط: رجوع، عنوان السبورة، حالة الحفظ/مباشر، خيارات.
- `env(safe-area-inset-bottom)` للأجهزة ذات شريط الإيماءات، ولا overflow أفقي من 320px.
- اختبارات: `tests/e2e/mobile-board.spec.ts` (390px، لمس) و`responsive.spec.ts`
  (320/390/768/1440) — 5 اختبارات ناجحة في 2026-12-02.
- لقطة: `docs/assets/mobile-board.png` (390×844، Chromium headless).

### التحديثات

1. ارفع `version` في `src-tauri/tauri.conf.json` (مثلاً `1.0.1`)؛ Tauri يشتق `versionCode` منه.
2. أعد `pnpm android:release` بنفس مفتاح التوقيع.
3. ثبّت فوق النسخة القديمة: `adb install -r ...` أو وزّع الملف الجديد.
4. Android يرفض التحديث إذا كان `versionCode` أقل أو المفتاح مختلف.

### دليل البناء (2026-12-02)

```text
pnpm android:release
→ Building SmartBoard AI 1.0.0 for: aarch64 armv7
→ app-universal-release-unsigned.apk
→ zipalign + apksigner
→ Verified using v2 scheme: true
→ Verified using v3 scheme: true
→ Signer #1 certificate DN: CN=SmartBoard AI, OU=Mobile, O=SmartBoard AI, L=Cairo, C=EG
→ APK: dist-android/smartboard-ai-1.0.0-universal.apk (79MiB)
→ SHA-256: 33b1b21128b30ce398e146274171f12cd6cb7a04bea9b1218f3419efe01565d3
aapt2 dump badging → package io.smartboard.ai, versionCode 1000000, versionName 1.0.0
apkanalyzer → minSdk 24, targetSdk 37, native-code arm64-v8a armeabi-v7a
```

**ليس جاهزاً للإنتاج بعد:** لم يُثبّت الـAPK على جهاز/محاكي Android حقيقي، ولم يُختبر
قلم/لمس فعلي، ولا تحديث فوق نسخة قديمة. هذه اختبارات جهاز مطلوبة قبل بوابة الإطلاق.
واجهة الطالب/المدرس/السنتر/الإدارة هي نفس التطبيق بمسارات حسب الدور؛ لا خمسة APKs منفصلة.
