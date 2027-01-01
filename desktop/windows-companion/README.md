# AI Music Hub — Windows Desktop Companion (Electron)

This companion connects your Windows PC and **File Explorer** securely to **AI Music Hub**.

## Requirements
- Windows 10 or Windows 11
- Node.js 20+

## Run Locally
```bash
npm install
npm start
```

## Build Windows Installer (`.exe`)
```bash
npm run dist:win
```

## Setup & Pairing
1. Launch **AI Music Hub Companion**.
2. Click **Choose Music Folder** and pick your directory (for example, `D:\Music\AI Music Hub\`).
3. In the AI Music Hub web app, open **Integrations** and generate a pairing token for **Windows Desktop**.
4. Paste your app URL and pairing token into the companion and click **Save & Connect**.
5. Use **Sync Pending Commands** to execute approved folder creation or **Open in File Explorer** requests sent from the AI Assistant.
