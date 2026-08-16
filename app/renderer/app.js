'use strict';
// dsh-desktop-pet 桌宠渲染逻辑：拖拽 / 单击 / 双击 / 右键菜单 / 台词 / 泡泡。

const stage = document.getElementById('stage');
const petImg = document.getElementById('pet');
const speech = document.getElementById('speech');

const LINES = [
  '咕噜咕噜……今天的鱼尾也很柔顺呢～',
  '主人，要不要来杯气泡水？',
  '小心！水花溅到屏幕啦！',
  '盯——（默默观察主人工作）',
  '写代码辛苦了，休息一下吧～',
  '我闻到了海洋的味道！',
  '这个屏幕好亮，像海底的月光～',
  '主人，需要我帮忙整理桌面吗？',
  '尾巴尖有点痒……蹭蹭～',
  '听说深海里有宝藏，要去探险吗？',
  '主人主人，今天过得开心吗？',
  '呼——水面上的风真舒服～',
];
const ACTION_LINES = {
  idle: '嗯嗯，就这样陪着你～',
  happy: '嘿嘿，最喜欢主人了！',
  sleep: 'zzZ……鱼尾也要睡觉了……',
  swim: '哗啦～好舒服的水流！',
};

// 时间问候
function greeting() {
  const h = new Date().getHours();
  if (h < 5) return '夜深了，主人要注意休息哦～';
  if (h < 11) return '早上好，主人！今天也一起加油～';
  if (h < 13) return '中午好～记得按时吃饭哦！';
  if (h < 18) return '下午好，主人～';
  return '晚上好！星光洒在海面上了～';
}

let action = 'idle';
let speechTimer = null;

function say(text, ms = 3400) {
  speech.textContent = text;
  speech.classList.add('show');
  clearTimeout(speechTimer);
  speechTimer = setTimeout(() => speech.classList.remove('show'), ms);
}

function setAction(a, msg) {
  action = a;
  stage.className = 'action-' + a;
  if (msg) say(msg, 3600);
}

// ---------------------------------------------------------------------------
// 拖拽 + 单击 / 双击
// ---------------------------------------------------------------------------
let dragging = false;
let moved = false;
let downX = 0;
let downY = 0;
let lastMoveAt = 0;
let clickTimer = null;
let lastClickAt = 0;

petImg.addEventListener('pointerdown', (e) => {
  dragging = true;
  moved = false;
  downX = e.screenX;
  downY = e.screenY;
  lastMoveAt = 0;
  try { petImg.setPointerCapture(e.pointerId); } catch { /* 无碍 */ }
});

petImg.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.screenX - downX;
  const dy = e.screenY - downY;
  if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
  if (!moved) return;
  const now = performance.now();
  if (now - lastMoveAt > 16) {
    lastMoveAt = now;
    // screenX/Y 是物理像素，setPosition 用 DIP——除以 devicePixelRatio 换算，
    // 否则高 DPI 缩放下桌宠会以 1.x 倍速漂移
    const s = window.devicePixelRatio || 1;
    window.pet.moveBy(dx / s, dy / s);
    downX = e.screenX;
    downY = e.screenY;
  }
});

function endDrag() {
  if (!dragging) return;
  dragging = false;
  if (moved) window.pet.savePos();
}

petImg.addEventListener('pointerup', endDrag);
petImg.addEventListener('pointercancel', endDrag);

// 单击（未拖拽）：随机台词；双击：切换动作
petImg.addEventListener('click', () => {
  if (moved) return;
  const now = Date.now();
  if (now - lastClickAt < 350) return; // 双击由 dblclick 处理
  lastClickAt = now;
  clearTimeout(clickTimer);
  clickTimer = setTimeout(() => {
    if (moved) return;
    say(LINES[Math.floor(Math.random() * LINES.length)]);
  }, 160);
});

petImg.addEventListener('dblclick', () => {
  if (moved) return;
  clearTimeout(clickTimer);
  const order = ['idle', 'happy', 'sleep', 'swim'];
  const next = order[(order.indexOf(action) + 1) % order.length];
  setAction(next, ACTION_LINES[next]);
});

// 右键：原生菜单
window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.pet.showMenu();
});

// 菜单指令
window.pet.onMenu((cmd, arg) => {
  if (cmd === 'set-action') setAction(arg, ACTION_LINES[arg] || '');
});

// ---------------------------------------------------------------------------
// 泡泡装饰
// ---------------------------------------------------------------------------
const bubbleBox = document.querySelector('.bubbles');
for (let i = 0; i < 7; i++) {
  const b = document.createElement('div');
  b.className = 'bubble';
  const size = 6 + Math.random() * 13;
  b.style.width = size + 'px';
  b.style.height = size + 'px';
  b.style.left = (18 + Math.random() * 64) + '%';
  b.style.animationDuration = (3.2 + Math.random() * 4.5) + 's';
  b.style.animationDelay = (Math.random() * 6) + 's';
  bubbleBox.appendChild(b);
}

// ---------------------------------------------------------------------------
// 启动：恢复动作 + 问候
// ---------------------------------------------------------------------------
window.pet.getState().then((s) => {
  if (s && s.action && ACTION_LINES[s.action] !== undefined) {
    stage.className = 'action-' + s.action;
    action = s.action;
  }
  setTimeout(() => say(greeting(), 4200), 900);
});

// ---------------------------------------------------------------------------
// 工作进度（头顶进度条）
// ---------------------------------------------------------------------------
const progressEl = document.getElementById('progress');
const barEl = progressEl.querySelector('.bar i');
const pctEl = progressEl.querySelector('.pct');
const taskEl = progressEl.querySelector('.task');

let lastPct = -1; // 用于完成时刻的庆祝

function renderProgress(data) {
  const idle = !data || data.ok === false || data.idle;
  progressEl.classList.toggle('idle', !!idle);
  progressEl.classList.toggle('done', !idle && data.percent >= 100);
  barEl.style.width = idle ? '0%' : data.percent + '%';
  pctEl.textContent = idle ? '待命' : data.percent + '%';
  taskEl.textContent = idle ? '' : (data.current || `任务 ${data.done}/${data.total}`);
  // 完成瞬间庆祝一次
  if (!idle && data.percent >= 100 && lastPct < 100) {
    const prevAction = action;
    setAction('happy', '任务全部完成啦～✨');
    setTimeout(() => {
      if (action === 'happy') { stage.className = 'action-' + prevAction; action = prevAction; }
    }, 4500);
  }
  lastPct = idle ? -1 : data.percent;
}

// ---------------------------------------------------------------------------
// 布局：主进程下发固定角色高度（免疫窗口移动时的尺寸漂移）
// ---------------------------------------------------------------------------
window.pet.onLayout(({ petHeight }) => {
  if (typeof petHeight === 'number' && petHeight > 0) {
    petImg.style.height = petHeight + 'px';
    speech.style.bottom = (petHeight + 16) + 'px'; // 气泡贴角色头顶上方
  }
});

window.pet.onProgress(renderProgress);
