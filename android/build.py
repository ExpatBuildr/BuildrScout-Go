"""Builds build/buildrscout-go.apk from docs/ and android/, with the SDK command-line tools only (no Gradle).
Usage: python android/build.py [--debug]
The signing key lives outside the repo in ~/.buildrscout-go. Keep it: updates signed with another key cannot
be installed over the app, and uninstalling erases saved research."""
import os, secrets, shutil, subprocess, sys, zipfile
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; A = ROOT / "android"; OUT = ROOT / "build"
VERSION_CODE, VERSION_NAME = "1", "1.0"
SDK = Path(os.environ.get("ANDROID_HOME") or Path(os.environ["LOCALAPPDATA"]) / "Android/Sdk")
BT = SDK / "build-tools/36.0.0"; JAR = SDK / "platforms/android-36/android.jar"
JDK = Path(os.environ["JAVA_HOME"]) / "bin"
run = lambda *a: subprocess.run([str(x) for x in a], check=True)
java = lambda jar, *a: run(JDK / "java", "-cp", BT / "lib" / jar, *a)

shutil.rmtree(OUT, ignore_errors=True); (OUT / "classes").mkdir(parents=True); (OUT / "dex").mkdir()
shutil.copytree(ROOT / "docs", OUT / "assets", ignore=shutil.ignore_patterns(".nojekyll", "sw.js"))
run(BT / "aapt2", "compile", "--dir", A / "res", "-o", OUT / "res.zip")
run(BT / "aapt2", "link", "-I", JAR, "--manifest", A / "AndroidManifest.xml", "-A", OUT / "assets", "--java", OUT / "gen",
    "--min-sdk-version", "29", "--target-sdk-version", "34", "--version-code", VERSION_CODE, "--version-name", VERSION_NAME,
    *(["--debug-mode"] if "--debug" in sys.argv else []), "-o", OUT / "raw.apk", OUT / "res.zip")
run(JDK / "javac", "-nowarn", "-source", "11", "-target", "11", "-Xlint:-options", "-classpath", JAR, "-d", OUT / "classes",
    *(A / "src").rglob("*.java"), *(OUT / "gen").rglob("*.java"))
java("d8.jar", "com.android.tools.r8.D8", "--release", "--min-api", "29", "--lib", JAR, "--output", OUT / "dex", *(OUT / "classes").rglob("*.class"))
with zipfile.ZipFile(OUT / "raw.apk", "a", zipfile.ZIP_DEFLATED) as z: z.write(OUT / "dex/classes.dex", "classes.dex")
run(BT / "zipalign", "-f", "4", OUT / "raw.apk", OUT / "aligned.apk")

keys = Path.home() / ".buildrscout-go"; ks, pw = keys / "release.jks", keys / "password.txt"
if not ks.exists():
    keys.mkdir(exist_ok=True); pw.write_text(secrets.token_urlsafe(24))
    run(JDK / "keytool", "-genkeypair", "-keystore", ks, "-storepass:file", pw, "-alias", "app", "-keyalg", "RSA", "-keysize", "2048", "-validity", "10950", "-dname", "CN=BuildrScout Go")
java("apksigner.jar", "com.android.apksigner.ApkSignerTool", "sign", "--ks", ks, "--ks-pass", f"file:{pw}", "--out", OUT / "buildrscout-go.apk", OUT / "aligned.apk")
print("Built", OUT / "buildrscout-go.apk")
