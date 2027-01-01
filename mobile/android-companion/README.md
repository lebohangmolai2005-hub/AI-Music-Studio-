# AI Music Hub — Private Self-Hosted Android App

This Android project (Kotlin + Jetpack Compose) lets you access your own **internally hosted AI Music Hub** exclusively on your smartphone.

## 1. Host AI Music Hub Internally
Run the server on your home PC or mini-server:
```bash
npm install
npm run build
HOST=0.0.0.0 PORT=3000 npm run dev
```

For private, encrypted access from anywhere **only for your phone** (without exposing port 3000 to the public internet):
- **Recommended:** Install **Tailscale** or **WireGuard** on both your PC and Android phone, then use your private HTTPS Tailscale address (`https://your-pc.tailnet.ts.net`).
- **Home Wi-Fi only:** Use your PC's local IP (`http://192.168.1.X:3000`). To permit cleartext HTTP to a specific LAN IP in Android, add that IP under `<domain-config cleartextTrafficPermitted="true">` in `app/src/main/res/xml/network_security_config.xml`.

## 2. Build & Install the APK
1. Open this folder (`mobile/android-companion`) in **Android Studio**.
2. Let Gradle sync, then choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. Copy the APK to your smartphone and install it, or run directly via USB debugging.

## 3. Pair Privately
1. Open the **Integrations** tab in AI Music Hub and generate a pairing token for **Android Smartphone**.
2. Launch **AI Music Hub** on your phone, enter your private server URL and pairing token, and tap **Connect to My Hub**.
3. Credentials are stored locally on your device using Android `EncryptedSharedPreferences`.
