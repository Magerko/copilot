# Copilot

[English](README.md) · [Русский](README.ru.md) · [Українська](README.uk.md) · **简体中文**

<p>
  <a href="https://github.com/Magerko/copilot/stargazers"><img alt="星标" src="https://img.shields.io/github/stars/Magerko/copilot?style=for-the-badge&amp;label=%E6%98%9F%E6%A0%87&amp;labelColor=1f2430&amp;logo=github&amp;color=f5b301"></a>
  <a href="https://github.com/Magerko/copilot/releases"><img alt="下载" src="https://img.shields.io/github/downloads/Magerko/copilot/total?style=for-the-badge&amp;label=%E4%B8%8B%E8%BD%BD&amp;labelColor=1f2430&amp;color=2ea44f"></a>
  <a href="https://github.com/Magerko/copilot/releases/latest"><img alt="版本" src="https://img.shields.io/github/v/release/Magerko/copilot?style=for-the-badge&amp;label=%E7%89%88%E6%9C%AC&amp;labelColor=1f2430&amp;color=3b82f6"></a>
  <a href="https://github.com/Magerko/copilot/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Magerko/copilot/ci.yml?branch=main&amp;style=for-the-badge&amp;label=CI&amp;labelColor=1f2430&amp;logo=githubactions&amp;logoColor=white"></a>
  <br>
  <a href="https://github.com/Magerko/copilot/forks"><img alt="复刻" src="https://img.shields.io/github/forks/Magerko/copilot?style=for-the-badge&amp;label=%E5%A4%8D%E5%88%BB&amp;labelColor=1f2430&amp;color=8b5cf6"></a>
  <a href="https://github.com/Magerko/copilot/commits/main"><img alt="最近更新" src="https://img.shields.io/github/last-commit/Magerko/copilot/main?style=for-the-badge&amp;label=%E6%9C%80%E8%BF%91%E6%9B%B4%E6%96%B0&amp;labelColor=1f2430&amp;color=0ea5e9"></a>
  <a href="https://github.com/Magerko/copilot/releases/latest"><img alt="平台" src="https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows%20%7C%20macOS-64748b?style=for-the-badge&amp;label=%E5%B9%B3%E5%8F%B0&amp;labelColor=1f2430&amp;color=64748b"></a>
  <a href="https://github.com/Magerko/copilot/blob/main/LICENSE"><img alt="许可证" src="https://img.shields.io/github/license/Magerko/copilot?style=for-the-badge&amp;label=%E8%AE%B8%E5%8F%AF%E8%AF%81&amp;labelColor=1f2430&amp;color=64748b"></a>
</p>

聆听对话，在本地识别语音，发现问题，并在一个小悬浮窗中给出简短回答 —— 回答以您上传的文档为依据。适用于 Windows；Apple Silicon 上的 macOS 版为实验性（见下文）。

## 功能
- 本地语音识别（whisper.cpp）：音频不会发送到网络，也不会写入磁盘。
- 回答模型可自选：本地模型（Ollama、LM Studio）或使用您自己密钥的云端模型
  （OpenAI、Anthropic、Gemini、AnyModel、任何 OpenAI 兼容服务器）。密钥通过 DPAPI 保存。
- 回答只依据已上传的文档；找不到的内容会标记为 `[not in CV]`（使用回答语言）。
- 截取所选屏幕区域 → 视觉模型或本地 OCR。
- 悬浮窗从不抢占焦点，自动适应高度，透明度可调。
- 可以将窗口排除在屏幕捕获之外（Windows 标志 SetWindowDisplayAffinity；并非所有捕获程序都遵守）。
- 对方的声音可以来自 Windows 全部音频，也可以来自指定的播放设备。
- 界面支持英语、俄语、乌克兰语和简体中文；语音识别支持俄语、乌克兰语和英语。
- 档案中的面试类型：HR / 行为面试、Backend、Frontend、DevOps / SRE、QA / 测试、System Design、编程面试、工作会议。
- 最小化到托盘、紧急停止、继续上次会话。
- 统计付费模型的花费，并可在设置中设定上限。离线模式会阻止外部调用。
- 无需帐户，也没有我们自己的服务器。

## 截图
截图中是俄语界面。

![主界面](docs/screenshots/dashboard.png)

| 悬浮窗 | 透明背景 |
|---|---|
| ![悬浮窗](docs/screenshots/overlay-answer.png) | ![透明](docs/screenshots/overlay-transparent.png) |

