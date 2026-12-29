// Mosaic 桌面应用主进程（Electron）
// 内嵌启动本地服务；主窗口点 × 只隐藏到系统托盘常驻；闹钟用独立置顶悬浮窗在右上角弹出
'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, BrowserWindow, Tray, Menu, nativeImage, screen, shell, ipcMain, dialog } = require('electron');

// 部分 Windows 11 环境（本机实测 Build 26300）Chromium 沙箱会让渲染进程启动即崩溃（STATUS_BREAKPOINT），
// 窗口一片空白。渲染进程是在 main.js 执行之后才派生的，会继承这里追加的开关，所以必须在建窗前加。
// 只对已知有问题的构建号关闭沙箱；其它环境保持沙箱，万一渲染进程在首次加载前崩溃，再自动带 --no-sandbox 重启。
const WIN_BUILD = process.platform === 'win32' ? Number(os.release().split('.')[2] || 0) : 0;
const FORCE_SANDBOX = process.env.MOSAIC_FORCE_SANDBOX === '1'; // 仅用于验证回退路径
const SANDBOX_BROKEN_BUILD = !FORCE_SANDBOX && WIN_BUILD === 26300;
const NO_SANDBOX_ARG = process.argv.some((a) => a === '--no-sandbox' || a.startsWith('--no-sandbox='));
const SANDBOX_DISABLED = SANDBOX_BROKEN_BUILD || NO_SANDBOX_ARG;
if (SANDBOX_BROKEN_BUILD) app.commandLine.appendSwitch('no-sandbox');

// 悬浮窗 showInactive() 不抢焦点时也能正常播放轻响
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// 打包后把数据放到 exe 同级的 data/ 目录（绿色免安装，方便迁移与备份）
if (app.isPackaged) {
  const exeDataDir = path.join(path.dirname(process.execPath), 'data');
  process.env.MOSAIC_DATA_DIR = exeDataDir;
  // Electron 配置 / 缓存 / Chromium 单实例锁文件也放到可写的数据目录下，
  // 避免默认 %AppData%\mosaic 锁文件创建被拒（0x5 拒绝访问）导致双击启动即静默退出。
  // 必须在 app.requestSingleInstanceLock() 之前设置才生效；外部显式传 --user-data-dir 时尊重外部参数。
  if (!process.argv.some((arg) => arg.indexOf('--user-data-dir') === 0)) {
    const candidates = [path.join(exeDataDir, 'user-data')];
    try { candidates.push(path.join(app.getPath('localAppData'), 'Mosaic', 'user-data')); } catch (_) {}
    for (const dir of candidates) {
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.accessSync(dir, fs.constants.W_OK);
        app.setPath('userData', dir);
        break;
      } catch (_) { /* 尝试下一个候选目录 */ }
    }
  }
}

const { startServer, PORT, HOST } = require('./server');
const { getHealthInfo } = require('./server/routes/health');

// 启动完整性自检（仅打包态）：用内嵌公钥验证 _SIGNATURE 清单签名，再逐文件比对 SHA256 与字节数，
// 并拒绝清单外多余文件。程序文件被改动、缺失或混入多余文件时弹错并退出，不启动服务与窗口。
if (app.isPackaged) {
  const integrity = require('./integrity-check').verifyDistribution(path.dirname(process.execPath));
  if (!integrity.ok) {
    dialog.showErrorBox(
      'Mosaic · 完整性校验失败',
      '程序文件已被修改或损坏，无法启动。\n' + integrity.reason + '\n\n请重新获取完整的 Mosaic 测试版。'
    );
    app.exit(1);
    return;
  }
}

let APP_URL = `http://${HOST}:${PORT}`;
let activeInstanceId = '';
const PORT_TRIES = 20; // 从 PORT 起依次尝试 8730–8750
const ALARM_WIN_WIDTH = 416;
const ALARM_MARGIN = 16;
const ALARM_POLL_MS = 2500;

