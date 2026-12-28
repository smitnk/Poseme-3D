#!/usr/bin/env bash
# Standalone Studio variant: equivalent local Android SDK path for offline builds.
# Requires JDK 17, Android platform 35, build-tools 34.0.0+, curl, unzip and zip.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:?set ANDROID_HOME}"
tools="$sdk/build-tools/${BUILD_TOOLS:-34.0.0}"
android="${ANDROID_JAR:-$sdk/platforms/android-35/android.jar}"
out="${STUDIO_BUILD:-$PWD/app/build/direct}"
mkdir -p "$out"
out=$(cd "$out"; pwd)
mkdir -p "$out/classes" "$out/dex"
get_aar() {
  local file="$out/$1.aar"
  if ! test -f "$file"; then
    curl -fLsS "https://dl.google.com/dl/android/maven2/androidx/$1/$1/$2/$1-$2.aar" -o "$file"
  fi
  echo "$3  $file" | sha256sum -c -
  unzip -p "$file" classes.jar > "$out/$1.jar"
}
get_aar webkit 1.11.0 4801af58afed7f7f88f5a0216d3f8cafb00473475eba44974e48f957179dd110
get_aar core 1.13.1 2c27de199535675005553066597a4b20fa1eea7c228ab4ef6b32b5fe39ca1f59
# WebViewAssetLoader's only non-annotation AndroidX Core class dependency is Pair.
(cd "$out"; unzip -oq core.jar androidx/core/util/Pair.class 'androidx/core/util/ObjectsCompat*.class'; jar cf pair.jar androidx/core/util/*.class)
sed -e 's/<manifest /<manifest package="com.smitnk.poseme.studio40" /' -e 's/\${appTitle}/Poseme Studio 4.0/' -e 's/android:name="\.MainActivity"/android:name="com.smitnk.poseme.MainActivity"/' app/src/main/AndroidManifest.xml > "$out/AndroidManifest.xml"
"$tools/aapt2" compile --dir app/src/main/res -o "$out/res.zip"
"$tools/aapt2" link -o "$out/unsigned.apk" -I "$android" --manifest "$out/AndroidManifest.xml" \
  --min-sdk-version 24 --target-sdk-version 35 --version-code 22 --version-name 4.0 \
  -A app/src/main/assets -0 glb "$out/res.zip"
javac --release 17 -encoding UTF-8 -classpath "$android:$out/webkit.jar:$out/pair.jar" -d "$out/classes" app/src/main/java/com/smitnk/poseme/*.java
jar cf "$out/poseme.jar" -C "$out/classes" .
"$tools/d8" --min-api 24 --release --lib "$android" --output "$out/dex" "$out/poseme.jar" "$out/webkit.jar" "$out/pair.jar"
(cd "$out/dex"; zip -q -0 ../unsigned.apk classes.dex)
"$tools/zipalign" -f 4 "$out/unsigned.apk" "$out/aligned.apk"
APKSIGNER="$tools/apksigner" bash tools/sign40.sh "$out/aligned.apk" "$out/Poseme-Studio-4.0.apk"
