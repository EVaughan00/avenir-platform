# Template Studio iOS

The SwiftUI app for clients: sign in, the schedule with booking and cancelling, offerings with checkout, and the account with the membership, packages and upcoming bookings. It talks only to the API in `docs/api.md`. Staff features and personal links are in the web app; an account connected there is connected here.

## Requirements

- Xcode 26 or later with an iPhone simulator (deployment target iOS 18)
- XcodeGen: `brew install xcodegen`
- For the local stack: Node 22 and the repo's npm dependencies

## Project

`project.yml` is the XcodeGen spec. The generated `TemplateStudio.xcodeproj` is committed, so run `xcodegen generate` after changing `project.yml` or adding files, and commit the result. Swift packages: FirebaseAuth and GoogleSignIn.

| Scheme | Configuration | Environment | Bundle id |
|---|---|---|---|
| `TemplateStudio-Local` | Debug | `Config/Local.xcconfig`: API `http://localhost:8810`, Firebase Auth emulator `127.0.0.1:9619`, project `demo-template-studio`, no `GoogleService-Info.plist` | `com.example.templatestudio` |
| `TemplateStudio-Prod` | Release | `Config/Prod.xcconfig`: the deployed API and the production Firebase project from `Config/Firebase/GoogleService-Info-Prod.plist` (not in git) | `com.example.templatestudio` |

Only the Local build allows plain http to localhost: `Info.plist` is preprocessed, and `Local.xcconfig` defines `LOCAL_ENVIRONMENT`.

## Run on the simulator

Start the local stack from the repository root:

```bash
npm install
npm run emulators   # Firebase Auth emulator on :9619
npm run dev         # API on :8810, with the RepFlow mock
```

Then build and run the app:

```bash
cd apps/ios
xcodegen generate
open TemplateStudio.xcodeproj   # scheme TemplateStudio-Local, an iPhone simulator
```

From the command line:

```bash
xcodebuild -project TemplateStudio.xcodeproj -scheme TemplateStudio-Local \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro' -derivedDataPath build/DerivedData build
xcrun simctl install booted build/DerivedData/Build/Products/Debug-iphonesimulator/TemplateStudio.app
xcrun simctl launch booted com.example.templatestudio
```

Create an account with email and password on the sign-in screen. The first `GET /v1/me` links the account to a RepFlow client. Sign in with Apple and Continue with Google appear in Local but explain that they need the production Firebase project, because the Auth emulator doesn't accept their tokens.

On a device, set `API_BASE_URL` and `FIREBASE_EMULATOR_HOST` to the Mac's LAN IP, and start the API with `HOST=0.0.0.0` (it listens on 127.0.0.1 otherwise). To point at a stack on other ports, put overrides in `Config/Local.override.xcconfig` (gitignored).

## Layout

```
project.yml                 XcodeGen spec: target, Local and Prod schemes, packages
TemplateStudio/
  App/                      App entry, RootView and tabs, AppModel (auth state and /v1/me)
  Core/AppConfiguration     xcconfig values read through Info.plist
  Core/Auth                 Firebase setup (emulator in Local), email, Apple and Google sign-in
  Core/APIClient, Models    The docs/api.md routes with the Firebase ID token, and their types
  Core/Theme                Brand name, tagline and colors from brand.config.json
  Features/                 Sign in, Schedule, Offerings, Account
  Config/                   Local.xcconfig, Prod.xcconfig, Firebase/ (prod plist, not in git)
ci_scripts/                 Xcode Cloud post-clone script
```

## Checkout

Buy calls `POST /v1/checkout` with `returnUrl` set to `com.example.templatestudio://checkout` (the bundle id as a URL scheme) and opens the returned URL in an ephemeral `ASWebAuthenticationSession`. The session closes when the checkout page redirects to that URL. The app then asks for `/v1/me` until the package with the checkout's id is there. Update card opens the provider's card page the same way. Payments never use in-app purchase.

## Production

1. Set `DEVELOPMENT_TEAM` in `project.yml`, then `xcodegen generate`.
2. Register the bundle id with the Sign in with Apple capability. In Firebase Auth, enable the Apple provider (Service ID and key) and the Google provider.
3. Download `GoogleService-Info.plist` for the iOS app from the production Firebase project, save it as `TemplateStudio/Config/Firebase/GoogleService-Info-Prod.plist`, and run `xcodegen generate` so it is in the app's resources.
4. In `Config/Prod.xcconfig`, set `API_BASE_URL` to the deployed API, and copy the plist's `CLIENT_ID` and `REVERSED_CLIENT_ID` into `GOOGLE_CLIENT_ID` and `GOOGLE_REVERSED_CLIENT_ID` to turn on Google sign-in.
5. Add an app icon to `Resources/Assets.xcassets/AppIcon.appiconset` (one 1024×1024 image).

### Xcode Cloud

Create a workflow that archives `TemplateStudio-Prod` and uploads to TestFlight. Add the secret environment variable `GOOGLE_SERVICE_INFO_PROD_BASE64` (`base64 -i TemplateStudio/Config/Firebase/GoogleService-Info-Prod.plist`). `ci_scripts/ci_post_clone.sh` writes the plist and regenerates the project. Xcode Cloud sets the build number; the version is `MARKETING_VERSION` in `project.yml`.
