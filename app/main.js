'use strict';
// dsh-desktop-pet 桌宠主进程：透明无边框置顶小窗，可拖拽、右键菜单、位置记忆。
// 由 DSH 插件（dsh-desktop-pet）以 `electron.exe <本目录>` 方式拉起。

const { app, BrowserWindow, ipcMain, Menu, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

// 设置/位置数据：开发目录在 D 盘时用 D 盘路径（避免写 C 盘）；
// 从插件包内运行时回退到 Electron 默认 userData。可用 DSH_PET_USERDATA 覆盖。
const DEV_APP_DIR = path.join('D:', 'work', 'dsh-desktop-pet', 'pet-app');
const USER_DATA = process.env.DSH_PET_USERDATA
  || (path.resolve(__dirname) === path.resolve(DEV_APP_DIR)
      ? path.join('D:', 'work', 'dsh-desktop-pet', 'userdata')
      : app.getPath('userData'));

const SETTINGS_FILE = path.join(USER_DATA, 'settings.json');
const DEFAULT_SETTINGS = { x: null, y: null, scale: 'M', alwaysTop: true, action: 'idle' };

let win = null;
let settings = { ...DEFAULT_SETTINGS };

// ---------------------------------------------------------------------------
// 设置读写
// ---------------------------------------------------------------------------
function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    settings = { ...DEFAULT_SETTINGS, ...raw };
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(USER_DATA, { recursive: true });
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  } catch { /* 写失败不致命 */ }
}

// ---------------------------------------------------------------------------
// 尺寸与位置
// ---------------------------------------------------------------------------
function imgSize() {
  // 直接读 PNG IHDR 的宽高（offset 16/20），避免依赖图片解码库。
  try {
    const buf = fs.readFileSync(path.join(__dirname, 'renderer', 'pet.png'));
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  } catch {
    return { w: 438, h: 640 };
  }
}

const SCALE_HEIGHTS = { S: 180, M: 240, L: 340 };
const TOP_PAD = 48; // 头顶进度条留白（像素）

// 角色显示高度（px）：窗口高 = 角色高 + TOP_PAD + 上下空隙(8)，角色不依赖 100vh，
// 避免 Windows 移动窗口时尺寸漂移导致角色跟着变大。
function petHeightOf() {
  const targetH = SCALE_HEIGHTS[settings.scale] || SCALE_HEIGHTS.M;
  return targetH - 8;
}

function sendLayout() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('pet:set-layout', { petHeight: petHeightOf() });
}

function dims() {
  const { w, h } = imgSize();
  const targetH = SCALE_HEIGHTS[settings.scale] || SCALE_HEIGHTS.M;
  return { w: Math.round((w / h) * targetH), h: targetH + TOP_PAD };
}

function defaultPos(w, h) {
  const wa = screen.getPrimaryDisplay().workArea;
  return { x: Math.round(wa.x + wa.width - w - 24), y: Math.round(wa.y + wa.height - h - 20) };
}

function applyPos() {
  if (!win) return;
  const { w, h } = dims();
  let x = settings.x, y = settings.y;
  if (typeof x !== 'number' || typeof y !== 'number') {
    const d = defaultPos(w, h);
    x = d.x; y = d.y;
  } else {
    // 若记忆位置已不在任何显示器工作区内（拔屏/改分辨率），回退到右下角。
    const visible = screen.getAllDisplays().some((d) => {
      const wa = d.workArea;
      return x < wa.x + wa.width - 40 && y < wa.y + wa.height - 40 && x + 40 > wa.x && y + 40 > wa.y;
    });
    if (!visible) {
      const d = defaultPos(w, h);
      x = d.x; y = d.y;
    }
  }
  win.setPosition(x, y, false);
}

