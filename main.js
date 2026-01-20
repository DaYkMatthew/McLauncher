const { app, BrowserWindow, ipcMain, shell, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

let mainWindow;
const MC_LAUNCHER = "C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe";
const SETTINGS_FILE = path.join(__dirname, "settings.json");
const ACCOUNT_FILE = path.join(__dirname, "account.json");
const MODS_FOLDER = path.join(process.env.APPDATA, ".minecraft", "mods");

// Discord RPC
let discordClient = null;
try {
  const DiscordRPC = require('discord-rpc');
  discordClient = new DiscordRPC.Client({ transport: 'ipc' });
  const clientId = '1234567890'; // You'll need to create a Discord app at discord.com/developers
  
  discordClient.on('ready', () => {
    console.log('Discord RPC connected');
    updateDiscordPresence('In Launcher', 'Idle');
  });
  
  discordClient.login({ clientId }).catch(() => {
    console.log('Discord RPC not available');
    discordClient = null;
  });
} catch (e) {
  console.log('Discord RPC not installed');
}

function updateDiscordPresence(details, state) {
  if (discordClient) {
    discordClient.setActivity({
      details: details,
      state: state,
      largeImageKey: 'duckclient_logo',
      largeImageText: 'DuckClient',
      instance: false,
    });
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: "#0b0d14",
    resizable: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile("index.html");
}

// Get Account Info
ipcMain.handle("get-account", () => {
  if (fs.existsSync(ACCOUNT_FILE)) {
    return JSON.parse(fs.readFileSync(ACCOUNT_FILE, "utf8"));
  }
  // Default account if no login yet
  return { username: "DuckGod14", uuid: "8667ba71b85a4004af54457a9734eed7" };
});

// Launch Minecraft
ipcMain.handle("play", async () => {
  const settings = loadSettings();
  const args = [];

  if (!settings.fullscreen) {
    args.push(`--width=${settings.width || 1280}`);
    args.push(`--height=${settings.height || 720}`);
  }

  // Save last played time
  settings.lastPlayed = Date.now();
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));

  // Update Discord RPC
  if (settings.discordRPC !== false) {
    updateDiscordPresence('Playing Minecraft', `Version ${settings.selectedVersion || '1.8.9'}`);
  }

  const mcProcess = spawn(MC_LAUNCHER, args, { detached: false, stdio: 'pipe' });
  
  // Capture game logs
  mcProcess.stdout.on('data', (data) => {
    mainWindow.webContents.send('game-log', data.toString());
  });
  
  mcProcess.stderr.on('data', (data) => {
    mainWindow.webContents.send('game-log', `[ERROR] ${data.toString()}`);
  });
});

// Connect to Server
ipcMain.handle("connect-to-server", (event, address) => {
  const settings = loadSettings();
  const args = [`--server=${address}`];
  
  if (!settings.fullscreen) {
    args.push(`--width=${settings.width || 1280}`);
    args.push(`--height=${settings.height || 720}`);
  }
  
  spawn(MC_LAUNCHER, args, { detached: true, stdio: "ignore" }).unref();
});

// Add Account
ipcMain.handle("add-account", async () => {
  spawn(MC_LAUNCHER, [], { detached: true, stdio: "ignore" }).unref();
});

// Logout
ipcMain.handle("logout", () => {
  if (fs.existsSync(ACCOUNT_FILE)) {
    fs.unlinkSync(ACCOUNT_FILE);
  }
  mainWindow.reload();
});

// Get Settings
ipcMain.handle("get-settings", () => {
  return loadSettings();
});

// Save Setting
ipcMain.handle("save-setting", (event, key, value) => {
  const settings = loadSettings();
  settings[key] = value;
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  return settings;
});

// Load Settings
function loadSettings() {
  if (!fs.existsSync(SETTINGS_FILE)) {
    const defaults = {
      ram: 4,
      width: 1280,
      height: 720,
      fullscreen: false,
      javaPath: "",
      jvmArgs: "",
      discordRPC: true,
      selectedVersion: "1.8.9",
      lastPlayed: null
    };
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(defaults, null, 2));
    return defaults;
  }
  return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
}

// Get Mods
ipcMain.handle("get-mods", () => {
  if (!fs.existsSync(MODS_FOLDER)) {
    fs.mkdirSync(MODS_FOLDER, { recursive: true });
    return [];
  }

  const files = fs.readdirSync(MODS_FOLDER);
  const mods = files
    .filter(file => file.endsWith(".jar") || file.endsWith(".jar.disabled"))
    .map(file => ({
      name: file.replace(".disabled", ""),
      enabled: !file.endsWith(".disabled")
    }));

  return mods;
});

// Toggle Mod
ipcMain.handle("toggle-mod", (event, modName, enabled) => {
  const enabledPath = path.join(MODS_FOLDER, modName);
  const disabledPath = path.join(MODS_FOLDER, modName + ".disabled");

  try {
    if (enabled) {
      if (fs.existsSync(disabledPath)) {
        fs.renameSync(disabledPath, enabledPath);
      }
    } else {
      if (fs.existsSync(enabledPath)) {
        fs.renameSync(enabledPath, disabledPath);
      }
    }
    return true;
  } catch (err) {
    console.error("Failed to toggle mod:", err);
    return false;
  }
});

// Open Mods Folder
ipcMain.handle("open-mods-folder", () => {
  if (!fs.existsSync(MODS_FOLDER)) {
    fs.mkdirSync(MODS_FOLDER, { recursive: true });
  }
  shell.openPath(MODS_FOLDER);
});

// Browse File
ipcMain.handle("browse-file", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [
      { name: 'Java Executable', extensions: ['exe'] }
    ]
  });
  
  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (discordClient) {
    discordClient.destroy();
  }
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});