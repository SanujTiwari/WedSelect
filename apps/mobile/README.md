# WedSelect Native Mobile App (Android & iOS)

Built with **React Native**, **Expo SDK 58**, **Expo Router**, **TypeScript**, **React Query**, **Expo SecureStore**, **Expo ImagePicker**, **Expo Notifications**, and **NetInfo**.

Connects directly to the shared **WedSelect** backend & PostgreSQL database.

---

## 1. Run Locally (Development)

1. Start the shared WedSelect backend in the repository root:
   ```powershell
   npm run dev
   ```
2. Configure `apps/mobile/.env`:
   ```env
   # Android Emulator -> http://10.0.2.2:3000
   # Physical Phone on same Wi-Fi -> http://YOUR_PC_LAN_IP:3000
   # Production -> https://wedselect.onrender.com
   EXPO_PUBLIC_API_URL="https://wedselect.onrender.com"
   ```
3. Start Expo:
   ```powershell
   cd apps/mobile
   npx expo start
   ```
   Press **`a`** to open on Android Emulator, or scan the QR code with **Expo Go** / Development Build on your Android phone.

---

## 2. Build Android APK (Testing) & Production AAB (Google Play Store)

1. Install EAS CLI & log in:
   ```powershell
   npm install -g eas-cli
   eas login
   cd apps/mobile
   eas init
   ```
2. **Build Installable Android APK (Internal Testing):**
   ```powershell
   eas build --platform android --profile preview
   ```
   Download the `.apk` from the Expo build link and install directly on any Android phone.
3. **Build Signed Production Android App Bundle (`.aab` for Play Store):**
   ```powershell
   eas build --platform android --profile production
   ```
   EAS manages your Android keystore and outputs a signed `.aab` ready for Google Play Console.

---

## 3. Google Play Store Submission Checklist

- **Package ID:** `com.wedselect.app` (in `apps/mobile/app.json`)
- **Deep Links / Android App Links:**
  - Set `ANDROID_APP_LINK_SHA256` in your backend `.env` to the SHA-256 fingerprint from **Google Play Console → App Integrity → App signing key certificate**.
  - `https://your-domain/.well-known/assetlinks.json` will automatically serve the verification JSON.
- **Permissions Used:**
  - `READ_MEDIA_IMAGES` (for photographer photo uploads via Android Photo Picker)
  - `POST_NOTIFICATIONS` (optional push alerts)
- **Play Store Listing Copy:**
  - **Title:** `WedSelect — Wedding Photo Selection`
  - **Short Description:** `Private wedding photo galleries & effortless album selection for couples and studios.`
  - **Privacy Policy:** Link to `https://your-domain/privacy` (must state photos are private to the couple & studio, no third-party ad sharing, and account deletion support).
  - **Closed Testing (New Personal Accounts):** Google Play requires 12–20 opted-in testers for 14 days on personal developer accounts before production release.