let mainWindow = null;
let alarmWindow = null;
let tray = null;
let isQuitting = false;
let mainWinLoaded = false;
let alarmWinLoaded = false;
let sandboxFallbackTried = false;
let crashDialogShown = false;
let reminderPollTimer = null;
let reminderPolling = false;
let latestPayload = { active: [], todayQuest: null };
let lastActiveSig = '';
let lastMainNotifyAt = 0;

// 健康握手：确认端口上的是 Mosaic 本机服务（返回 null 表示不是 / 没响应）
async function probeMosaicHealth(port) {
  try {
    const res = await fetch(`http://${HOST}:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    const info = await res.json();
    if (!info || info.appId !== 'mosaic' || info.service !== 'mosaic-local-api') return null;
    if (typeof info.version !== 'string' || typeof info.instanceId !== 'string') return null;
    return info;
  } catch (_) {
    return null;
  }
}

// 启动本地服务：端口空闲 → 自己监听；被占用 → 先握手，只有同版本的 Mosaic 才复用，
// 其它程序 / 不同版本一律换下一个端口；全部失败则抛错（由调用方弹窗并退出）。
async function ensureLocalServer() {
  const ownVersion = getHealthInfo().version;
  let lastReason = '';
  for (let i = 0; i <= PORT_TRIES; i++) {
    const port = PORT + i;
    try {
      await startServer(port, HOST);
      APP_URL = `http://${HOST}:${port}`;
      activeInstanceId = getHealthInfo().instanceId;
      console.log(`[mosaic] 本地服务已启动：${APP_URL}`);
      return { port, reused: false };
    } catch (e) {
      if (e.code !== 'EADDRINUSE') throw e;
      const info = await probeMosaicHealth(port);
      if (info && info.version === ownVersion) {
        APP_URL = `http://${HOST}:${port}`;
        activeInstanceId = info.instanceId;
        console.log(`[mosaic] 端口 ${port} 上是同版本 Mosaic v${info.version}，复用它。`);
        return { port, reused: true };
      }
      lastReason = info
        ? `端口 ${port} 上运行的是 Mosaic v${info.version}（当前 v${ownVersion}）`
        : `端口 ${port} 已被其它程序占用`;
      console.warn(`[mosaic] ${lastReason}，尝试下一个端口。`);
    }
  }
  throw new Error(`无法启动本地服务：${lastReason || '端口均被占用'}；已尝试 ${PORT}–${PORT + PORT_TRIES}`);
}

function appIconPath() {
  const png = path.join(__dirname, 'public', 'brand', 'mosaic-icon.png');
  if (fs.existsSync(png)) return png;
  const ico = path.join(__dirname, 'build', 'icon.ico');
  return fs.existsSync(ico) ? ico : png;
}

// 渲染进程在首次加载完成前崩溃：如果当前没有关闭沙箱，就带 --no-sandbox 自动重启一次（只重试一次，避免死循环）。
function maybeFallbackToNoSandbox(loaded, details) {
  if (isQuitting || loaded) return;
  const reason = details && details.reason;
  if (reason !== 'crashed' && reason !== 'launch-failed') return;
  if (!SANDBOX_DISABLED && !sandboxFallbackTried) {
    sandboxFallbackTried = true;
    console.warn('[mosaic] 渲染进程在页面加载前崩溃，自动以 --no-sandbox 重启。');
    const args = process.argv.slice(1).filter((a) => a !== '--no-sandbox');
    args.push('--no-sandbox');
    app.relaunch({ args });
    quitApp();
    return;
  }
  if (!crashDialogShown) {
    crashDialogShown = true;
    dialog.showErrorBox('Mosaic · 页面加载失败', `渲染进程未能启动（${reason}）。\n可尝试用随包的「启动Mosaic.bat」启动。`);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 980,
    minHeight: 640,
    title: 'MOSAIC',
    icon: appIconPath(),
    autoHideMenuBar: true,
    backgroundColor: '#f6f7fb',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!isQuitting && mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });
  mainWinLoaded = false;
  mainWindow.webContents.on('did-finish-load', () => { mainWinLoaded = true; });
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error('[mosaic] 主窗口渲染进程退出:', details && details.reason);
    maybeFallbackToNoSandbox(mainWinLoaded, details);
  });
  mainWindow.loadURL(APP_URL);

  // 外部链接一律交给系统默认浏览器，不在应用内打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // 右上角 ×（及 Alt+F4 / 任务栏关闭窗口）只隐藏到托盘，不退出程序与内嵌服务
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

