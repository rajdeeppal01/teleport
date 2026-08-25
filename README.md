# Teleport App

Teleport is a seamless file-sharing application designed to instantly transfer photos from your mobile device directly to your desktop. 

## Features
- **Mobile App**: Built with React Native (Expo). Allows you to select photos from your camera roll and instantly "teleport" them using a fun gesture interface.
- **Desktop Widget**: Built with Tauri v2 (Rust + React). A sleek, transparent, always-on-top desktop widget that lives in your system tray and pops up automatically when a photo is received.
- **Signaling Server**: A local Node.js WebSocket server using Socket.io to handle high-speed file transfers between devices over localtunnel.

## Tech Stack
- **Frontend (Desktop)**: React, Vite, Tauri v2 (Rust)
- **Frontend (Mobile)**: React Native, Expo, React Native Reanimated
- **Backend**: Node.js, Express, Socket.io
- **Tunneling**: localtunnel

## Getting Started

### 1. Start the Signaling Server
Navigate to the `server` directory and start the socket server:
```bash
cd server
npm install
node index.js
```
*(Optionally run localtunnel on port 3001 to expose it to the mobile app)*

### 2. Run the Desktop App
Navigate to the `desktop` directory and launch the Tauri app:
```bash
cd desktop
npm install
npm run tauri dev
```
The app will create a system tray icon. Click the 'X' to hide it, and it will pop open when a photo arrives.

### 3. Run the Mobile App
Navigate to the `mobile` directory and start Expo:
```bash
cd mobile
npm install
npx expo start
```
Scan the QR code with the Expo Go app on your phone.

## How it works
1. Both devices connect to the Node.js signaling server.
2. The desktop app registers a room code (`0000`) and waits in the background.
3. The mobile app connects to the same room.
4. Select a photo on mobile, draw an "X" to trigger the teleport animation, and the photo is sent over Socket.io.
5. The desktop widget automatically un-hides itself and displays the received photo instantly!
