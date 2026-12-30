# Template Studio Android

The Android app for clients, in Kotlin and Jetpack Compose with a Material 3 theme built from `brand.config.json`. It talks only to the API in `docs/api.md`. Staff features and personal links are on the web app; an account connected there is connected here.

## Requirements

- JDK 21
- Android SDK with platform 37 (compile and target SDK 37, min SDK 26)
- Gradle comes from the wrapper (Gradle 9.9, AGP 9.5, Kotlin 2.4)

## Run on the Android emulator

Start the local stack from the repository root (API on port 8810, Firebase emulators with the Auth emulator on 9619, project `demo-template-studio`), then:

```bash
cd apps/android
echo "sdk.dir=$HOME/Library/Android/sdk" > local.properties   # once
./gradlew installDebug
```

The debug build needs no Firebase config file. It sets Firebase up in code and reaches the host Mac at `10.0.2.2`:

| Build | API | Firebase |
|---|---|---|
| debug | `http://10.0.2.2:8810` | Auth emulator `10.0.2.2:9619`, project `demo-template-studio`, configured in code |
| release | `studio.apiBaseUrl` in `gradle.properties` | `app/google-services.json` (not in git) |

Only debug builds allow cleartext traffic, and only to `10.0.2.2`. On Android 17 the app asks for the local network permission at launch; `adb shell pm grant com.example.templatestudio android.permission.ACCESS_LOCAL_NETWORK` grants it without the prompt.

Create an account with email and password on the sign-in screen. Google and Apple need a real Firebase project and show an error message against the emulator.

Checkout runs in the browser, which sees the local stack's own URLs: the RepFlow mock's payment page on `localhost:8811` and the API's return bounce on `localhost:8810`. Inside the emulator `localhost` is the phone, so forward both ports to the Mac once per emulator boot:

```bash
adb reverse tcp:8810 tcp:8810
adb reverse tcp:8811 tcp:8811
```

## Layout

```
app/src/main/java/com/example/templatestudio/
  StudioApplication, MainActivity, AppModel, AppConfig, RootScreen (sign-in or the bottom tabs)
  core/auth/   Firebase setup (emulator in code) and sign-in (email, Google, Apple)
  core/net/    Api (one function per route, Firebase ID token on every request) and the models from docs/api.md
  core/ui/     Theme (brand colors), loading and action helpers, formatting
  feature/     signin, schedule, offerings, account
app/src/debug/ Local network permission and the cleartext exception for 10.0.2.2
```

## Screens

- **Sign in.** Email and password (sign in or create account), Google through Credential Manager, Apple through Firebase's web flow (`OAuthProvider("apple.com")`).
- **Schedule.** `GET /v1/schedule` for the next seven days, grouped by day. Book (`POST /v1/bookings`), or Cancel (`DELETE /v1/bookings/:id`) for sessions in `GET /v1/me/bookings`.
- **Offerings.** `GET /v1/offerings`. Buy, Join or the installments button calls `POST /v1/checkout` with `returnUrl` `com.example.templatestudio://checkout` and opens the returned URL in a Custom Tab. After paying or cancelling, the provider redirects to that link with `checkout=success` or `checkout=cancelled`, which the main activity handles: the Custom Tab closes, and after a payment Account opens and asks for `/v1/me` until the new package is there.
- **Account.** `GET /v1/me` (name, status, membership, packages), upcoming bookings with Cancel, sign out and delete account. A membership can be canceled or kept, and Update card opens the provider's card page in a Custom Tab. An email sign-up gets a verification email. While `clientLink.status` is `verify_email`, Account shows "Verify your email" with Resend and "I've verified", which reloads the Firebase user, refreshes the ID token and reloads `/v1/me`.

## Branding

`core/ui/Theme.kt` holds the colors from `brand.config.json`. `res/values/colors.xml` repeats the background, primary and accent for the launch window and the launcher icon. The launcher icon foreground (`res/drawable/ic_launcher_foreground.xml`) is a placeholder.

## Production config

- **Firebase.** In the production Firebase project, add an Android app with the package name, add the debug and release SHA-1 and SHA-256 fingerprints, and save `google-services.json` as `apps/android/app/google-services.json` (git ignores it). The google-services plugin is applied only when the file exists; a release build without it shows a "no Firebase config" screen.
- **API.** Set `studio.apiBaseUrl` in `gradle.properties` to the deployed API.
- **Google sign-in.** Enable Google in Authentication → Sign-in method, then set `studio.googleWebClientId` in `gradle.properties` to the web client id (the `oauth_client` entry with `client_type` 3 in `google-services.json`). Without it the Google button shows a "not configured" message.
- **Sign in with Apple.** Enable Apple in Firebase with the Services ID, key and return URL that Firebase lists.
- **Release signing.** Add a signing config and an upload key (not in git) before the first Play upload.