// ---------------------------------------------------------------------------
// 窗口
// ---------------------------------------------------------------------------
function createWindow() {
  const { w, h } = dims();
  win = new BrowserWindow({
    width: w,
    height: h,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    alwaysOnTop: settings.alwaysTop,
    skipTaskbar: true,
    fullscreenable: false,
    maximizable: false,
    minimizable: false,
    show: false,
    title: 'DSH Desktop Pet',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.setAlwaysOnTop(settings.alwaysTop, 'floating');
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    applyPos();
    win.showInactive(); // 不抢焦点
    sendLayout();
    // 首次启动把默认位置落盘，方便用户后续微调
    if (typeof settings.x !== 'number' || typeof settings.y !== 'number') {
      const [x, y] = win.getPosition();
      settings.x = x; settings.y = y;
      saveSettings();
    }
  });
  win.on('closed', () => { win = null; });
}

function setAlwaysTop(v) {
  settings.alwaysTop = !!v;
  saveSettings();
  if (win && !win.isDestroyed()) win.setAlwaysOnTop(settings.alwaysTop, 'floating');
}

function applyScale(scale) {
  settings.scale = scale;
  saveSettings();
  if (!win || win.isDestroyed()) return;
  // 以底部中心为锚缩放，角色像“原地长大/缩小”。
  const { w, h } = dims();
  const b = win.getBounds();
  const cx = Math.round(b.x + b.width / 2);
  const bottom = b.y + b.height;
  win.setSize(w, h, false);
  win.setPosition(Math.round(cx - w / 2), Math.round(bottom - h), false);
  sendLayout();
}

function resetPos() {
  if (!win || win.isDestroyed()) return;
  const { w, h } = dims();
  const d = defaultPos(w, h);
  win.setPosition(d.x, d.y, false);
  settings.x = d.x; settings.y = d.y;
  saveSettings();
}

function sendMenu(cmd, arg) {
  if (win && !win.isDestroyed()) win.webContents.send('pet:menu', cmd, arg);
}