function showMainWindow() {
  if (isQuitting) return;
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTray() {
  if (tray) return;
  let icon = nativeImage.createFromPath(appIconPath());
  if (!icon.isEmpty()) icon = icon.resize({ width: 32, height: 32 });
  tray = new Tray(icon);
  tray.setToolTip('Mosaic 日程拼图');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开 Mosaic', click: () => showMainWindow() },
    { type: 'separator' },
    { label: '退出 Mosaic', click: () => quitApp() },
  ]));
  tray.on('click', () => showMainWindow());
  tray.on('double-click', () => showMainWindow());
}

function quitApp() {
  if (isQuitting) return;
  isQuitting = true;
  if (reminderPollTimer) { clearInterval(reminderPollTimer); reminderPollTimer = null; }
  if (tray) { tray.destroy(); tray = null; }
  // destroy() 不触发 close 拦截，直接关闭全部窗口
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.destroy();
  }
  app.quit();
}

// ---------- 屏幕右上角独立置顶像素闹钟悬浮窗 ----------

function createAlarmWindow() {
  if (alarmWindow && !alarmWindow.isDestroyed()) return alarmWindow;
  const area = screen.getPrimaryDisplay().workArea;
  const height = Math.min(680, area.height - ALARM_MARGIN * 2);
  const win = new BrowserWindow({
    width: ALARM_WIN_WIDTH,
    height,
    useContentSize: true,
    x: Math.round(area.x + area.width - ALARM_WIN_WIDTH - ALARM_MARGIN),
    y: Math.round(area.y + ALARM_MARGIN),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    show: false,
    title: 'Mosaic 闹钟提醒',
    icon: appIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  alarmWindow = win;
  alarmWinLoaded = false;

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  win.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    if (alarmWindow === win) {
      alarmWindow = null;
      alarmWinLoaded = false;
    }
  });
  win.webContents.on('did-finish-load', () => {
    if (win.isDestroyed()) return;
    alarmWinLoaded = true;
    syncAlarmWindowVisibility(true);
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    const loaded = alarmWinLoaded;
    if (!win.isDestroyed()) win.destroy();
    if (alarmWindow === win) {
      alarmWindow = null;
      alarmWinLoaded = false;
    }
    if (!isQuitting) {
      console.error('[mosaic] 闹钟悬浮窗渲染进程退出:', details && details.reason);
      maybeFallbackToNoSandbox(loaded, details);
    }
  });

  win.loadURL(`${APP_URL}/alarm.html`);
  return win;
}

function positionAlarmWindow() {
  if (!alarmWindow || alarmWindow.isDestroyed()) return;
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) || screen.getPrimaryDisplay();
  const area = display.workArea;
  const [w] = alarmWindow.getContentSize();
  const x = Math.round(area.x + area.width - w - ALARM_MARGIN);
  const y = Math.round(area.y + ALARM_MARGIN);
  alarmWindow.setPosition(x, y, false);
}

