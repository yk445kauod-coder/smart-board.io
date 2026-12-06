#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"

ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
if [ ! -d "$ANDROID_HOME" ] && [ -d /workspace/android-sdk ]; then
  ANDROID_HOME=/workspace/android-sdk
fi
if [ ! -d "$ANDROID_HOME" ]; then
  echo "Android SDK not found. Set ANDROID_HOME." >&2
  exit 1
fi
export ANDROID_HOME

BUILD_TOOLS="$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -V | tail -1)"
if [ -z "$BUILD_TOOLS" ]; then
  echo "Android build-tools not found under $ANDROID_HOME/build-tools." >&2
  exit 1
fi

if [ -z "${JAVA_HOME:-}" ]; then
  for candidate in /usr/lib/jvm/java-21-openjdk-amd64 /usr/lib/jvm/java-17-openjdk-amd64 "$HOME/.jdks"/*; do
    if [ -x "$candidate/bin/java" ]; then JAVA_HOME="$candidate"; break; fi
  done
fi
if [ -z "${JAVA_HOME:-}" ] || [ ! -x "$JAVA_HOME/bin/java" ]; then
  echo "Java 17+ not found. Set JAVA_HOME." >&2
  exit 1
fi
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
if [ -d "$HOME/.cargo/bin" ]; then
  export PATH="$HOME/.cargo/bin:$PATH"
fi
if [ -z "${NDK_HOME:-}" ]; then
  NDK_HOME="$(find "$ANDROID_HOME/ndk" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -V | tail -1)"
  export NDK_HOME
fi

ZIPALIGN="$BUILD_TOOLS/zipalign"
APKSIGNER="$BUILD_TOOLS/apksigner"
for tool in "$ZIPALIGN" "$APKSIGNER" keytool openssl; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Missing required tool: $tool" >&2; exit 1; }
done

VERSION="$(node -p "require('./src-tauri/tauri.conf.json').version")"
TARGETS="${ANDROID_TARGETS:-aarch64 armv7}"
PNPM="pnpm"
if ! command -v pnpm >/dev/null 2>&1; then PNPM="corepack pnpm"; fi
KEYSTORE_DIR="${SMARTBOARD_ANDROID_KEYSTORE_DIR:-$HOME/.config/smartboard-android}"
KEYSTORE="$KEYSTORE_DIR/smartboard-release.jks"
PASSWORD_FILE="$KEYSTORE_DIR/release-password"
KEY_ALIAS="${SMARTBOARD_ANDROID_KEY_ALIAS:-smartboard}"
OUT_DIR="$ROOT/dist-android"
mkdir -p "$OUT_DIR"

mkdir -p "$KEYSTORE_DIR"
chmod 700 "$KEYSTORE_DIR"
if [ -n "${SMARTBOARD_ANDROID_KEYSTORE_BASE64:-}" ]; then
  printf '%s' "$SMARTBOARD_ANDROID_KEYSTORE_BASE64" | base64 -d > "$KEYSTORE"
  chmod 600 "$KEYSTORE"
  if [ -z "${SMARTBOARD_ANDROID_KEYSTORE_PASSWORD:-}" ]; then
    echo "SMARTBOARD_ANDROID_KEYSTORE_PASSWORD is required with a base64 keystore." >&2
    exit 1
  fi
elif [ ! -f "$KEYSTORE" ]; then
  PASSWORD="$(openssl rand -base64 32 | tr -d '\n')"
  printf '%s\n' "$PASSWORD" > "$PASSWORD_FILE"
  chmod 600 "$PASSWORD_FILE"
  keytool -genkeypair \
    -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass "$PASSWORD" -keypass "$PASSWORD" \
    -dname "CN=SmartBoard AI, OU=Mobile, O=SmartBoard AI, L=Cairo, C=EG"
  echo "Generated Android release key: $KEYSTORE"
  echo "Back up this file and $PASSWORD_FILE. Losing them blocks future updates."
fi

PASSWORD="${SMARTBOARD_ANDROID_KEYSTORE_PASSWORD:-$(cat "$PASSWORD_FILE")}"
KEY_PASSWORD="${SMARTBOARD_ANDROID_KEY_PASSWORD:-$PASSWORD}"

echo "Building SmartBoard AI $VERSION for: $TARGETS"
# shellcheck disable=SC2086
VITE_API_BASE="${VITE_API_BASE:-https://smartboard-ai-api.yk445kauod.workers.dev}" \
  $PNPM tauri android build --apk --split-per-abi --target $TARGETS --ci

mapfile -t UNSIGNED_APKS < <(find "$ROOT/src-tauri/gen/android/app/build/outputs/apk" -path '*/release/*' -name '*-unsigned.apk' -print | sort)
if [ "${#UNSIGNED_APKS[@]}" -eq 0 ]; then
  echo "Release APK not found. Check the Tauri build output." >&2
  exit 1
fi

for UNSIGNED in "${UNSIGNED_APKS[@]}"; do
  case "$(basename "$UNSIGNED")" in
    *arm64*|*aarch64*) ABI="arm64-v8a" ;;
    *armv7*|*armeabi*) ABI="armeabi-v7a" ;;
    *) ABI="universal" ;;
  esac
  BASE_NAME="smartboard-ai-${VERSION}-${ABI}"
  ALIGNED="$OUT_DIR/${BASE_NAME}-aligned.apk"
  OUTPUT="$OUT_DIR/${BASE_NAME}.apk"
  if ! "$ZIPALIGN" -P 16 -p -f 4 "$UNSIGNED" "$ALIGNED"; then
    # Older build-tools lack -P; keep 4 KB alignment as a fallback.
    "$ZIPALIGN" -p -f 4 "$UNSIGNED" "$ALIGNED"
  fi
  SMARTBOARD_ANDROID_STORE_PASS="$PASSWORD" SMARTBOARD_ANDROID_KEY_PASS="$KEY_PASSWORD" "$APKSIGNER" sign \
    --ks "$KEYSTORE" \
    --ks-key-alias "$KEY_ALIAS" \
    --ks-pass env:SMARTBOARD_ANDROID_STORE_PASS \
    --key-pass env:SMARTBOARD_ANDROID_KEY_PASS \
    --out "$OUTPUT" \
    "$ALIGNED"
  rm -f "$ALIGNED"
  "$APKSIGNER" verify --verbose --print-certs "$OUTPUT" | sed -n '1,12p'
  echo "APK: $OUTPUT"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$OUTPUT" | awk '{print $1}' > "$OUTPUT.sha256"
  else
    shasum -a 256 "$OUTPUT" | awk '{print $1}' > "$OUTPUT.sha256"
  fi
  echo "SHA-256: $(cat "$OUTPUT.sha256")"
done