// ---------------------------------------------------------------------------
// 右键菜单
// ---------------------------------------------------------------------------
function showMenu() {
  if (!win || win.isDestroyed()) return;
  const tpl = [
    {
      label: '待机', type: 'radio', checked: settings.action === 'idle',
      click: () => { settings.action = 'idle'; saveSettings(); sendMenu('set-action', 'idle'); },
    },
    {
      label: '开心', type: 'radio', checked: settings.action === 'happy',
      click: () => { settings.action = 'happy'; saveSettings(); sendMenu('set-action', 'happy'); },
    },
    {
      label: '睡觉', type: 'radio', checked: settings.action === 'sleep',
      click: () => { settings.action = 'sleep'; saveSettings(); sendMenu('set-action', 'sleep'); },
    },
    {
      label: '游泳', type: 'radio', checked: settings.action === 'swim',
      click: () => { settings.action = 'swim'; saveSettings(); sendMenu('set-action', 'swim'); },
    },
    { type: 'separator' },
    {
      label: '总在最前', type: 'checkbox', checked: settings.alwaysTop,
      click: (item) => setAlwaysTop(item.checked),
    },
    {
      label: '大小', submenu: [
        { label: '小', type: 'radio', checked: settings.scale === 'S', click: () => applyScale('S') },
        { label: '中', type: 'radio', checked: settings.scale === 'M', click: () => applyScale('M') },
        { label: '大', type: 'radio', checked: settings.scale === 'L', click: () => applyScale('L') },
      ],
    },
    { label: '回到右下角', click: resetPos },
    { type: 'separator' },
    { label: '退出桌宠', click: () => app.quit() },
  ];
  Menu.buildFromTemplate(tpl).popup({ window: win });
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
function registerIpc() {
  ipcMain.on('pet:move-by', (_e, dx, dy) => {
    if (!win || win.isDestroyed()) return;
    // 用 setBounds 显式带 width/height：透明窗口高频 setPosition 在 Windows 上
    // 会被 DWM 逐步放大（移动一次 +1px），setBounds 明确尺寸可避免漂移
    const b = win.getBounds();
    win.setBounds({
      x: b.x + Math.round(dx),
      y: b.y + Math.round(dy),
      width: b.width,
      height: b.height,
    }, false);
  });
  ipcMain.on('pet:save-pos', () => {
    if (!win || win.isDestroyed()) return;
    const [x, y] = win.getPosition();
    settings.x = x; settings.y = y;
    saveSettings();
    lastUserDragAt = Date.now(); // 进入避让冷静期
  });
  ipcMain.on('pet:show-menu', () => showMenu());
  ipcMain.handle('pet:get-state', () => ({
    action: settings.action,
    scale: settings.scale,
    alwaysTop: settings.alwaysTop,
  }));
}

// ---------------------------------------------------------------------------
// 工作进度：轮询 DSH 会话日志（通过 DSH bundled node 解析 zstd），
// 把最新 todo_write 状态推给渲染层显示百分比。
// ---------------------------------------------------------------------------
const PROGRESS_POLL_MS = 2500;
let readerProc = null;
let readerBuf = '';
let progressTimer = null;

function nodeExe() {
  if (process.env.DSH_PET_NODE) return process.env.DSH_PET_NODE;
  const cands = [];
  const la = process.env.LOCALAPPDATA;
  if (la) cands.push(path.join(la, 'Programs', 'Deepseek Harness EAC', 'resources', 'node', 'node.exe'));
  return cands.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || null;
}

function startProgressReader() {
  const node = nodeExe();
  const readerPath = path.join(__dirname, 'progress', 'reader.mjs');
  if (!node || !fs.existsSync(readerPath)) {
    console.log('[pet] 进度模块不可用（找不到 DSH node 或 reader.js）');
    return;
  }
  try {
    readerProc = spawn(node, [readerPath], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    readerProc.stdout.setEncoding('utf8');
    readerProc.stdout.on('data', (chunk) => {
      readerBuf += chunk;
      let idx;
      while ((idx = readerBuf.indexOf('\n')) >= 0) {
        const line = readerBuf.slice(0, idx).trim();
        readerBuf = readerBuf.slice(idx + 1);
        if (!line) continue;
        try {
          const data = JSON.parse(line);
          if (win && !win.isDestroyed()) win.webContents.send('pet:progress', data);
        } catch { /* 坏行忽略 */ }
      }
    });
    readerProc.on('error', () => { readerProc = null; });
    readerProc.on('exit', () => { readerProc = null; });
    progressTimer = setInterval(() => {
      if (readerProc) { try { readerProc.stdin.write('scan\n'); } catch { /* 忽略 */ } }
    }, PROGRESS_POLL_MS);
    if (progressTimer.unref) progressTimer.unref();
    try { readerProc.stdin.write('scan\n'); } catch { /* 忽略 */ }
  } catch (err) {
    console.log('[pet] 进度模块启动失败: ' + err.message);
  }
}

function stopProgressReader() {
  if (progressTimer) { clearInterval(progressTimer); progressTimer = null; }
  if (readerProc) {
    try { readerProc.stdin.end(); } catch { /* 忽略 */ }
    try { readerProc.kill(); } catch { /* 忽略 */ }
    readerProc = null;
  }
}

// ---------------------------------------------------------------------------
// 避让：检测 DSH 主窗口，桌宠自动挪到不与对话窗口重叠的空白区域。
// ---------------------------------------------------------------------------
const AVOID_POLL_MS = 5000;
const AVOID_EDGE = 8;        // 与窗口边缘的边距（DIP）
const AVOID_DRAG_COOLDOWN = 15000; // 用户手动拖拽后的冷静期，期间不避让
const AVOID_SCRIPT = path.join(__dirname, 'avoid', 'dsh-window.ps1');

let avoidTimer = null;
let lastUserDragAt = 0;

function queryDshRect(cb) {
  if (!fs.existsSync(AVOID_SCRIPT)) return cb(null);
  try {
    const child = spawn('powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', AVOID_SCRIPT],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (c) => { out += c; });
    child.on('error', () => cb(null));
    child.on('close', () => {
      try {
        const data = JSON.parse(out.trim());
        cb(data && data.found ? data : null);
      } catch { cb(null); }
    });
  } catch { cb(null); }
}

function rectsOverlap(a, b, pad = 0) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x
    && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

function overlapArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return (w > 0 && h > 0) ? w * h : 0;
}