function syncAlarmWindowVisibility(newBatch = false) {
  if (!latestPayload.active.length) {
    if (alarmWindow && !alarmWindow.isDestroyed()) {
      if (alarmWinLoaded) alarmWindow.webContents.send('alarm:hide');
      if (alarmWindow.isVisible()) alarmWindow.hide();
    }
    return;
  }
  if (!alarmWindow || alarmWindow.isDestroyed()) createAlarmWindow();
  if (!alarmWindow || alarmWindow.isDestroyed() || !alarmWinLoaded) return;

  positionAlarmWindow();
  alarmWindow.setAlwaysOnTop(true, 'screen-saver');
  alarmWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  alarmWindow.webContents.send('alarm:update', latestPayload);

  if (!alarmWindow.isVisible()) {
    positionAlarmWindow();
    // showInactive：弹在最上层但不抢用户正在使用的其他程序的输入焦点
    alarmWindow.showInactive();
    alarmWindow.setAlwaysOnTop(true, 'screen-saver');
  } else if (newBatch) {
    alarmWindow.moveTop();
  }
}

function notifyMainWindowRefresh(force = false) {
  const now = Date.now();
  if (!force && now - lastMainNotifyAt < 800) return;
  lastMainNotifyAt = now;
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('reminders:changed');
  }
}

async function pollReminders() {
  if (reminderPolling || isQuitting) return;
  reminderPolling = true;
  try {
    const res = await fetch(`${APP_URL}/api/reminders`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return;
    // 实例 token 必须仍是启动时握手的那一个：端口被别的进程接管后不再继续信任
    if (activeInstanceId && res.headers.get('x-mosaic-instance') !== activeInstanceId) {
      console.warn('[mosaic] 本地服务实例与启动握手不一致，停止提醒轮询。');
      if (reminderPollTimer) { clearInterval(reminderPollTimer); reminderPollTimer = null; }
      return;
    }
    const data = await res.json();
    const active = Array.isArray(data.active) ? data.active : [];
    const sig = active.map((it) => `${it.reminderKey || it.id}:${it.track || ''}:${it.reminderLastFiredAt || it.reminderNextAt || ''}`).join('|');
    const changed = sig !== lastActiveSig;
    latestPayload = { active, todayQuest: data.todayQuest || null };
    if (changed) {
      lastActiveSig = sig;
      notifyMainWindowRefresh(true);
    }
    syncAlarmWindowVisibility(changed);
  } catch (_) {
    // 本地服务尚未就绪或重启中时，下一轮自动重试
  } finally {
    reminderPolling = false;
  }
}

function startReminderBridge() {
  createAlarmWindow(); // 预创建隐藏，到点秒弹
  pollReminders();
  if (reminderPollTimer) clearInterval(reminderPollTimer);
  reminderPollTimer = setInterval(pollReminders, ALARM_POLL_MS);
  reminderPollTimer.unref?.();
}

ipcMain.on('alarm-popup:resize', (_e, rawH) => {
  if (!alarmWindow || alarmWindow.isDestroyed() || !Number.isFinite(Number(rawH))) return;
  const area = screen.getDisplayMatching(alarmWindow.getBounds()).workArea;
  const maxH = Math.max(320, area.height - ALARM_MARGIN * 2);
  const h = Math.max(300, Math.min(Math.round(Number(rawH)), maxH));
  const [curW, curH] = alarmWindow.getContentSize();
  if (Math.abs(curH - h) > 1 || curW !== ALARM_WIN_WIDTH) {
    alarmWindow.setContentSize(ALARM_WIN_WIDTH, h);
  }
  positionAlarmWindow();
});

ipcMain.on('alarm-popup:action-done', () => {
  notifyMainWindowRefresh(true);
  pollReminders();
});

// 单实例：重复双击 Mosaic.exe 只唤出已有窗口，不开多个后端抢数据
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => showMainWindow());

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.mosaic.app');
    try {
      await ensureLocalServer();
    } catch (e) {
      console.error('[mosaic] 服务器启动失败:', e.message);
      dialog.showErrorBox('Mosaic · 无法启动', e.message);
      app.quit();
      return;
    }
    createTray();
    createWindow();
    startReminderBridge();

    app.on('activate', () => showMainWindow());
  });
}

app.on('before-quit', () => { isQuitting = true; });

app.on('window-all-closed', () => {
  // 托盘常驻：所有窗口关闭也不退出，只有托盘菜单「退出 Mosaic」才会结束进程
});
