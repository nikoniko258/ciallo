// dsh-desktop-pet 插件（宿主侧）：
// dsh web 启动时拉起桌面宠物窗口（独立 Electron 应用），web 退出时一并关闭。
//
// 桌宠运行时：
//   1. Electron 可执行文件（默认 D:\work\electron-dist\electron.exe，
//      可用环境变量 DSH_PET_ELECTRON 覆盖）——DSH 自带 exe 被深度定制，
//      不能当通用 Electron 用，故插件自带官方 Electron 发行版。
//   2. 桌宠应用目录（默认 D:\work\dsh-desktop-pet\pet-app，
//      可用环境变量 DSH_PET_APP_DIR 覆盖），找不到时回退到插件包内 app/ 副本。
//
// 幂等：通过 <DSH_HOME>/storages/dsh-desktop-pet.pid 记录进程，重复启动
// 时若旧进程仍存活则跳过，避免多实例桌宠。

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const name = "dsh-desktop-pet";
const inject = [];

const PACKAGE_ROOT = path.dirname(fileURLToPath(import.meta.url));
const PID_FILE = () => path.join(os.homedir(), ".dsh", "storages", "dsh-desktop-pet.pid");

let child = null;

function log(ctx, msg) {
  try {
    if (ctx && ctx.logger) ctx.logger.info(`[${name}] ${msg}`);
    else console.log(`[${name}]`, msg);
  } catch {
    try { console.log(`[${name}]`, msg); } catch { /* 无话可说 */ }
  }
}

function exists(p) {
  try { return fs.existsSync(p); } catch { return false; }
}

// Electron 可执行文件：env 覆盖 > 官方发行版 > DSH 自带 exe（兜底）
function findElectron() {
  if (process.env.DSH_PET_ELECTRON) return process.env.DSH_PET_ELECTRON;
  const cands = [];
  cands.push(path.join("D:", "work", "electron-dist", "electron.exe"));
  const la = process.env.LOCALAPPDATA;
  if (la) cands.push(path.join(la, "Programs", "Deepseek Harness EAC", "Deepseek Harness EAC.exe"));
  return cands.find(exists) || null;
}

// 桌宠应用目录：env 覆盖 > D 盘开发目录 > 插件包内 app/ 副本
function findAppDir() {
  if (process.env.DSH_PET_APP_DIR) return process.env.DSH_PET_APP_DIR;
  const dev = path.join("D:", "work", "dsh-desktop-pet", "pet-app");
  if (exists(path.join(dev, "package.json"))) return dev;
  const bundled = path.join(PACKAGE_ROOT, "app");
  if (exists(path.join(bundled, "package.json"))) return bundled;
  return null;
}

function pidAlive(pid) {
  if (!pid || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

function startPet(ctx) {
  if (child) return;
  try {
    const electron = findElectron();
    if (!electron) {
      log(ctx, "找不到 Electron 可执行文件（可设置环境变量 DSH_PET_ELECTRON 指定）");
      return;
    }
    const appDir = findAppDir();
    if (!appDir) {
      log(ctx, "找不到桌宠应用目录（可设置环境变量 DSH_PET_APP_DIR 指定）");
      return;
    }
    // 幂等：已有桌宠进程在跑就不重复拉起
    const pf = PID_FILE();
    try {
      if (exists(pf)) {
        const old = Number(fs.readFileSync(pf, "utf8"));
        if (pidAlive(old)) {
          log(ctx, `桌宠已在运行（PID ${old}），跳过启动`);
          return;
        }
        fs.rmSync(pf, { force: true });
      }
    } catch { /* 读坏 pid 文件也无妨，直接启动 */ }

    const proc = spawn(electron, [appDir], {
      windowsHide: true,
      stdio: "ignore",
      detached: false,
    });
    child = proc;
    proc.on("error", (err) => {
      log(ctx, `启动桌宠失败: ${err.message}`);
      child = null;
      try { fs.rmSync(pf, { force: true }); } catch { /* 忽略 */ }
    });
    proc.on("exit", () => {
      child = null;
      try { fs.rmSync(pf, { force: true }); } catch { /* 忽略 */ }
    });
    try {
      fs.mkdirSync(path.dirname(pf), { recursive: true });
      fs.writeFileSync(pf, String(proc.pid));
    } catch { /* 写不了 pid 文件不致命 */ }
    log(ctx, `桌宠已启动（PID ${proc.pid}，Electron: ${electron}，App: ${appDir}）`);
  } catch (err) {
    log(ctx, `启动桌宠异常: ${err.message}`);
  }
}

function stopPet(ctx) {
  if (!child) return;
  const c = child;
  child = null;
  try {
    spawn("taskkill", ["/pid", String(c.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
  } catch { /* 杀不掉也尽力了 */ }
  try { fs.rmSync(PID_FILE(), { force: true }); } catch { /* 忽略 */ }
  log(ctx, "桌宠已随 dsh web 退出");
}

function apply(ctx) {
  startPet(ctx);
  return () => stopPet(ctx);
}

export { apply, inject, name };
