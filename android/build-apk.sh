#!/data/data/ai.antigem/files/usr/bin/bash
set -e

PROJ="$(cd "$(dirname "$0")" && pwd)"
SDK="$HOME/.android-sdk/platforms/android-34"
BUILD="$PROJ/build-manual"
KSTD="$PREFIX/opt/kotlin/lib/kotlin-stdlib.jar"
SRC="$PROJ/app/src/main/java/com/chakma/ocr"
OUT="$PROJ/ChakmaOCR-debug.apk"

echo "==> clean"
rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex" "$BUILD/gen"

echo "==> manifest"
sed 's|<manifest xmlns:android="http://schemas.android.com/apk/res/android">|<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.chakma.ocr">|' \
    "$PROJ/app/src/main/AndroidManifest.xml" > "$BUILD/AndroidManifest.xml"

echo "==> compile resources"
aapt2 compile --dir "$PROJ/app/src/main/res" -o "$BUILD/res.zip"

echo "==> link resources + assets + generate R.java"
aapt2 link -o "$BUILD/base.apk" \
    -I "$SDK/android.jar" \
    --manifest "$BUILD/AndroidManifest.xml" \
    --java "$BUILD/gen" \
    -A "$PROJ/app/src/main/assets" \
    -R "$BUILD/res.zip" --auto-add-overlay \
    --min-sdk-version 24 --target-sdk-version 34 \
    --version-code 1 --version-name 1.0

echo "==> compile R.java"
javac -source 1.8 -target 1.8 -classpath "$SDK/android.jar" -d "$BUILD/classes" "$BUILD/gen/com/chakma/ocr/R.java"

echo "==> compile kotlin"
kotlinc -classpath "$SDK/android.jar:$BUILD/classes" -d "$BUILD/classes" "$SRC"/*.kt

echo "==> dex"
jar cf "$BUILD/classes.jar" -C "$BUILD/classes" .
JAVA_TOOL_OPTIONS="-Xmx1100m -XX:+UseSerialGC" \
    d8 --release --lib "$SDK/android.jar" --min-api 24 --thread-count 2 \
    --output "$BUILD/dex" "$BUILD/classes.jar" "$KSTD"

echo "==> package classes.dex"
cd "$BUILD"
zip -j base.apk dex/classes.dex >/dev/null

echo "==> keystore"
if [ ! -f "$PROJ/debug.keystore" ]; then
    keytool -genkeypair -keystore "$PROJ/debug.keystore" \
        -alias androiddebugkey -storepass android -keypass android \
        -dname "CN=ChakmaOCR,O=ChakmaTools,C=BD" \
        -keyalg RSA -keysize 2048 -validity 10000 -noprompt
fi

echo "==> sign"
apksigner sign --ks "$PROJ/debug.keystore" \
    --ks-pass pass:android --key-pass pass:android \
    --out "$OUT" "$BUILD/base.apk"

echo "==> verify"
apksigner verify --print-certs "$OUT"
ls -lh "$OUT"
echo "DONE: $OUT"