// 候选位置：每个显示器工作区的四个角（右下/左下/右上/左上）。
function candidateSpots(w, h) {
  const spots = [];
  for (const d of screen.getAllDisplays()) {
    const wa = d.workArea;
    spots.push({ x: wa.x + wa.width - w - AVOID_EDGE, y: wa.y + wa.height - h - AVOID_EDGE }); // 右下
    spots.push({ x: wa.x + AVOID_EDGE, y: wa.y + wa.height - h - AVOID_EDGE });               // 左下
    spots.push({ x: wa.x + wa.width - w - AVOID_EDGE, y: wa.y + AVOID_EDGE });                // 右上
    spots.push({ x: wa.x + AVOID_EDGE, y: wa.y + AVOID_EDGE });                               // 左上
  }
  return spots;
}

function avoidDshWindow() {
  if (!win || win.isDestroyed()) return;
  if (Date.now() - lastUserDragAt < AVOID_DRAG_COOLDOWN) return; // 尊重用户刚拖的位置
  queryDshRect((dsh) => {
    if (!dsh || !win || win.isDestroyed()) return;
    try {
      // DSH 矩形（物理像素）→ DIP，与 Electron 坐标统一
      const tl = screen.screenToDipPoint({ x: dsh.x, y: dsh.y });
      const br = screen.screenToDipPoint({ x: dsh.x + dsh.w, y: dsh.y + dsh.h });
      const dshRect = { x: tl.x, y: tl.y, w: br.x - tl.x, h: br.y - tl.y };

      const b = win.getBounds();
      const petRect = { x: b.x, y: b.y, w: b.width, h: b.height };
      if (!rectsOverlap(petRect, dshRect, AVOID_EDGE)) return; // 当前不挡，不动

      // 找第一个不重叠的候选；全重叠则取重叠面积最小的
      const spots = candidateSpots(b.width, b.height);
      let best = null;
      let bestOverlap = Infinity;
      for (const s of spots) {
        const r = { x: s.x, y: s.y, w: b.width, h: b.height };
        if (!rectsOverlap(r, dshRect, AVOID_EDGE)) { best = s; break; }
        const oa = overlapArea(r, dshRect);
        if (oa < bestOverlap) { bestOverlap = oa; best = s; }
      }
      if (!best) return;
      win.setPosition(best.x, best.y, false);
      settings.x = best.x; settings.y = best.y;
      saveSettings();
    } catch { /* 避让失败不致命 */ }
  });
}

function startAvoidLoop() {
  avoidTimer = setInterval(avoidDshWindow, AVOID_POLL_MS);
  if (avoidTimer.unref) avoidTimer.unref();
  setTimeout(avoidDshWindow, 1500); // 启动后先避让一次
}

function stopAvoidLoop() {
  if (avoidTimer) { clearInterval(avoidTimer); avoidTimer = null; }
}

// ---------------------------------------------------------------------------
// 生命周期
// ---------------------------------------------------------------------------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) win.showInactive();
  });

  app.setPath('userData', USER_DATA);
  app.setAppUserModelId('dsh.desktop.pet');

  app.whenReady().then(() => {
    loadSettings();
    registerIpc();
    createWindow();
    startProgressReader();
    startAvoidLoop();
  });

  app.on('window-all-closed', () => {
    stopProgressReader();
    stopAvoidLoop();
    app.quit();
  });
}