| 首次设置 | 同意 |
|---|---|
| ![首次设置](docs/screenshots/onboarding.png) | ![同意](docs/screenshots/consent.png) |

| 提供商 | 隐私 |
|---|---|
| ![提供商](docs/screenshots/settings-providers.png) | ![隐私](docs/screenshots/settings-privacy.png) |

## 系统要求
- Windows 10 或 11，64 位。将窗口从屏幕捕获中隐藏需要 Windows 10 2004 或更高版本。
- 支持 AVX 的处理器：没有 AVX，Windows 版 whisper.cpp 无法启动。
- Microsoft Visual C++ Redistributable 2015–2022 (x64) —— 来自 Microsoft 官网的 `vc_redist.x64.exe`。
- 内存：应用本身空闲时约 450 MB，另加运行中的语音识别服务器（见下表）。服务器空闲 3 分钟后自动停止。
- 磁盘：安装程序约 170 MB（0.3.1 版为 229 MB：其中包含其他平台的 ONNX 库）；模型和引擎单独下载（见下表）。
- 可选：用于“最高”选项的 NVIDIA 显卡。whisper.cpp 的 CUDA 版本自带 CUDA 运行库，只需安装 NVIDIA 驱动。
- 建议使用耳机：这样对方的声音不会进入您的麦克风。

## 语音识别模型
在一台电脑上测得：4.1 秒的语句，6 个 CPU 线程，预热之后，并明确指定了对话语言。
您的结果会因处理器、显卡和语句长度而不同。

| 应用中的选项 | 模型 | 下载 | CPU | NVIDIA 显卡（CUDA） | 服务器内存 |
|---|---|---|---|---|---|
| 快速（CPU） | base | 148 MB + 9 MB 引擎 | ≈0.6 秒 | 40–58 毫秒 | ≈265 MB |
| 更准确（CPU） | small | 488 MB + 9 MB 引擎 | ≈1.9 秒 | 83 毫秒 | ≈660 MB |
| 最高（NVIDIA 显卡） | large-v3-turbo q5_0 | 574 MB + 685 MB CUDA 引擎（解压后约 1.2 GB） | ≈10 秒，不可用 | 71–112 毫秒 | ≈540 MB |

- “混合 — 自动检测”语言模式会多做一遍识别：同一语句在 CPU 上 base 约 1.2 秒，small 约 4.2 秒。
- 在显卡上，模型第一次启动需要预热 13–27 秒，之后速度很快。
- 之后对指定语言的 base 再次测量：2–10 秒的语句耗时 0.88–0.98 秒。
- 每次下载都会与固定的 SHA-256 校验值比对。

