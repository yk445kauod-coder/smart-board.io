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
| Android phone | Tauri 2 Android (APK) | 🟡 release APK 18.5MB (unsigned) + test-signed 19MB؛ لم يُختبر على جهاز |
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

المسار المقترح: **Tauri 2 Android** بنفس واجهة الويب، أو Capacitor كبديل إذا فشل
Tauri Android على أجهزة المدرسة. تطبيق واحد بمسارات حسب الدور (طالب/مدرس/سنتر/إدارة)،
لا خمسة تطبيقات منفصلة. بناء APK مباشر مجاني؛ Google Play له رسم تسجيل لمرة واحدة
(ليس صفر ميزانية)، لذلك التوزيع المدرسي المباشر أو MDM أولاً.

### Android build evidence (2026-12-01)

```text
pnpm tauri android build --apk --target aarch64 --ci
→ app-universal-release-unsigned.apk 18.5 MB
apksigner sign (test key) → 19 MB
apksigner verify → v2/v3 true
aapt dump badging → io.smartboard.ai, versionName 1.0.0, minSdk 24, targetSdk 37
```

**ليس جاهزاً للتوزيع:** الـAPK الموقّع استُخدم بمفتاح اختبار في `/tmp` فقط، ولم يُثبّت
على جهاز/محاكي. يلزم keystore إنتاجي في Cloudflare secrets، واختبار جهاز حقيقي،
وتوقيع release موثّق. واجهة الطالب/المدرس/السنتر/الإدارة هي نفس التطبيق بمسارات
حسب الدور؛ لا خمسة APKs منفصلة.
