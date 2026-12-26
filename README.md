# BuildrScout Go

A small, Android-first web app (PWA) for researching Dallas–Fort Worth contractors and saving the ones whose websites need work. Standalone: it shares no code or data with BuildrScout.

- Plain HTML, CSS and JavaScript in `docs/`. No build step, backend, login or paid API.
- Companies and notes are stored only in the browser on your device. Use Backup and Export to keep a copy.
- Works offline once opened. Directory and social links open the official websites.

## Run locally

    python -m http.server 8080 --directory docs

Open http://localhost:8080. Installing on a phone needs an HTTPS address, such as GitHub Pages.

## Publish

GitHub repo Settings > Pages > Deploy from a branch > `main`, folder `/docs`.

When you change a file in `docs/`, also bump `VERSION` in `docs/sw.js` so installed phones pick up the update.

## Android app

`android/` wraps the same files in a small APK that works fully offline and has no internet permission.

    python android/build.py
    adb install -r build/buildrscout-go.apk

Needs the Android SDK (platform 36, build-tools 36.0.0) and a JDK (`JAVA_HOME`). Raise `VERSION_CODE` in `android/build.py` for each release. The signing key is created in `~/.buildrscout-go` on first build: back it up, because an update signed with another key will not install over the app. The app and the web version keep separate data; move it with a JSON backup.

## Test

    python tests/test_app.py

Needs Playwright for Python and Chrome. `python tests/make_icons.py` regenerates the icons (needs Pillow).
