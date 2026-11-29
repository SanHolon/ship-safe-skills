# Build checklist (Capacitor and Xcode)

Adapt paths to the project. These checks are cheap compared to a rejected or broken release.

## Versions

```bash
# Marketing version and build number in the Xcode project
grep -nE "MARKETING_VERSION|CURRENT_PROJECT_VERSION" ios/App/App.xcodeproj/project.pbxproj | sort -u
# Android counterpart
grep -nE "versionCode|versionName" android/app/build.gradle
```
- `CURRENT_PROJECT_VERSION` must be higher than every build ever uploaded, and identical in every target
  (app, widget, extensions), otherwise upload fails or the extension is rejected.
- Build iOS and Android from the same commit. Tag the release only when both come from it.

## Sync and config

```bash
npx cap sync ios
grep -nE "server|url|allowNavigation|cleartext" capacitor.config.ts   # no dev server URL in a release
grep -n "NSAllowsArbitraryLoads" ios/App/App/Info.plist                 # should be absent
/usr/libexec/PlistBuddy -c "Print" ios/App/App/Info.plist | grep -E "UsageDescription|UIBackgroundModes" -A3
```
- No `server.url` pointing at a dev machine in the release config.
- Every purpose string has a feature that triggers it. Every background mode has a visible use.

## Archive

```bash
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release \
  -archivePath ios/build/App.xcarchive archive
/usr/libexec/PlistBuddy -c "Print :ApplicationProperties:CFBundleVersion" ios/build/App.xcarchive/Info.plist
```
- Select the app scheme, not a widget or extension.
- Confirm the archive's `CFBundleVersion` is the one you expect before exporting.

## Launch smoke test

```bash
xcrun simctl list runtimes            # which iOS versions are installed
xcrun simctl list devices available   # pick one iPhone per runtime and one iPad
# install and launch the built .app on each, take a screenshot as proof
xcrun simctl install <udid> <path/to/App.app>
xcrun simctl launch <udid> <bundle.id>
xcrun simctl io <udid> screenshot launch-<ios>-<device>.png
```
- Cover every iOS version from the deployment target up, plus the SDK's version on an iPad.
- If Xcode changed since the last release, also run the TestFlight build on a real device with the newest iOS.
  The simulator does not catch hardware-only failures.

## Before distributing

- Organizer: **Validate App**, then **Distribute**.
- Upload errors are recorded in the archive's `Info.plist` under `Distributions[].uploadEvent.errors`.
- TestFlight on iPhone and iPad: new account via Sign in with Apple, open the store, make one sandbox purchase.

## Client bundle scan

Hybrid apps ship the web bundle inside the binary. Scan it for secrets like the web build:
```bash
grep -rEo "sk_live_[A-Za-z0-9]{8,}|service_role|whsec_[A-Za-z0-9]{8,}" "ios/build/App.xcarchive/Products/Applications/App.app/public" | head
```