## 安装与 SmartScreen
请从 [Releases](https://github.com/Magerko/copilot/releases) 页面下载安装程序。安装程序目前还没有
代码签名，因此 Windows SmartScreen 会显示“Windows 已保护你的电脑”以及未知发布者。
请点击 **更多信息 → 仍要运行**。请只从本仓库的 Releases 页面下载安装程序。

数据保存在 `%APPDATA%\copilot`，卸载时不会删除；密钥使用您的 Windows 帐户通过 DPAPI 加密，
换到另一台电脑需要重新输入。

## macOS（实验性）
- 仅支持 Apple Silicon（arm64），需要 macOS 14.2 或更高版本。不支持 Intel Mac。
- 从 [Releases](https://github.com/Magerko/copilot/releases) 页面下载 `.dmg`。
- 语音识别使用 Homebrew 的 whisper.cpp：`brew install whisper-cpp`。
- 应用未经 Apple 签名。首次启动时，请打开 **系统设置 → 隐私与安全性** 并点击 **“仍要打开”**，或运行 `xattr -dr com.apple.quarantine /Applications/Copilot.app`。
- 权限：**“麦克风”** 和 **“屏幕与系统音频录制”**。安装新版本后，macOS 可能会再次请求这些权限以及钥匙串访问权限。
- 状态：构建和启动已在 GitHub 服务器上验证；有用户报告 0.3.1 的权限、声音和语音识别在真实的 Mac（M4 Pro）上可用；更新的版本尚未在真机上验证。如有问题，请在 [Issues](https://github.com/Magerko/copilot/issues) 中反馈。
- 构建：`npm ci && npm run dist:mac`。

## 首次运行
1. 语言 → 音频（麦克风和系统音频）→ 语音识别（下载约 160 MB）。
2. 模型：[Ollama](https://ollama.com) 会被自动识别，否则请选择提供商并输入密钥。
3. 档案与文档（PDF/DOCX/TXT）。

## 快捷键
| | |
|---|---|
| 显示 / 隐藏提示 | `Ctrl+Alt+H` |
| 立即回答 | `Ctrl+Alt+Enter` |
| 暂停 / 继续 | `Ctrl+Alt+L` |
| 屏幕区域截图 | `Ctrl+Alt+S` |
| 详细 | `Ctrl+Alt+E` |
| 紧急停止 | `Ctrl+Alt+Backspace` |

快捷键按物理按键记录，因此在任何键盘布局下都可以设置。

**立即回答** 会取此刻正在说的问题：等待一个短暂的停顿（不超过 2 秒）和识别完成。已显示的回答不会被改写：新问题会等待。开启自动回答时，在 20 秒阅读窗口之后回答；未开启自动回答时，请按该快捷键。

## 常见问题
**选择任何模型都提示“whisper-server 启动时退出”。**
通常是以下原因之一：
- 缺少 Microsoft Visual C++ Redistributable 2015–2022 (x64) —— 安装后重启应用。
- 处理器不支持 AVX —— 此电脑无法使用本地语音识别；可以改为输入文字提问。
- 杀毒软件阻止了 `whisper-server.exe` 或将其隔离 —— 请将应用文件夹加入例外。
- 本地端口被防火墙或应用的另一个副本占用。

从 0.3.0 版开始，应用会在下载模型之前检查这些情况，并说明具体问题。如果仍然失败，
请打开 **设置 → 诊断**，点击 **复制诊断报告** 并附在 issue 中（或点击 **在 GitHub 上报告问题**）。
报告包含版本、硬件、语音识别状态和技术日志 —— 不含密钥和对话文本。

**听不到对方的声音。**
在 **设置 → 语音与音频** 中选择通话所用的播放设备（耳机、扬声器、虚拟混音器通道，例如
SteelSeries Sonar 中的 Chat），并用 **能听到对方吗？** 按钮检查。“自动”会像以前一样捕获 Windows 的全部声音。
如果 `loopback.exe` 无法启动，会话会自动改为捕获 Windows 的全部声音并显示原因；设置中所选的设备不会改变。如果所选设备被断开，应用会等待它，而不会切换到全部声音。

**语音识别很慢。**
明确指定对话语言而不是“混合”，选择“快速（CPU）”模型或使用 NVIDIA 显卡。
“句末判定 → 更快”会在停顿 0.4 秒（而不是 0.7 秒）后发送语句，但中间有停顿的问题可能会被拆开。

**屏幕共享时悬浮窗是不可见的吗？**
不能保证。这种保护是一个 Windows 标志，只有部分捕获程序会遵守。在依赖它之前，请用第二台设备
检查 —— 步骤见 **设置 → 提示窗口**。

**音频会离开电脑吗？**
不会。语音在本地识别。只有问题文本、最近的转录和相关的文档片段会发送给回答模型，
而且仅当您选择了云端模型并允许发送时才会发送。

**如何更改界面语言？**
**设置 → 提示窗口 → 界面语言。** 首次启动时，应用会使用 Windows 的语言，不支持时使用英语。

## 反馈
- 错误和建议：[GitHub Issues](https://github.com/Magerko/copilot/issues)。报告错误时，请附上
  **设置 → 诊断** 中的诊断报告。
- 欢迎提交 Pull Request：每个 PR 只包含一项更改，提交前请运行 `npm run typecheck` 和 `npm test`。
- 翻译：乌克兰语和中文文本尚未经过母语人士校对。非常欢迎修正 `src/shared/i18n/dict.ts`。
- Telegram：[@magerdev1](https://t.me/magerdev1)

## 开发者
```powershell
npm install
npm test
npm run dev       # 开发
npm run dist      # 安装程序输出到 release/
```
在 Mac 上：`npm ci && npm run dist:mac`（`.dmg` 输出到 `release/`）。
播放设备音频捕获助手使用 Windows 自带的 .NET Framework 4 C# 编译器构建。
架构与决策见 `docs/pipeline/`。

## 联系方式
- Telegram：[@magerdev1](https://t.me/magerdev1)
- GitHub：<https://github.com/Magerko/copilot>
