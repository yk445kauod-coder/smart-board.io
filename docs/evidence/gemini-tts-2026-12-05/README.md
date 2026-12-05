# Gemini + keyless TTS evidence (2026-12-05)

No secrets are stored here.

## Gemini adapter (live, local Worker adapter)

```
provider= gemini model= gemini-2.5-flash chars= 81
{
  "جملة_عربية": "الكسور تمثل أجزاءً من الكل وتسهل علينا فهم الحصص المتساوية."
}
provider= gemini chunks= 2 chars= 35 json= true
```

## Gemini through the deployed Worker (temporary QA account)

```
status=200 provider=gemini model=gemini-2.5-flash steps=3 title=الكسور الاعتيادية
```

Other providers were temporarily disabled for the QA account, then reset; the QA account
and temporary admin secret were deleted.

## Keyless Arabic TTS (browser, production origin)

```
{ status: 200, state: 'COMPLETED', jobId: true, audioChars: 59159 }
{ duration: 3.7, canPlay: 'probably' }
```

## Gate

```
pnpm verify: EXIT 0
14 passed, 8 skipped (Playwright)
145 unit tests passed
```

Deployments:
- Worker `smartboard-ai-api` version `1d0b2632-d2a8-48b7-9437-f074ebad9f95`
- Pages `bfb8198d.smartboard-eg.pages.dev` → `smartboard-eg.pages.dev`
