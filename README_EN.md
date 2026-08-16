# dsh-desktop-pet — Desktop Pet Plugin for DSH

[![awesome · DSH plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

A desktop pet for **DeepSeek Harness**: a gentle **blue-haired mermaid maid**
floats in a transparent, always-on-top window at the corner of your desktop,
keeps you company, and reports your work progress in real time.

![preview](preview.png)

## Character

Based on an anime illustration: long **blue hair**, **blue eyes**, a **white
lace headband**, a **white-and-navy maid dress** (bow at the waist, floral
skirt patterns), white stockings, and a **mermaid tail** — a kind, smiling
mermaid maid from the deep sea.

## Features

- **Transparent always-on-top window** — frameless, floats above the desktop
- **Drag to move** — position is remembered automatically
- **Click to chat** — random cute lines ("Glub glub… my tail is silky today~")
- **Double-click to switch moods** — idle → happy → sleepy → swimming
- **Right-click menu** — moods / always-on-top / size (S/M/L) / back to
  bottom-right / quit
- **Live progress bar above her head** — synced with DSH session todos:
  percentage + current task name; turns green with a happy celebration when
  all tasks are done
- **Ambient animation** — floating, gentle swaying, rising bubbles
- **Smart avoidance** — detects the DSH window and automatically moves to a
  free corner so she never covers your chat

## Install

### CLI (recommended)

```bash
dsh plugin --profile web add github:nikoniko258/ciallo
```

Restart DSH Desktop and the pet appears at the bottom-right corner.

### Local script

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File install.ps1
```

### Manual

Copy this repo to `%USERPROFILE%\.dsh\profiles\web\node_modules\dsh-desktop-pet`
and append to `cordis.patch.yml`:

```yaml
- insert:
    - id: desktop-pet
      name: 'dsh-desktop-pet'
```

Then restart DSH Desktop.

## Usage

| Action | Effect |
| --- | --- |
| Drag | Move (position remembered) |
| Click | Random line |
| Double-click | Cycle mood: idle → happy → sleepy → swimming |
| Right-click | Menu: mood / always-on-top / size / back to corner / quit |

## Env vars

| Var | Description | Default |
| --- | --- | --- |
| `DSH_PET_ELECTRON` | Electron executable path | auto-detected (`D:\work\electron-dist\electron.exe`) |
| `DSH_PET_APP_DIR` | Pet app directory | bundled `app/` |
| `DSH_PET_USERDATA` | Settings / position data dir | D-drive dev dir or system default |
| `DSH_PET_NODE` | DSH bundled node.exe (progress parser) | auto-detected |

## License

[MIT](LICENSE)
