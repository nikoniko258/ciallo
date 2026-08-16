# dsh-desktop-pet — DSH 桌面宠物插件

[![awesome · DSH plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

以桌面立绘为原型制作的 **DSH 桌面宠物**：一只温柔可爱的**蓝发人鱼女仆**，
以透明置顶小窗悬浮在桌面角落，陪你工作、报告进度、随叫随到。

![preview](preview.png)

## 🧜‍♀️ 形象

角色原型来自一张动漫立绘：**蓝色长发、蓝色眼眸、白色花边发箍**，
穿着**白与深蓝相间的女仆装**（腰间蝴蝶结、裙摆花朵纹样），白色长筒袜，
身后拖着一条**鱼尾**——一位来自深海、微笑温柔的人鱼女仆。

## ✨ 功能

| 功能 | 说明 |
| --- | --- |
| 🪟 透明置顶小窗 | 无边框透明窗口，悬浮桌面，不抢焦点 |
| 🖱️ 拖拽移动 | 按住角色拖动，位置自动记忆 |
| 💬 单击台词 | 随机卖萌台词（"咕噜咕噜……今天的鱼尾也很柔顺呢～"） |
| 🎭 双击换动作 | 待机 → 开心 → 睡觉 → 游泳，各有专属动画与音效级滤镜 |
| 📋 右键菜单 | 切换动作 / 总在最前 / 大小(小中大) / 回到右下角 / 退出 |
| 📊 头顶工作进度条 | **与 DSH 会话任务实时联动**：显示百分比 + 当前任务名，任务全部完成时变绿并开心庆祝 |
| 🫧 常驻动画 | 上下漂浮、轻微摇摆、鱼尾旁缓缓升起的小气泡 |
| 🧭 智能避让 | 自动检测 DSH 对话窗口，重叠时自动挪到空白角落，绝不挡对话 |

## 🔧 工作原理

- **插件**：Cordis 插件（`lib/index.js`），dsh web 启动时自动拉起桌宠进程，
  退出时自动关闭；带 PID 文件幂等，不会重复启动。
- **桌宠进程**：独立 Electron 应用（`app/`），由官方 Electron 运行时启动
  （DSH 自带 exe 被深度定制，不能当通用 Electron 使用，插件会自动查找
  `D:\work\electron-dist\electron.exe`，可用环境变量 `DSH_PET_ELECTRON` 指定）。
- **进度联动**：轮询 DSH 会话日志（`session.jsonl.zstd`）中最后一次
  `todo/write` 事件，`进度 = (已完成 + 0.5×进行中) / 总数 × 100%`。

## 📥 安装

### 方式一：指令安装（推荐）

在 DSH 命令行执行：

```bash
dsh plugin --profile web add github:nikoniko258/ciallo
```

安装完成后**重启 DSH Desktop**，桌宠即会自动出现在桌面右下角。

### 方式二：本地一键脚本

克隆本仓库后，右键以 PowerShell 运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File install.ps1
```

脚本会把插件拷贝到 `%USERPROFILE%\.dsh\profiles\web\node_modules\` 并在
`cordis.patch.yml` 注册，重启 DSH 后生效。

### 方式三：手动安装

1. 把本仓库拷贝为 `%USERPROFILE%\.dsh\profiles\web\node_modules\dsh-desktop-pet`
2. 在 `%USERPROFILE%\.dsh\profiles\web\cordis.patch.yml` 追加：

```yaml
- insert:
    - id: desktop-pet
      name: 'dsh-desktop-pet'
```

3. 重启 DSH Desktop。

## 🎮 使用

| 操作 | 效果 |
| --- | --- |
| 左键拖动 | 移动位置（自动记忆） |
| 单击 | 随机台词 |
| 双击 | 切换动作：待机 → 开心 → 睡觉 → 游泳 |
| 右键 | 菜单：动作 / 总在最前 / 大小 / 回到右下角 / 退出 |

## ⚙️ 配置（环境变量）

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `DSH_PET_ELECTRON` | Electron 可执行文件路径 | `D:\work\electron-dist\electron.exe`（自动查找） |
| `DSH_PET_APP_DIR` | 桌宠应用目录 | 插件包内 `app/` |
| `DSH_PET_USERDATA` | 桌宠设置/位置数据目录 | D 盘开发目录或系统默认 |
| `DSH_PET_NODE` | DSH bundled node.exe（进度解析用） | 自动查找 |

## ❓ 常见问题

- **重启后桌宠没出现**：查看 dsh web 日志是否提示找不到 Electron 可执行文件
  或桌宠应用目录。
- **进度条一直"待命"**：确认当前会话有任务列表（agent 使用 todo_write 维护），
  且 DSH 安装目录未变动。
- **想彻底卸载**：右键桌宠 → 退出，再删除 profile 下的插件目录与
  `cordis.patch.yml` 中的注册行。

## 📄 License

[MIT](LICENSE)
