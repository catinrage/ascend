#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "Building static mobile bundle and syncing Capacitor Android project..."
pnpm mobile:sync

mkdir -p "$HOME/.gradle"

echo "Building Android APK inside ghcr.io/cirruslabs/android-sdk:35..."
docker run --rm \
	-v "$PWD:/workspace" \
	-v "$HOME/.gradle:/root/.gradle" \
	-w /workspace/android \
	ghcr.io/cirruslabs/android-sdk:35 \
	bash -lc "yes | sdkmanager --licenses >/dev/null 2>&1 || true; chmod +x gradlew && ./gradlew assembleRelease --no-daemon"

cp android/app/build/outputs/apk/release/app-release.apk ./ascend.apk
echo ""
echo "Built ./ascend.apk"
echo "Install on a connected Android phone with:"
echo "  adb install -r ascend.apk"
