# Copilot

**English** · [Русский](README.ru.md) · [Українська](README.uk.md) · [简体中文](README.zh.md)

<p>
  <a href="https://github.com/Magerko/copilot/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/Magerko/copilot?style=for-the-badge&amp;label=Stars&amp;labelColor=1f2430&amp;logo=github&amp;color=f5b301"></a>
  <a href="https://github.com/Magerko/copilot/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/Magerko/copilot/total?style=for-the-badge&amp;label=Downloads&amp;labelColor=1f2430&amp;color=2ea44f"></a>
  <a href="https://github.com/Magerko/copilot/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/Magerko/copilot?style=for-the-badge&amp;label=Release&amp;labelColor=1f2430&amp;color=3b82f6"></a>
  <a href="https://github.com/Magerko/copilot/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Magerko/copilot/ci.yml?branch=main&amp;style=for-the-badge&amp;label=CI&amp;labelColor=1f2430&amp;logo=githubactions&amp;logoColor=white"></a>
  <br>
  <a href="https://github.com/Magerko/copilot/forks"><img alt="Forks" src="https://img.shields.io/github/forks/Magerko/copilot?style=for-the-badge&amp;label=Forks&amp;labelColor=1f2430&amp;color=8b5cf6"></a>
  <a href="https://github.com/Magerko/copilot/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/Magerko/copilot/main?style=for-the-badge&amp;label=Last%20commit&amp;labelColor=1f2430&amp;color=0ea5e9"></a>
  <a href="https://github.com/Magerko/copilot/releases/latest"><img alt="Platform" src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-64748b?style=for-the-badge&amp;label=Platform&amp;labelColor=1f2430&amp;color=64748b"></a>
  <a href="https://github.com/Magerko/copilot/blob/main/LICENSE"><img alt="License" src="https://img.shields.io/github/license/Magerko/copilot?style=for-the-badge&amp;label=License&amp;labelColor=1f2430&amp;color=64748b"></a>
</p>

Listens to a conversation, transcribes speech locally, notices questions and shows a short
answer in a small overlay, grounded in the documents you uploaded. Windows; macOS on Apple Silicon is experimental (see below).

## Features
- Local speech recognition (whisper.cpp): audio never goes to the network and is never written to disk.
- Answer model of your choice: local (Ollama, LM Studio) or cloud with your own key
  (OpenAI, Anthropic, Gemini, AnyModel, any OpenAI-compatible server). Keys are stored with DPAPI.
- Answers rely only on the uploaded documents; anything not found is marked `[not in CV]` (in the answer language).
- A snapshot of a selected screen area → a vision model or local OCR.
- The overlay never takes focus, fits its height automatically and has adjustable transparency.
- Windows can be excluded from screen capture (the Windows flag SetWindowDisplayAffinity;
  not every capture program honours it).
- The other person's audio can come from all of Windows or from a specific playback device.
- Interface in English, Russian, Ukrainian and Simplified Chinese; speech recognition in Russian, Ukrainian and English.
- Interview type in a profile: HR / behavioral, Backend, Frontend, DevOps / SRE, QA / testing, System Design, Coding interview, Work meeting.
- Minimize to tray, emergency stop, resume the previous session.
- Spending tracking for paid models and limits in the settings. Offline mode blocks external calls.
- No account and no server of our own.

## Screenshots
The screenshots show the Russian interface.

![Main screen](docs/screenshots/dashboard.png)

| Overlay | Transparent background |
|---|---|
| ![Overlay](docs/screenshots/overlay-answer.png) | ![Transparent](docs/screenshots/overlay-transparent.png) |

| Onboarding | Consent |
|---|---|
| ![Onboarding](docs/screenshots/onboarding.png) | ![Consent](docs/screenshots/consent.png) |

| Providers | Privacy |
|---|---|
| ![Providers](docs/screenshots/settings-providers.png) | ![Privacy](docs/screenshots/settings-privacy.png) |

## System requirements
- Windows 10 or 11, 64-bit. Hiding windows from screen capture needs Windows 10 2004 or newer.
- A CPU with AVX: the Windows builds of whisper.cpp do not start without it.
- Microsoft Visual C++ Redistributable 2015–2022 (x64) — `vc_redist.x64.exe` from Microsoft.
- Memory: about 450 MB for the app itself when idle, plus the speech recognition server while
  it runs (see the table below). The server stops after 3 minutes without work.
- Disk: the installer is about 170 MB (0.3.1 was 229 MB: it carried ONNX runtime libraries for other platforms); models and the engine are downloaded separately (see the table).
- Optional: an NVIDIA GPU for the "Maximum" option. The CUDA build of whisper.cpp ships its own
  CUDA runtime, only the NVIDIA driver is needed.
- Headphones are recommended: they keep the other person's voice out of your microphone.

## Speech recognition models
Measured on one computer: a 4.1 s phrase, 6 CPU threads, after warm-up, with the conversation
language set explicitly. Your numbers will differ with the CPU, GPU and phrase length.

| Option in the app | Model | Download | CPU | NVIDIA GPU (CUDA) | Server memory |
|---|---|---|---|---|---|
| Fast (CPU) | base | 148 MB + 9 MB engine | ≈0.6 s | 40–58 ms | ≈265 MB |
| More accurate (CPU) | small | 488 MB + 9 MB engine | ≈1.9 s | 83 ms | ≈660 MB |
| Maximum (NVIDIA GPU) | large-v3-turbo q5_0 | 574 MB + 685 MB CUDA engine (≈1.2 GB unpacked) | ≈10 s, not usable | 71–112 ms | ≈540 MB |

