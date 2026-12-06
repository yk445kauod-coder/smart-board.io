# Release 1.0.2 evidence — 2026-12-06

## Production web

```text
GET https://smartboard-eg.pages.dev/ → 200
bundle /assets/main-BAVpkr32.js
h1 "درسك يبدأ بسبورة واضحة."
Playwright 1440×900 and 390×844 → 0 page errors
```

Screenshots: `landing-desktop.png`, `landing-mobile.png`.

## SMTP + production signup

```text
POST /sign-up/email → 200, emailVerified=false
Neon Auth auto-sent OTP (sendVerificationEmailOnSignUp=true)
mail.tm inbox received "Verify Your Email Address - Smai" from auth@mail.myneon.app
POST /email-otp/verify-email → 200, emailVerified=true
Production UI /signup → /verify?email=… → /app/projects, 0 page errors
```

Screenshot: `prod-verified-mobile.png` (projects route while loading).

## Android 1.0.2

```text
CI run 47707365101 → success
Release https://github.com/yk445kauod-coder/smart-board.io/releases/tag/android-v1.0.2
arm64   22,141,192 B  sha256 1f7a1ca3e384cbabdc7dc4ac5a6032426f61074fe0f1cc67b6dff9e551d23913
armv7   20,732,170 B  sha256 c21f53ca38e8fff12dfc057ebc18a73dffbb1e13236e38c80e2ace2548f43a7d
aapt2: versionCode=1000002 versionName=1.0.2 minSdk=24 targetSdk=37
APK assets/tauri.conf.json: "url":"https://smartboard-eg.pages.dev/"
```

Not tested: installing on a physical Android device; local `apksigner` (no Java).
