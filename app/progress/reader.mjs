// dsh-desktop-pet 进度解析器（由 DSH bundled node 运行，v24 zlib 支持 zstd）：
// 常驻子进程，stdin 收到 'scan' 即扫描最新会话日志，stdout 回一行 JSON。
// 会话日志 = 拼接的 zstd 帧（每帧一段 JSONL），最新一次 todo/write 事件
// 即当前任务列表 → 折算进度百分比。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import readline from 'node:readline';

const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const SESSIONS_DIR = path.join(DSH_HOME, 'sessions');
const ZSTD_MAGIC = 4247762216; // 28 B5 2F FD little-endian

// 结构化 zstd 帧扫描（与 dsh session-watcher / dsh-session-persistence-jsonl 同源）
function scanZstdFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (offset < buffer.length) {
    const start = offset;
    if (buffer.length - offset < 4) return { frames, tornStart: start };
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) return { frames, tornStart: start };
    offset += 4;
    if (offset === buffer.length) return { frames, tornStart: start };
    const descriptor = buffer.readUInt8(offset);
    offset += 1;
    if ((descriptor & 24) !== 0) return { frames, tornStart: start };
    const contentSizeFlag = descriptor >>> 6;
    const singleSegment = (descriptor & 32) !== 0;
    const checksum = (descriptor & 4) !== 0;
    const dictionaryFlag = descriptor & 3;
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag;
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : (1 << contentSizeFlag);
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes;
    if (buffer.length - offset < remainingHeaderBytes) return { frames, tornStart: start };
    offset += remainingHeaderBytes;
    for (;;) {
      if (buffer.length - offset < 3) return { frames, tornStart: start };
      const blockHeader = buffer.readUIntLE(offset, 3);
      offset += 3;
      const lastBlock = (blockHeader & 1) !== 0;
      const blockType = (blockHeader >>> 1) & 3;
      const blockSize = blockHeader >>> 3;
      if (blockType === 3) return { frames, tornStart: start };
      const payloadBytes = blockType === 1 ? 1 : blockSize;
      if (buffer.length - offset < payloadBytes) return { frames, tornStart: start };
      offset += payloadBytes;
      if (lastBlock) break;
    }
    if (checksum) {
      if (buffer.length - offset < 4) return { frames, tornStart: start };
      offset += 4;
    }
    frames.push({ start, end: offset });
  }
  return { frames };
}

// 最新修改的会话日志（当前活动会话）
function latestSessionLog() {
  let best = null;
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'session.jsonl.zstd') {
        try {
          const st = fs.statSync(p);
          if (!best || st.mtimeMs > best.mtimeMs) best = { path: p, mtimeMs: st.mtimeMs };
        } catch { /* 忽略 */ }
      }
    }
  };
  walk(SESSIONS_DIR);
  return best;
}

// 从文件尾部倒序扫帧，找最后一次 todo/write（通常只解最后一两帧）
function findLastTodoWrite(logPath) {
  let buf;
  try { buf = fs.readFileSync(logPath); } catch { return null; }
  const { frames } = scanZstdFrames(buf);
  for (let i = frames.length - 1; i >= 0; i--) {
    const f = frames[i];
    let text;
    try { text = zlib.zstdDecompressSync(buf.subarray(f.start, f.end)).toString('utf8'); } catch { continue; }
    const lines = text.split('\n');
    for (let j = lines.length - 1; j >= 0; j--) {
      const line = lines[j].trim();
      if (!line || line[0] !== '{') continue;
      let row;
      try { row = JSON.parse(line); } catch { continue; }
      if (row && row.type === 'todo/write' && row.data && Array.isArray(row.data.todos)) {
        return row.data.todos;
      }
    }
  }
  return null;
}

function summarize(todos) {
  const total = todos.length;
  const done = todos.filter((t) => t.status === 'completed').length;
  const doing = todos.filter((t) => t.status === 'in_progress').length;
  const percent = total ? Math.round(((done + doing * 0.5) / total) * 100) : 0;
  const current = todos.find((t) => t.status === 'in_progress');
  return {
    ok: true,
    idle: total === 0,
    percent,
    total,
    done,
    doing,
    current: current ? String(current.content).replace(/\s+/g, ' ').slice(0, 42) : null,
    updatedAt: Date.now(),
  };
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (line.trim() !== 'scan') return;
  try {
    const log = latestSessionLog();
    if (!log) {
      process.stdout.write(JSON.stringify({ ok: true, idle: true, percent: 0, total: 0, done: 0, doing: 0, current: null }) + '\n');
      return;
    }
    const todos = findLastTodoWrite(log.path);
    const out = todos ? summarize(todos)
      : { ok: true, idle: true, percent: 0, total: 0, done: 0, doing: 0, current: null };
    process.stdout.write(JSON.stringify(out) + '\n');
  } catch (err) {
    process.stdout.write(JSON.stringify({ ok: false, error: String((err && err.message) || err) }) + '\n');
  }
});