- "Mixed — auto-detect" language mode costs an extra pass: on the CPU base takes ≈1.2 s and small ≈4.2 s on the same phrase.
- On the GPU the first start of a model warms up for 13–27 s; after that it is fast.
- A later check of base with a fixed language gave 0.88–0.98 s on 2–10 s phrases.
- Every download is checked against a pinned SHA-256.

## Installation and SmartScreen
Download the installer from [Releases](https://github.com/Magerko/copilot/releases). It is not
code-signed yet, so Windows SmartScreen shows "Windows protected your PC" with an unknown publisher.
Click **More info → Run anyway**. Only download the installer from this repository's Releases page.

Data lives in `%APPDATA%\copilot` and is kept when you uninstall; keys are encrypted with DPAPI
under your Windows account and have to be entered again on another computer.

## macOS (experimental)
- Apple Silicon only (arm64), macOS 14.2 or newer. Intel Macs are not supported.
- Download the `.dmg` from [Releases](https://github.com/Magerko/copilot/releases).
- Speech recognition uses whisper.cpp from Homebrew: `brew install whisper-cpp`.
- The app is not signed by Apple. On the first launch open **System Settings → Privacy & Security** and press **Open Anyway**, or run `xattr -dr com.apple.quarantine /Applications/Copilot.app`.
- Permissions: **Microphone** and **Screen & System Audio Recording**. After installing a new version macOS may ask for them, and for Keychain access, again.
- Status: the build and launch were checked on a GitHub server; on a real Mac (M4 Pro) a user reported that permissions, sound and recognition of 0.3.1 work; newer versions have not been checked there. Please report problems in [Issues](https://github.com/Magerko/copilot/issues).
- Build: `npm ci && npm run dist:mac`.

## First run
1. Language → audio (microphone and system audio) → speech recognition (≈160 MB download).
2. Model: [Ollama](https://ollama.com) is picked up automatically, otherwise choose a provider and enter a key.
3. Profile and documents (PDF/DOCX/TXT).

## Keyboard shortcuts
| | |
|---|---|
| Show / hide the overlay | `Ctrl+Alt+H` |
| Answer now | `Ctrl+Alt+Enter` |
| Pause / resume | `Ctrl+Alt+L` |
| Capture a screen region | `Ctrl+Alt+S` |
| Deep dive | `Ctrl+Alt+E` |
| Emergency stop | `Ctrl+Alt+Backspace` |

Shortcuts are recorded by the physical key, so you can set them in any keyboard layout.

**Answer now** takes the question being spoken at that moment: it waits for a short pause (no longer than 2 s) and for recognition. An answer already shown is not rewritten: a new question waits. With auto-answer it is answered after a 20 s reading window; without auto-answer, press the key.

## FAQ
**"whisper-server exited on startup" with any model.**
Usually one of these:
- Microsoft Visual C++ Redistributable 2015–2022 (x64) is missing — install it and restart the app.
- The CPU has no AVX — local recognition will not run on this computer; you can type questions instead.
- An antivirus blocked or quarantined `whisper-server.exe` — add the app folder to its exclusions.
- The local port is blocked by a firewall or another copy of the app.

Since 0.3.0 the app checks this before downloading a model and says what exactly is wrong. If it
still fails, open **Settings → Diagnostics**, press **Copy diagnostics report** and attach it to an
issue (or press **Report a problem on GitHub**). The report contains versions, hardware, the
recognition state and a technical log — no keys and no conversation text.

**The other person cannot be heard.**
In **Settings → Speech & audio** choose the playback device the call goes to (headphones, speakers,
a virtual mixer channel such as Chat in SteelSeries Sonar) and use **Can it hear the other person?**
to check. "Automatic" captures all Windows audio, as before.
If `loopback.exe` does not start, the session switches to all Windows audio by itself and shows the reason; the selected device is not changed in the settings. If the selected device is unplugged, the app waits for it and does not switch to all audio.

**Recognition is slow.**
Set the conversation language explicitly instead of "Mixed", use the "Fast (CPU)" model or an
NVIDIA GPU. "End of phrase → Faster" sends the phrase after a 0.4 s pause instead of 0.7 s, but a
question with a pause in it may be split.

**Is the overlay invisible during screen sharing?**
Not guaranteed. The protection is a Windows flag that only some capture programs honour. Check
it with a second device before relying on it — the steps are in **Settings → Overlay**.

**Does audio leave the computer?**
No. Speech is recognised locally. Only the text of the question, recent transcript and relevant
document excerpts go to the answer model, and only if you chose a cloud model and allowed it.

**How do I change the interface language?**
**Settings → Overlay → Interface language.** On first start the app follows the Windows language
and falls back to English.

## Feedback
- Bugs and ideas: [GitHub Issues](https://github.com/Magerko/copilot/issues). For a bug, attach the
  diagnostics report from **Settings → Diagnostics**.
- Pull requests are welcome; please keep one change per PR and run `npm run typecheck` and `npm test`.
- Translations: the Ukrainian and Chinese texts have not been proofread by native speakers yet.
  Corrections to `src/shared/i18n/dict.ts` are very welcome.
- Telegram: [@magerdev1](https://t.me/magerdev1)

## For developers
```powershell
npm install
npm test
npm run dev       # development
npm run dist      # installer in release/
```
On a Mac: `npm ci && npm run dist:mac` (the `.dmg` appears in `release/`).
The playback capture helper is compiled with the C# compiler of .NET Framework 4, which ships with Windows.
Architecture and decisions are in `docs/pipeline/`.

## Contacts
- Telegram: [@magerdev1](https://t.me/magerdev1)
- GitHub: <https://github.com/Magerko/copilot>
