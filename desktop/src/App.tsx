import { useState, useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import { writeFile, readFile, BaseDirectory } from "@tauri-apps/plugin-fs";
import { listen } from "@tauri-apps/api/event";
import { fromByteArray, toByteArray } from "base64-js";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { TrayIcon } from "@tauri-apps/api/tray";
import { Menu, MenuItem } from "@tauri-apps/api/menu";
import "./App.css";

const SIGNALING_SERVER = "http://localhost:3001"; // Connect locally

function App() {
  const [roomCode, setRoomCode] = useState("");
  const [receiving, setReceiving] = useState(false);
  const [sending, setSending] = useState(false);
  const [receivedFiles, setReceivedFiles] = useState<string[]>([]);
  const [latestImage, setLatestImage] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const setupTray = async () => {
      try {
        const appWindow = getCurrentWindow();

        // 2. Create Tray Menu
        const showItem = await MenuItem.new({ text: 'Show Teleport', id: 'show', action: () => { appWindow.show(); appWindow.setFocus(); } });
        const quitItem = await MenuItem.new({ text: 'Quit', id: 'quit', action: () => appWindow.destroy() });
        const menu = await Menu.new({ items: [showItem, quitItem] });
        
        // 3. Create Tray Icon
        await TrayIcon.new({
          menu,
          menuOnLeftClick: false,
          tooltip: 'Teleport Background Service'
        });
      } catch (e) {
        console.error("Failed to setup tray", e);
      }
    };
    setupTray();

    const code = "0000"; // Static code for frictionless auto-connect
    setRoomCode(code);
    
    // 1. Connect to Signaling Server
    const socket = io(SIGNALING_SERVER);
    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("Connected to signaling server");
      socket.emit("create-room", code);
      setConnected(true);
    });

    socket.on("peer-joined", () => {
      console.log("Mobile device joined!");
      setConnected(true);
      socket.emit("peer-joined", code);
    });

    socket.on("file-transfer-start", async () => {
      setReceiving(true);
      try {
        const appWindow = getCurrentWindow();
        await appWindow.unminimize();
        await appWindow.show();
        await appWindow.setFocus();
      } catch (err) {
        console.error("Failed to focus window", err);
      }
    });

    socket.on("file-transfer-end", () => {
      setReceiving(false);
    });

    socket.on("file-transfer-data", async (data: { fileName: string, fileData: string }) => {
      try {
        console.log("Received file data:", data.fileName);
        
        // Show image in UI immediately if it's an image
        if (data.fileName.match(/\.(jpg|jpeg|png|gif)$/i)) {
          setLatestImage(`data:image/jpeg;base64,${data.fileData}`);
        }

        // data.fileData is a base64 string
        try {
          const uint8Array = toByteArray(data.fileData);
          await writeFile(data.fileName, uint8Array, { baseDir: BaseDirectory.Download });
        } catch (fsErr) {
          console.error("FS write error, but image was received:", fsErr);
        }
        setReceivedFiles(prev => [...prev, data.fileName]);
      } catch (e) {
        console.error("Failed to process incoming file:", e);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Handle Drag and Drop from OS
  useEffect(() => {
    const setupDragAndDrop = async () => {
      const unlisten = await listen<{ paths: string[] }>('tauri://drop', async (event) => {
        if (!connected || !socketRef.current) {
          alert("Connect your phone first!");
          return;
        }
        
        setSending(true);
        const paths = event.payload.paths;
        
        for (const filePath of paths) {
          try {
            // Read file from OS
            const fileData = await readFile(filePath);
            // Convert to Base64
            const base64Data = fromByteArray(fileData);
            // Extract filename from path
            const fileName = filePath.split(/[\\/]/).pop() || "unknown_file";
            
            // Emit start animation
            socketRef.current.emit("file-transfer-start", { roomId: roomCode });
            
            // Emit actual data
            socketRef.current.emit("file-transfer-data", { 
              roomId: roomCode, 
              fileName, 
              fileData: base64Data 
            });
            
            // Emit end animation
            setTimeout(() => {
              socketRef.current?.emit("file-transfer-end", { roomId: roomCode });
            }, 1000);
            
          } catch (e) {
            console.error("Error reading dropped file", e);
          }
        }
        
        setTimeout(() => setSending(false), 1500);
      });
      return unlisten;
    };
    
    let unlistenFn: (() => void) | undefined;
    setupDragAndDrop().then((unlisten) => {
      unlistenFn = unlisten;
    });
    
    return () => {
      if (unlistenFn) unlistenFn();
    };
  }, [connected, roomCode]);

  return (
    <div className="container" data-tauri-drag-region>
      <div className="header" data-tauri-drag-region>
        <h2>Teleport</h2>
        <div className="header-controls">
          <div className={`status-dot ${connected ? "connected" : ""}`}></div>
          <button className="close-btn" onClick={() => getCurrentWindow().hide()}>✕</button>
        </div>
      </div>
      
      {receiving ? (
        <div className="receiving-portal">
          <div className="portal-ring"></div>
          <p>Receiving...</p>
        </div>
      ) : sending ? (
        <div className="sending-portal">
          <div className="portal-ring reverse"></div>
          <p>Teleporting to Phone...</p>
        </div>
      ) : (
        <div className="waiting-area">
          <p>{connected ? "Ready to Receive" : "Waiting for Phone..."}</p>
          <p className="hint">
            {connected 
              ? "Draw an X on your phone to teleport files here. Or drop files here to send to phone." 
              : "Make sure the mobile app is open."}
          </p>
        </div>
      )}

      {latestImage && !receiving && !sending ? (
        <div className="received-image-container">
          <img src={latestImage} alt="Received Teleport" className="received-image" />
          <p className="hint">Successfully Teleported!</p>
        </div>
      ) : (
        <>
          {receivedFiles.length > 0 && !receiving && !sending && (
            <div className="recent-files">
              <p>Recently Teleported:</p>
              {receivedFiles.map((file, i) => (
                <div key={i} className="file-item">
                  <span>{file}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default App;
