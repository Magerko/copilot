// Russian source text → [English, Ukrainian, Simplified Chinese]. Grouped by the folder that uses a key first.
// tests/i18n.test.ts fails if a key used in src/ is missing here or unused, or if a translation is empty or loses a placeholder.
export const DICT: Record<string, [en: string, uk: string, zh: string]> = {
  // main/asr
  'Base — быстрая, для CPU': ['Base — fast, for CPU', 'Base — швидка, для CPU', 'Base — 快速，适合 CPU'],
  'Small — точнее, медленнее на CPU': ['Small — more accurate, slower on CPU', 'Small — точніша, повільніша на CPU', 'Small — 更准确，CPU 上较慢'],
  'Large v3 Turbo — лучшая точность, нужна NVIDIA': [
    'Large v3 Turbo — best accuracy, needs NVIDIA',
    'Large v3 Turbo — найкраща точність, потрібна NVIDIA',
    'Large v3 Turbo — 准确度最高，需要 NVIDIA'
  ],
  'Неизвестная модель {name}': ['Unknown model {name}', 'Невідома модель {name}', '未知模型 {name}'],
  'Контрольная сумма модели не совпала ({v}…) — файл удалён': [
    'Model checksum mismatch ({v}…) — the file was deleted',
    'Контрольна сума моделі не збіглася ({v}…) — файл видалено',
    '模型校验和不匹配（{v}…）— 文件已删除'
  ],
  'Контрольная сумма архива не совпала ({v}…) — файл удалён': [
    'Archive checksum mismatch ({v}…) — the file was deleted',
    'Контрольна сума архіву не збіглася ({v}…) — файл видалено',
    '压缩包校验和不匹配（{v}…）— 文件已删除'
  ],
  'В архиве нет whisper-server.exe': ['whisper-server.exe is missing from the archive', 'В архіві немає whisper-server.exe', '压缩包中没有 whisper-server.exe'],
  'Загрузка не удалась: HTTP {status}': ['Download failed: HTTP {status}', 'Завантаження не вдалося: HTTP {status}', '下载失败：HTTP {status}'],
  '{cmd} завершился с кодом {code}': ['{cmd} exited with code {code}', '{cmd} завершився з кодом {code}', '{cmd} 退出，代码 {code}'],
  'Не установлен движок распознавания': ['The recognition engine is not installed', 'Рушій розпізнавання не встановлено', '未安装语音识别引擎'],
  'Нет модели {v}': ['Model {v} is missing', 'Немає моделі {v}', '缺少模型 {v}'],
  'Распознавание остановилось (код {code}): {hint}': [
    'Speech recognition stopped (code {code}): {hint}',
    'Розпізнавання зупинилося (код {code}): {hint}',
    '语音识别已停止（代码 {code}）：{hint}'
  ],
  'Распознавание остановилось (код {code}) — перезапуск': [
    'Speech recognition stopped (code {code}) — restarting',
    'Розпізнавання зупинилося (код {code}) — перезапуск',
    '语音识别已停止（代码 {code}）— 正在重启'
  ],
  'Распознавание не ответило за {s} с — перезапуск': [
    'Speech recognition did not respond within {s} s — restarting',
    'Розпізнавання не відповіло за {s} с — перезапуск',
    '语音识别 {s} 秒内无响应 — 正在重启'
  ],
  'Распознавание не успевает за речью, пропущено фраз: {n}. Выберите модель поменьше или движок CUDA в «Настройки → Распознавание».': [
    'Speech recognition cannot keep up, phrases skipped: {n}. Choose a smaller model or the CUDA engine in «Settings → Recognition».',
    'Розпізнавання не встигає за мовленням, пропущено фраз: {n}. Виберіть меншу модель або рушій CUDA у «Налаштування → Розпізнавання».',
    '语音识别跟不上语速，已跳过 {n} 句。请在“设置 → 语音识别”中选择更小的模型或 CUDA 引擎。'
  ],
  'Не найден Microsoft Visual C++ Redistributable 2015–2022 (x64): без него whisper-server не запустится. Установите его с сайта Microsoft (vc_redist.x64.exe) и повторите.':
    [
      'Microsoft Visual C++ Redistributable 2015–2022 (x64) was not found: whisper-server will not start without it. Install it from Microsoft (vc_redist.x64.exe) and try again.',
      'Не знайдено Microsoft Visual C++ Redistributable 2015–2022 (x64): без нього whisper-server не запуститься. Установіть його з сайту Microsoft (vc_redist.x64.exe) і спробуйте ще раз.',
      '未找到 Microsoft Visual C++ Redistributable 2015–2022 (x64)：缺少它 whisper-server 无法启动。请从 Microsoft 官网安装（vc_redist.x64.exe）后重试。'
    ],
  'Процессор не поддерживает AVX: сборки whisper.cpp для Windows на нём, скорее всего, не запустятся. Распознавание речи на этом компьютере недоступно — вопросы можно вводить текстом.':
    [
      'The CPU does not support AVX: the Windows builds of whisper.cpp will most likely not run on it. Speech recognition is unavailable on this computer — you can type questions instead.',
      'Процесор не підтримує AVX: збірки whisper.cpp для Windows на ньому, найімовірніше, не запустяться. Розпізнавання мовлення на цьому комп’ютері недоступне — питання можна вводити текстом.',
      '处理器不支持 AVX：Windows 版 whisper.cpp 很可能无法在其上运行。此电脑无法使用语音识别 — 可以改为输入文字提问。'
    ],
  'Не удалось открыть локальный порт на 127.0.0.1: распознавание работает как локальный сервер. Проверьте, не блокирует ли антивирус или файрвол локальные подключения.':
    [
      'Could not open a local port on 127.0.0.1: speech recognition runs as a local server. Check whether an antivirus or firewall blocks local connections.',
      'Не вдалося відкрити локальний порт на 127.0.0.1: розпізнавання працює як локальний сервер. Перевірте, чи не блокує антивірус або файрвол локальні підключення.',
      '无法在 127.0.0.1 上打开本地端口：语音识别以本地服务器方式运行。请检查杀毒软件或防火墙是否阻止了本地连接。'
    ],
  'Пробный запуск whisper-server не удался': ['A test run of whisper-server failed', 'Пробний запуск whisper-server не вдався', 'whisper-server 试运行失败'],
  'модель Silero не найдена: {modelPath}': ['Silero model not found: {modelPath}', 'модель Silero не знайдено: {modelPath}', '未找到 Silero 模型：{modelPath}'],
  'не хватает Microsoft Visual C++ Redistributable (x64) — установите его с сайта Microsoft и перезапустите': [
    'Microsoft Visual C++ Redistributable (x64) is missing — install it from Microsoft and restart',
    'бракує Microsoft Visual C++ Redistributable (x64) — встановіть його з сайту Microsoft і перезапустіть',
    '缺少 Microsoft Visual C++ Redistributable (x64) — 请从 Microsoft 官网安装后重启'
  ],
  'процессор, похоже, без нужных инструкций (AVX) — на старом CPU whisper.cpp может не запускаться': [
    'the CPU seems to lack the required instructions (AVX) — whisper.cpp may not run on an old CPU',
    'процесор, схоже, без потрібних інструкцій (AVX) — на старому CPU whisper.cpp може не запускатися',
    '处理器似乎缺少所需指令（AVX）— whisper.cpp 可能无法在旧 CPU 上运行'
  ],
  'ошибка CUDA/видеокарты — обновите драйвер NVIDIA или выберите CPU-движок в «Настройки → Распознавание»': [
    'CUDA/GPU error — update the NVIDIA driver or choose the CPU engine in «Settings → Recognition»',
    'помилка CUDA/відеокарти — оновіть драйвер NVIDIA або виберіть CPU-рушій у «Налаштування → Розпізнавання»',
    'CUDA/显卡错误 — 请更新 NVIDIA 驱动，或在“设置 → 语音识别”中选择 CPU 引擎'
  ],
  'файл модели повреждён или несовместим — удалите и скачайте модель заново': [
    'the model file is corrupt or incompatible — delete it and download the model again',
    'файл моделі пошкоджений або несумісний — видаліть і завантажте модель знову',
    '模型文件已损坏或不兼容 — 请删除后重新下载模型'
  ],
  'порт занят другим процессом — закройте лишние копии и попробуйте снова': [
    'the port is used by another process — close extra copies and try again',
    'порт зайнятий іншим процесом — закрийте зайві копії і спробуйте знову',
    '端口被其他进程占用 — 请关闭多余的副本后重试'
  ],
  'аварийное завершение (access violation) — возможно, повреждён движок или модель; переустановите распознавание': [
    'crashed (access violation) — the engine or model may be damaged; reinstall recognition',
    'аварійне завершення (access violation) — можливо, пошкоджено рушій або модель; перевстановіть розпізнавання',
    '异常退出（access violation）— 引擎或模型可能已损坏，请重新安装语音识别'
  ],
  'запуск заблокирован (антивирус или права доступа) — добавьте папку приложения в исключения': [
    'launch blocked (antivirus or permissions) — add the app folder to the exclusions',
    'запуск заблоковано (антивірус або права доступу) — додайте папку застосунку у винятки',
    '启动被阻止（杀毒软件或权限）— 请将应用文件夹加入例外'
  ],
  'Не удалось запустить whisper-server ({code}): {hint}': [
    'Could not start whisper-server ({code}): {hint}',
    'Не вдалося запустити whisper-server ({code}): {hint}',
    '无法启动 whisper-server（{code}）：{hint}'
  ],
  'файл движка не найден — установите распознавание заново': [
    'the engine file was not found — install speech recognition again',
    'файл рушія не знайдено — установіть розпізнавання ще раз',
    '未找到引擎文件 — 请重新安装语音识别'
  ],
  'файл движка повреждён или заблокирован антивирусом — установите распознавание заново': [
    'the engine file is damaged or blocked by an antivirus — install speech recognition again',
    'файл рушія пошкоджено або заблоковано антивірусом — установіть розпізнавання ще раз',
    '引擎文件已损坏或被杀毒软件阻止 — 请重新安装语音识别'
  ],
  'whisper-server завершился при запуске': ['whisper-server exited on startup', 'whisper-server завершився під час запуску', 'whisper-server 启动时退出'],
  'whisper-server не ответил за 60 с': ['whisper-server did not respond within 60 s', 'whisper-server не відповів за 60 с', 'whisper-server 60 秒内无响应'],
  ' (код {exitCode})': [' (code {exitCode})', ' (код {exitCode})', '（代码 {exitCode}）'],
  ' — вывод: {v}': [' — output: {v}', ' — вивід: {v}', ' — 输出：{v}'],
  // macOS
  'Движок whisper-server не найден. Установите его в Терминале командой «brew install whisper-cpp» (нужен Homebrew, brew.sh), затем нажмите кнопку ещё раз.': [
    'The whisper-server engine was not found. Install it in Terminal with “brew install whisper-cpp” (needs Homebrew, brew.sh), then press the button again.',
    'Рушій whisper-server не знайдено. Установіть його в Терміналі командою «brew install whisper-cpp» (потрібен Homebrew, brew.sh), потім натисніть кнопку ще раз.',
    '未找到 whisper-server 引擎。请在“终端”中运行 brew install whisper-cpp 安装（需要 Homebrew，brew.sh），然后再次点击按钮。'
  ],
  'Сбой распознавания, потеряно фраз: {n}. Вопрос можно ввести вручную.': [
    'Speech recognition failed, phrases lost: {n}. You can type the question in.',
    'Збій розпізнавання, втрачено фраз: {n}. Питання можна ввести вручну.',
    '语音识别出错，已丢失 {n} 句。您可以手动输入问题。'
  ],
  'Распознавание не успевает за речью, пропущено фраз: {n}. Выберите модель поменьше в «Настройки → Распознавание».': [
    'Speech recognition cannot keep up, phrases skipped: {n}. Choose a smaller model in «Settings → Recognition».',
    'Розпізнавання не встигає за мовленням, пропущено фраз: {n}. Виберіть меншу модель у «Налаштування → Розпізнавання».',
    '语音识别跟不上语速，已跳过 {n} 句。请在“设置 → 语音识别”中选择更小的模型。'
  ],
  'не загрузилась библиотека whisper.cpp — переустановите движок в Терминале: brew reinstall whisper-cpp': [
    'a whisper.cpp library failed to load — reinstall the engine in Terminal: brew reinstall whisper-cpp',
    'не завантажилася бібліотека whisper.cpp — перевстановіть рушій у Терміналі: brew reinstall whisper-cpp',
    'whisper.cpp 的库加载失败 — 请在“终端”中重新安装引擎：brew reinstall whisper-cpp'
  ],
  'Быстрый': ['Fast', 'Швидкий', '快速'],
  '≈150 МБ': ['≈150 MB', '≈150 МБ', '≈150 MB'],
  'Самая лёгкая модель.': ['The lightest model.', 'Найлегша модель.', '最轻量的模型。'],
  'Точнее': ['More accurate', 'Точніше', '更准确'],
  '≈490 МБ': ['≈490 MB', '≈490 МБ', '≈490 MB'],
  'Медленнее, но лучше на акцентах.': ['Slower, but better with accents.', 'Повільніше, але краще з акцентами.', '较慢，但对口音识别更好。'],
  'Максимум': ['Maximum', 'Максимум', '最高'],
  '≈580 МБ': ['≈580 MB', '≈580 МБ', '≈580 MB'],
  'Large v3 Turbo — лучшая точность. Первый запуск прогревается.': [
    'Large v3 Turbo — the best accuracy. The first start warms up.',
    'Large v3 Turbo — найкраща точність. Перший запуск прогрівається.',
    'Large v3 Turbo — 准确度最高。首次启动需要预热。'
  ],
  'На macOS движок ставится отдельно, в Терминале:': [
    'On macOS the engine is installed separately, in Terminal:',
    'На macOS рушій установлюється окремо, у Терміналі:',
    '在 macOS 上需要在“终端”中单独安装引擎：'
  ],
  'Модель приложение скачает само.': ['The app downloads the model itself.', 'Модель застосунок завантажить сам.', '模型由应用自动下载。'],
  'нет доступа «Запись экрана и системного звука». Включите Copilot в Системных настройках → Конфиденциальность и безопасность и перезапустите приложение': [
    'no “Screen & System Audio Recording” access. Turn Copilot on in System Settings → Privacy & Security and restart the app',
    'немає доступу «Запис екрана й системного звуку». Увімкніть Copilot у Системних налаштуваннях → Приватність і безпека та перезапустіть застосунок',
    '没有“录屏与系统录音”权限。请在“系统设置 → 隐私与安全性”中打开 Copilot，然后重新启动应用'
  ],
  'macOS не отдаёт системный звук. Включите Copilot в Системных настройках → Конфиденциальность и безопасность → «Запись экрана и системного звука» и перезапустите приложение': [
    'macOS does not provide the system audio. Turn Copilot on in System Settings → Privacy & Security → “Screen & System Audio Recording” and restart the app',
    'macOS не віддає системний звук. Увімкніть Copilot у Системних налаштуваннях → Приватність і безпека → «Запис екрана й системного звуку» та перезапустіть застосунок',
    'macOS 未提供系统声音。请在“系统设置 → 隐私与安全性 → 录屏与系统录音”中打开 Copilot，然后重新启动应用'
  ],
  'нет доступа к микрофону. Включите Copilot в Системных настройках → Конфиденциальность и безопасность → «Микрофон»': [
    'no microphone access. Turn Copilot on in System Settings → Privacy & Security → Microphone',
    'немає доступу до мікрофона. Увімкніть Copilot у Системних налаштуваннях → Приватність і безпека → «Мікрофон»',
    '没有麦克风权限。请在“系统设置 → 隐私与安全性 → 麦克风”中打开 Copilot'
  ],
  'Запись экрана и системного звука': ['Screen & System Audio Recording', 'Запис екрана й системного звуку', '录屏与系统录音'],
  'Открыть Системные настройки: {pane}': ['Open System Settings: {pane}', 'Відкрити Системні налаштування: {pane}', '打开系统设置：{pane}'],
  'Нет доступа к микрофону: ваша речь не распознаётся.': [
    'No microphone access: your speech is not recognized.',
    'Немає доступу до мікрофона: ваше мовлення не розпізнається.',
    '没有麦克风权限：无法识别您的语音。'
  ],
  'Нет доступа «Запись экрана и системного звука»: без него не слышен собеседник и не работают снимки экрана.': [
    'No “Screen & System Audio Recording” access: without it the other person is not heard and screenshots do not work.',
    'Немає доступу «Запис екрана й системного звуку»: без нього не чути співрозмовника і не працюють знімки екрана.',
    '没有“录屏与系统录音”权限：听不到对方的声音，也无法截屏。'
  ],
  'Включите Copilot в списке и перезапустите приложение.': [
    'Turn Copilot on in the list and restart the app.',
    'Увімкніть Copilot у списку та перезапустіть застосунок.',
    '请在列表中打开 Copilot，然后重新启动应用。'
  ],
  'Тишина. Проверьте выбранный микрофон и его громкость в Системных настройках → Звук.': [
    'Silence. Check the selected microphone and its volume in System Settings → Sound.',
    'Тиша. Перевірте вибраний мікрофон і його гучність у Системних налаштуваннях → Звук.',
    '无声。请检查所选麦克风及其在“系统设置 → 声音”中的音量。'
  ],
  'Весь звук, который играет Mac. Нужен доступ «Запись экрана и системного звука».': [
    'Everything the Mac plays. Needs “Screen & System Audio Recording” access.',
    'Увесь звук, який грає Mac. Потрібен доступ «Запис екрана й системного звуку».',
    'Mac 播放的全部声音。需要“录屏与系统录音”权限。'
  ],
  'Если при проверке тишина, хотя звук играет, посмотрите, включён ли Copilot в этом списке.': [
    'If the check hears silence while sound is playing, see whether Copilot is on in this list.',
    'Якщо під час перевірки тиша, хоча звук грає, перевірте, чи ввімкнено Copilot у цьому списку.',
    '如果正在播放声音但检测为无声，请查看 Copilot 是否已在此列表中打开。'
  ],
  'Хранилище ключей (Связка ключей)': ['Key storage (Keychain)', 'Сховище ключів (В’язка ключів)', '密钥存储（钥匙串）'],
  'Ключи шифруются системой macOS под вашей учётной записью': [
    'Keys are encrypted by macOS under your user account',
    'Ключі шифруються системою macOS під вашим обліковим записом',
    '密钥由 macOS 使用您的用户帐户加密'
  ],
  'Системный флаг NSWindowSharingNone доступен. Результат зависит от способа захвата — проверьте у получателя: начните демонстрацию экрана и попросите собеседника сказать, видно ли окно подсказок.': [
    'The NSWindowSharingNone system flag is available. The result depends on the capture method — check on the receiving side: start screen sharing and ask the other person whether the hint window is visible.',
    'Системний прапорець NSWindowSharingNone доступний. Результат залежить від способу захоплення — перевірте в отримувача: почніть демонстрацію екрана й попросіть співрозмовника сказати, чи видно вікно підказок.',
    '系统标志 NSWindowSharingNone 可用。结果取决于捕获方式 — 请在接收方检查：开始屏幕共享，并让对方说明是否能看到提示窗口。'
  ],
  'Системное шифрование (Связка ключей) недоступно — ключ не сохранён': [
    'System encryption (Keychain) is unavailable — the key was not saved',
    'Системне шифрування (В’язка ключів) недоступне — ключ не збережено',
    '系统加密（钥匙串）不可用 — 密钥未保存'
  ],
  'Ключ шифруется macOS (Связка ключей) и не попадает в настройки, логи и экспорт.': [
    'The key is encrypted by macOS (Keychain) and never ends up in settings, logs or exports.',
    'Ключ шифрується macOS (В’язка ключів) і не потрапляє в налаштування, журнали й експорт.',
    '密钥由 macOS（钥匙串）加密，不会出现在设置、日志和导出中。'
  ],
  'ключ зашифрован': ['key encrypted', 'ключ зашифровано', '密钥已加密'],
  'Это системный флаг macOS (NSWindowSharingNone), и программы на ScreenCaptureKit могут его не учитывать. Он': [
    'This is a macOS system flag (NSWindowSharingNone), and programs built on ScreenCaptureKit may ignore it. It',
    'Це системний прапорець macOS (NSWindowSharingNone), і програми на ScreenCaptureKit можуть його не враховувати. Він',
    '这是 macOS 系统标志（NSWindowSharingNone），基于 ScreenCaptureKit 的程序可能会忽略它。它'
  ],
  'На macOS ни один способ захвата нами не проверен — проверьте сами по шагам выше.': [
    'On macOS we have not checked any capture method — check it yourself with the steps above.',
    'На macOS ми не перевірили жодного способу захоплення — перевірте самі за кроками вище.',
    '在 macOS 上我们尚未验证任何捕获方式 — 请按上述步骤自行检查。'
  ],
  'Тот же системный флаг. Если на звонке попросят показать экран, окна Copilot могут не попасть в поток — но вы их видите. Не гарантия: зависит от программы захвата.': [
    'The same system flag. If you are asked to share your screen on a call, Copilot windows may stay out of the stream — but you still see them. Not a guarantee: it depends on the capture program.',
    'Той самий системний прапорець. Якщо під час дзвінка попросять показати екран, вікна Copilot можуть не потрапити в потік — але ви їх бачите. Не гарантія: залежить від програми захоплення.',
    '同一个系统标志。如果通话中被要求共享屏幕，Copilot 的窗口可能不会出现在画面中 — 但您自己能看到。这不是保证：取决于捕获程序。'
  ],
  '. Ключи — в отдельном файле, зашифрованном macOS (Связка ключей). Сырое аудио не сохраняется.': [
    '. Keys are in a separate file encrypted by macOS (Keychain). Raw audio is never saved.',
    '. Ключі — в окремому файлі, зашифрованому macOS (В’язка ключів). Сире аудіо не зберігається.',
    '。密钥保存在由 macOS（钥匙串）加密的单独文件中。原始音频不会被保存。'
  ],
  'Работают из любой программы (IDE, Zoom, OBS) и не перехватывают остальной ввод. Нажмите «Изменить», затем сочетание с ⌃, ⌥, ⇧ или ⌘.': [
    'They work from any program (IDE, Zoom, OBS) and do not intercept other input. Press “Change”, then a combination with ⌃, ⌥, ⇧ or ⌘.',
    'Працюють із будь-якої програми (IDE, Zoom, OBS) і не перехоплюють решту вводу. Натисніть «Змінити», потім сполучення з ⌃, ⌥, ⇧ або ⌘.',
    '在任何程序（IDE、Zoom、OBS）中均可使用，不会拦截其他输入。点击“更改”，然后按包含 ⌃、⌥、⇧ 或 ⌘ 的组合键。'
  ],
  // main/audio
  'Недопустимый ID захвата': ['Invalid capture ID', 'Неприпустимий ID захоплення', '无效的捕获 ID'],
  'Недопустимое устройство вывода': ['Invalid output device', 'Неприпустимий пристрій виводу', '无效的输出设备'],
  'Сочетание {keys} уже назначено на «{action}». Выберите другое.': [
    '{keys} is already assigned to “{action}”. Choose another one.',
    'Сполучення {keys} уже призначено на «{action}». Виберіть інше.',
    '{keys} 已分配给“{action}”。请选择其他组合。'
  ],
  'Сочетание {keys} занято системой или другой программой, прежняя клавиша осталась. Выберите другое.': [
    '{keys} is taken by the system or another program; the previous key is kept. Choose another one.',
    'Сполучення {keys} зайняте системою або іншою програмою, попередню клавішу збережено. Виберіть інше.',
    '{keys} 已被系统或其他程序占用，原来的按键保持不变。请选择其他组合。'
  ],
  'Сочетание {keys} нельзя использовать как глобальное, прежняя клавиша осталась. Выберите другое.': [
    '{keys} cannot be used as a global shortcut; the previous key is kept. Choose another one.',
    'Сполучення {keys} не можна використати як глобальне, попередню клавішу збережено. Виберіть інше.',
    '{keys} 不能用作全局快捷键，原来的按键保持不变。请选择其他组合。'
  ],
  'Захват отменён': ['Capture cancelled', 'Захоплення скасовано', '捕获已取消'],
  'Захват уже запущен': ['Capture is already running', 'Захоплення вже запущено', '捕获已在运行'],
  // main/budget
  'Достигнут лимит ${perSessionUsd} на сессию': [
    'Limit of ${perSessionUsd} per session reached',
    'Досягнуто ліміту ${perSessionUsd} на сесію',
    '已达到每次会话 ${perSessionUsd} 的上限'
  ],
  'Достигнут лимит ${perDayUsd} в день': ['Limit of ${perDayUsd} per day reached', 'Досягнуто ліміту ${perDayUsd} на день', '已达到每天 ${perDayUsd} 的上限'],
  // main/context
  'Файл больше 15 МБ': ['The file is larger than 15 MB', 'Файл більший за 15 МБ', '文件大于 15 MB'],
  'Файл пустой': ['The file is empty', 'Файл порожній', '文件为空'],
  'Не удалось прочитать файл: его удалили или переместили, он занят другой программой или к нему нет доступа.': [
    'Could not read the file: it was deleted or moved, is in use by another program, or access to it is denied.',
    'Не вдалося прочитати файл: його видалили або перемістили, він зайнятий іншою програмою або до нього немає доступу.',
    '无法读取文件：文件已被删除或移动、正被其他程序占用，或没有访问权限。'
  ],
  'В документе нет текста': ['The document has no text', 'У документі немає тексту', '文档中没有文字'],
  'В документе нет текста. Если текст в нём на картинках, распознайте его в другой программе и добавьте кнопкой «Вставить текст».': [
    'The document has no text. If its text is in pictures, recognize it in another program and add it with the “Paste text” button.',
    'У документі немає тексту. Якщо текст у ньому на зображеннях, розпізнайте його в іншій програмі й додайте кнопкою «Вставити текст».',
    '文档中没有文字。如果文字在图片中，请用其他程序识别后通过“粘贴文本”按钮添加。'
  ],
  'В документе нет текста: похоже, это скан. Распознайте его в программе с OCR и импортируйте результат или добавьте текст кнопкой «Вставить текст».': [
    'The document has no text: it looks like a scan. Recognize it in a program with OCR and import the result, or add the text with the “Paste text” button.',
    'У документі немає тексту: схоже, це скан. Розпізнайте його в програмі з OCR та імпортуйте результат або додайте текст кнопкою «Вставити текст».',
    '文档中没有文字，看起来是扫描件。请用带 OCR 的程序识别后再导入结果，或通过“粘贴文本”按钮添加文字。'
  ],
  'Страницы без текста пропущены: {list}. Если это сканы, распознайте их в программе с OCR.': [
    'Pages without text were skipped: {list}. If they are scans, recognize them in a program with OCR.',
    'Сторінки без тексту пропущено: {list}. Якщо це скани, розпізнайте їх у програмі з OCR.',
    '已跳过没有文字的页面：{list}。如果是扫描页，请用带 OCR 的程序识别。'
  ],
  'Документ защищён паролем. Откройте его, сохраните копию без пароля и импортируйте её.': [
    'The document is protected with a password. Open it, save a copy without the password and import that copy.',
    'Документ захищено паролем. Відкрийте його, збережіть копію без пароля та імпортуйте її.',
    '文档受密码保护。请打开文档，另存为无密码的副本后再导入。'
  ],
  'Это документ с паролем или в старом формате DOC. Откройте его, сохраните как DOCX без пароля и импортируйте снова.': [
    'This document has a password or is in the old DOC format. Open it, save it as DOCX without a password and import it again.',
    'Це документ із паролем або в старому форматі DOC. Відкрийте його, збережіть як DOCX без пароля та імпортуйте знову.',
    '该文档带有密码或是旧的 DOC 格式。请打开后另存为无密码的 DOCX，然后重新导入。'
  ],
  'В документе слишком много текста (больше {n} млн символов). Разделите его на части или импортируйте только нужное.': [
    'The document has too much text (more than {n} million characters). Split it into parts or import only what you need.',
    'У документі забагато тексту (понад {n} млн символів). Розділіть його на частини або імпортуйте лише потрібне.',
    '文档文字过多（超过 {n} 百万字符）。请拆分文档或只导入需要的部分。'
  ],
  'Для разбора документа нужно слишком много памяти. Сохраните его заново, разделите на части или добавьте текст кнопкой «Вставить текст».': [
    'Reading the document takes too much memory. Save it again, split it into parts or add the text with the “Paste text” button.',
    'Для розбору документа потрібно забагато пам’яті. Збережіть його заново, розділіть на частини або додайте текст кнопкою «Вставити текст».',
    '解析该文档需要过多内存。请重新保存、拆分文档，或通过“粘贴文本”按钮添加文字。'
  ],
  'Документ разбирается слишком долго, импорт остановлен. Сохраните его заново, разделите на части или добавьте текст кнопкой «Вставить текст».': [
    'Reading the document takes too long, so the import was stopped. Save it again, split it into parts or add the text with the “Paste text” button.',
    'Документ розбирається надто довго, імпорт зупинено. Збережіть його заново, розділіть на частини або додайте текст кнопкою «Вставити текст».',
    '解析文档耗时过长，导入已停止。请重新保存、拆分文档，或通过“粘贴文本”按钮添加文字。'
  ],
  'При разборе документа произошёл сбой. Попробуйте ещё раз, сохраните документ заново или добавьте текст кнопкой «Вставить текст».': [
    'Something failed while reading the document. Try again, save the document again or add the text with the “Paste text” button.',
    'Під час розбору документа стався збій. Спробуйте ще раз, збережіть документ заново або додайте текст кнопкою «Вставити текст».',
    '解析文档时出错。请重试、重新保存文档，或通过“粘贴文本”按钮添加文字。'
  ],
  'Файл повреждён или это не PDF. Откройте его в программе просмотра и сохраните заново.': [
    'The file is damaged or is not a PDF. Open it in a viewer and save it again.',
    'Файл пошкоджено або це не PDF. Відкрийте його в програмі перегляду та збережіть заново.',
    '文件已损坏或不是 PDF。请在阅读器中打开并重新保存。'
  ],
  'Файл повреждён или это не DOCX. Откройте его в Word и сохраните заново.': [
    'The file is damaged or is not a DOCX. Open it in Word and save it again.',
    'Файл пошкоджено або це не DOCX. Відкрийте його у Word і збережіть заново.',
    '文件已损坏或不是 DOCX。请用 Word 打开并重新保存。'
  ],
  'Формат {ext} не поддерживается — используйте PDF, DOCX, TXT или MD': [
    'Format {ext} is not supported — use PDF, DOCX, TXT or MD',
    'Формат {ext} не підтримується — використовуйте PDF, DOCX, TXT або MD',
    '不支持 {ext} 格式 — 请使用 PDF、DOCX、TXT 或 MD'
  ],
  'Файлы без расширения не поддерживаются — используйте PDF, DOCX, TXT или MD': [
    'Files without an extension are not supported — use PDF, DOCX, TXT or MD',
    'Файли без розширення не підтримуються — використовуйте PDF, DOCX, TXT або MD',
    '不支持无扩展名的文件 — 请使用 PDF、DOCX、TXT 或 MD'
  ],
  '## Страница {i}\n{v}': ['## Page {i}\n{v}', '## Сторінка {i}\n{v}', '## 第 {i} 页\n{v}'],
  // main
  'Быстрый ответ': ['Quick answer', 'Швидка відповідь', '快速回答'],
  'Подробный ответ': ['Detailed answer', 'Детальна відповідь', '详细回答'],
  Изображения: ['Vision', 'Зображення', '图像'],
  'Хранилище ключей (DPAPI)': ['Key storage (DPAPI)', 'Сховище ключів (DPAPI)', '密钥存储（DPAPI）'],
  'Ключи шифруются системой Windows под вашей учётной записью': [
    'Keys are encrypted by Windows under your user account',
    'Ключі шифруються системою Windows під вашим обліковим записом',
    '密钥由 Windows 使用您的用户帐户加密'
  ],
  'Шифрование недоступно — ключи не сохраняются': [
    'Encryption unavailable — keys are not saved',
    'Шифрування недоступне — ключі не зберігаються',
    '加密不可用 — 密钥不会被保存'
  ],
  'Распознавание речи': ['Speech recognition', 'Розпізнавання мовлення', '语音识别'],
  'Не установлено — откройте «Речь и звук» → «Установить»': [
    'Not installed — open «Speech & audio» → «Install»',
    'Не встановлено — відкрийте «Мовлення і звук» → «Встановити»',
    '未安装 — 打开“语音与音频”→“安装”'
  ],
  'whisper {model} запущен локально, последняя задержка {ms} мс': [
    'whisper {model} running locally, last latency {ms} ms',
    'whisper {model} запущено локально, остання затримка {ms} мс',
    'whisper {model} 在本地运行，最近延迟 {ms} 毫秒'
  ],
  'whisper {model} запущен локально': ['whisper {model} running locally', 'whisper {model} запущено локально', 'whisper {model} 在本地运行'],
  'не запускается': ['does not start', 'не запускається', '无法启动'],
  'Модель не выбрана': ['No model selected', 'Модель не вибрано', '未选择模型'],
  '{label} · {model} — соединение {ms} мс': [
    '{label} · {model} — connected in {ms} ms',
    '{label} · {model} — з’єднання {ms} мс',
    '{label} · {model} — 连接 {ms} 毫秒'
  ],
  локально: ['local', 'локально', '本地'],
  'Горячие клавиши': ['Shortcuts', 'Гарячі клавіші', '快捷键'],
  'Конфликты: {v}': ['Conflicts: {v}', 'Конфлікти: {v}', '冲突：{v}'],
  'Все сочетания зарегистрированы, конфликтов нет': [
    'All shortcuts registered, no conflicts',
    'Усі сполучення зареєстровано, конфліктів немає',
    '所有快捷键均已注册，无冲突'
  ],
  'Защита окна подсказок от захвата': ['Hide the hints window from capture', 'Захист вікна підказок від захоплення', '提示窗口防捕获保护'],
  'Системный флаг WDA_EXCLUDEFROMCAPTURE доступен. Результат зависит от способа захвата — проверьте у получателя: начните демонстрацию экрана и попросите собеседника сказать, видно ли окно подсказок.':
    [
      'The WDA_EXCLUDEFROMCAPTURE system flag is available. The result depends on how the screen is captured — check on the receiving side: start screen sharing and ask the other person whether they can see the hints window.',
      'Системний прапорець WDA_EXCLUDEFROMCAPTURE доступний. Результат залежить від способу захоплення — перевірте в отримувача: почніть демонстрацію екрана й попросіть співрозмовника сказати, чи видно вікно підказок.',
      '系统标志 WDA_EXCLUDEFROMCAPTURE 可用。效果取决于捕获方式 — 请在接收端确认：开始屏幕共享，并请对方告诉您是否能看到提示窗口。'
    ],
  'Нужна Windows 10 2004 или новее': ['Requires Windows 10 2004 or newer', 'Потрібна Windows 10 2004 або новіша', '需要 Windows 10 2004 或更高版本'],
  'Офлайн-режим': ['Offline mode', 'Офлайн-режим', '离线模式'],
  'Внешний запрос НЕ заблокирован': ['An external request was NOT blocked', 'Зовнішній запит НЕ заблоковано', '外部请求未被阻止'],
  'Внешние адреса заблокированы на уровне приложения': [
    'External addresses are blocked by the app',
    'Зовнішні адреси заблоковано на рівні застосунку',
    '外部地址已在应用层面被阻止'
  ],
  'Выключен: разрешены запросы к выбранным провайдерам': [
    'Off: requests to the selected providers are allowed',
    'Вимкнено: дозволено запити до вибраних провайдерів',
    '已关闭：允许向所选提供商发送请求'
  ],
  'Локальный OCR': ['Local OCR', 'Локальний OCR', '本地 OCR'],
  'Установлен (eng, rus, ukr)': ['Installed (eng, rus, ukr)', 'Встановлено (eng, rus, ukr)', '已安装（eng、rus、ukr）'],
  'Не установлен — нужен только для моделей без vision': [
    'Not installed — only needed for models without vision',
    'Не встановлено — потрібен лише для моделей без vision',
    '未安装 — 仅不支持视觉的模型需要'
  ],
  'Локальная база': ['Local database', 'Локальна база', '本地数据库'],
  'Целостность в порядке': ['Integrity OK', 'Цілісність у порядку', '完整性正常'],
  'Проблема: {integrity}': ['Problem: {integrity}', 'Проблема: {integrity}', '问题：{integrity}'],
  Тезисы: ['Talking points', 'Тези', '要点'],
  Подробно: ['Deep dive', 'Детально', '详细'],
  Экран: ['Screen', 'Екран', '屏幕'],
  'Сессия не найдена': ['Session not found', 'Сесію не знайдено', '未找到会话'],
  Сессия: ['Session', 'Сесія', '会话'],
  'Начало: {v}': ['Started: {v}', 'Початок: {v}', '开始时间：{v}'],
  '## Вопросы и ответы': ['## Questions and answers', '## Питання та відповіді', '## 问题与回答'],
  '{ms} мс': ['{ms} ms', '{ms} мс', '{ms} 毫秒'],
  '## Транскрипт': ['## Transcript', '## Транскрипт', '## 转录'],
  Собеседник: ['Interviewer', 'Співрозмовник', '对方'],
  Я: ['Me', 'Я', '我'],
  Основной: ['Main', 'Основний', '主要'],
  облако: ['cloud', 'хмара', '云端'],
  'не проверено': ['not tested', 'не перевірено', '未检查'],
  'последний запрос с ошибкой': ['last request failed', 'останній запит з помилкою', '上次请求出错'],
  'модель не выбрана': ['no model selected', 'модель не вибрано', '未选择模型'],
  'проверка не пройдена': ['check failed', 'перевірку не пройдено', '检查未通过'],
  'только локальный OCR': ['local OCR only', 'лише локальний OCR', '仅本地 OCR'],
  'выкл.': ['off', 'вимк.', '关闭'],
  'офлайн-режим: внешние вызовы заблокированы': [
    'offline mode: external calls blocked',
    'офлайн-режим: зовнішні виклики заблоковано',
    '离线模式：外部调用已阻止'
  ],
  онлайн: ['online', 'онлайн', '在线'],
  'не поддерживается этой версией Windows': ['not supported by this version of Windows', 'не підтримується цією версією Windows', '此 Windows 版本不支持'],
  'флаг установлен — работает не со всеми программами захвата, проверьте у получателя': [
    'flag set — not every capture tool honours it, check on the receiving side',
    'прапорець встановлено — працює не з усіма програмами захоплення, перевірте в отримувача',
    '标志已设置 — 并非所有捕获程序都遵守它，请在接收端确认'
  ],
  'включится при показе подсказок': ['turns on when the hints are shown', 'увімкнеться, коли з’являться підказки', '显示提示时启用'],
  скрыт: ['hidden', 'приховано', '已隐藏'],
  развёрнут: ['expanded', 'розгорнуто', '展开'],
  компактный: ['compact', 'компактний', '紧凑'],
  'Свёрнуто в трей. Нажмите значок, чтобы открыть.': [
    'Minimized to the tray. Click the icon to open.',
    'Згорнуто в трей. Натисніть значок, щоб відкрити.',
    '已最小化到托盘。点击图标即可打开。'
  ],
  '{accel} ({action}) занято другой программой': [
    '{accel} ({action}) is taken by another app',
    '{accel} ({action}) зайняте іншою програмою',
    '{accel}（{action}）已被其他程序占用'
  ],
  '{accel} ({action}) — некорректное сочетание': [
    '{accel} ({action}) — invalid shortcut',
    '{accel} ({action}) — некоректне сполучення',
    '{accel}（{action}）— 无效的组合键'
  ],
  'Снимки экрана выключены — разрешите их в «Настройки → Приватность»': [
    'Screenshots are off — allow them in «Settings → Privacy»',
    'Знімки екрана вимкнено — дозвольте їх у «Налаштування → Приватність»',
    '屏幕截图已关闭 — 请在“设置 → 隐私”中允许'
  ],
  'Не удалось получить изображение экрана': ['Could not capture the screen', 'Не вдалося отримати зображення екрана', '无法获取屏幕图像'],
  'Модель без vision — использован локальный OCR (качество зависит от чёткости текста)': [
    'Model has no vision — local OCR was used (quality depends on how sharp the text is)',
    'Модель без vision — використано локальний OCR (якість залежить від чіткості тексту)',
    '模型不支持视觉 — 已使用本地 OCR（质量取决于文字清晰度）'
  ],
  '(OCR не нашёл текста)': ['(OCR found no text)', '(OCR не знайшов тексту)', '（OCR 未找到文字）'],
  'Снимок не отправлен: {v}': ['Screenshot not sent: {v}', 'Знімок не надіслано: {v}', '截图未发送：{v}'],
  'Аудио не покидает компьютер — распознаётся локально (whisper.cpp)': [
    'Audio never leaves the computer — it is transcribed locally (whisper.cpp)',
    'Аудіо не залишає комп’ютер — розпізнається локально (whisper.cpp)',
    '音频不会离开电脑 — 在本地识别（whisper.cpp）'
  ],
  'Провайдеру ответов уходит: текст текущего вопроса, последние минуты транскрипта, подходящие фрагменты CV/JD и заметки профиля': [
    'The answer provider receives: the current question, the last minutes of the transcript, relevant CV/JD excerpts and profile notes',
    'Провайдеру відповідей надсилається: текст поточного питання, останні хвилини транскрипту, доречні фрагменти CV/JD і нотатки профілю',
    '发送给回答提供商的内容：当前问题文本、最近几分钟的转录、相关的简历/职位描述片段以及档案笔记'
  ],
  'Снимки экрана — только после вашего выделения и подтверждения': [
    'Screenshots — only after you select an area and confirm',
    'Знімки екрана — лише після вашого виділення і підтвердження',
    '屏幕截图 — 仅在您框选并确认之后'
  ],
  'История сохраняется только на этом компьютере (SQLite)': [
    'History is stored on this computer only (SQLite)',
    'Історія зберігається лише на цьому комп’ютері (SQLite)',
    '历史记录仅保存在此电脑上（SQLite）'
  ],
  'История не сохраняется': ['History is not saved', 'Історія не зберігається', '不保存历史记录'],
  'Copilot — слушает': ['Copilot — listening', 'Copilot — слухає', 'Copilot — 正在聆听'],
  'Copilot — пауза': ['Copilot — paused', 'Copilot — пауза', 'Copilot — 已暂停'],
  'Открыть Copilot': ['Open Copilot', 'Відкрити Copilot', '打开 Copilot'],
  'Показать/скрыть подсказки': ['Show/hide hints', 'Показати/сховати підказки', '显示/隐藏提示'],
  Пауза: ['Pause', 'Пауза', '暂停'],
  Продолжить: ['Resume', 'Продовжити', '继续'],
  'Начать сессию': ['Start session', 'Почати сесію', '开始会话'],
  'Завершить сессию': ['End session', 'Завершити сесію', '结束会话'],
  'Аварийная остановка': ['Emergency stop', 'Аварійна зупинка', '紧急停止'],
  Выход: ['Quit', 'Вихід', '退出'],
  'Недопустимое окно захвата': ['Invalid capture window', 'Неприпустиме вікно захоплення', '无效的捕获窗口'],
  'Нельзя удалить последний профиль': ['You cannot delete the last profile', 'Не можна видалити останній профіль', '无法删除最后一个档案'],
  'Выберите документ': ['Choose a document', 'Виберіть документ', '选择文档'],
  Документы: ['Documents', 'Документи', '文档'],
  'загрузка {name}: {v}%': ['downloading {name}: {v}%', 'завантаження {name}: {v}%', '正在下载 {name}：{v}%'],
  'не установлено': ['not installed', 'не встановлено', '未安装'],
  'whisper {model} · локально · {ms} мс': ['whisper {model} · local · {ms} ms', 'whisper {model} · локально · {ms} мс', 'whisper {model} · 本地 · {ms} 毫秒'],
  'whisper {model} · локально': ['whisper {model} · local', 'whisper {model} · локально', 'whisper {model} · 本地'],
  'whisper {model} · установлен': ['whisper {model} · installed', 'whisper {model} · встановлено', 'whisper {model} · 已安装'],
  'Прошлая сессия завершилась аварийно — её транскрипт сохранён в «Истории».': [
    'The previous session ended unexpectedly — its transcript is saved in «History».',
    'Минула сесія завершилася аварійно — її транскрипт збережено в «Історії».',
    '上次会话异常结束 — 其转录已保存在“历史记录”中。'
  ],
  // main/net
  'Некорректный адрес': ['Invalid address', 'Некоректна адреса', '地址无效'],
  'Схема {protocol} запрещена': ['The {protocol} scheme is not allowed', 'Схему {protocol} заборонено', '不允许使用 {protocol} 协议'],
  'Логин и пароль в адресе запрещены — используйте поле ключа': [
    'A login and password in the URL are not allowed — use the key field',
    'Логін і пароль в адресі заборонено — використовуйте поле ключа',
    '地址中不允许包含用户名和密码 — 请使用密钥字段'
  ],
  'Незащищённый HTTP вне localhost: ключ и данные идут открытым текстом': [
    'Plain HTTP outside localhost: the key and data travel unencrypted',
    'Незахищений HTTP поза localhost: ключ і дані передаються відкритим текстом',
    'localhost 之外的未加密 HTTP：密钥和数据以明文传输'
  ],
  'Заблокировано офлайн-режимом': ['Blocked by offline mode', 'Заблоковано офлайн-режимом', '已被离线模式阻止'],
  'Адрес запрещён политикой приложения': ['Address blocked by the app policy', 'Адресу заборонено політикою застосунку', '地址被应用策略禁止'],
  // main/providers
  'Модель отказалась отвечать (refusal)': ['The model refused to answer (refusal)', 'Модель відмовилася відповідати (refusal)', '模型拒绝回答（refusal）'],
  'Проверьте API-ключ': ['Check the API key', 'Перевірте API-ключ', '请检查 API 密钥'],
  'Закончился баланс или лимит у провайдера': [
    'Out of balance or quota at the provider',
    'Закінчився баланс або ліміт у провайдера',
    '提供商的余额或额度已用完'
  ],
  'Слишком много запросов — провайдер просит подождать': [
    'Too many requests — the provider asks to wait',
    'Забагато запитів — провайдер просить зачекати',
    '请求过多 — 提供商要求稍候'
  ],
  'Сбой на стороне провайдера': ['Provider-side failure', 'Збій на боці провайдера', '提供商端故障'],
  'Провайдер не ответил вовремя': ['The provider did not respond in time', 'Провайдер не відповів вчасно', '提供商未及时响应'],
  'Сеть недоступна': ['Network unavailable', 'Мережа недоступна', '网络不可用'],
  'Достигнут лимит бюджета': ['Budget limit reached', 'Досягнуто ліміту бюджету', '已达到预算上限'],
  'Провайдер отклонил запрос': ['The provider rejected the request', 'Провайдер відхилив запит', '提供商拒绝了请求'],
  'Модель или адрес не найдены': ['Model or address not found', 'Модель або адресу не знайдено', '未找到模型或地址'],
  Отменено: ['Cancelled', 'Скасовано', '已取消'],
  'Функция не поддерживается моделью': ['Not supported by the model', 'Функція не підтримується моделлю', '模型不支持此功能'],
  'Распознавание речи недоступно': ['Speech recognition unavailable', 'Розпізнавання мовлення недоступне', '语音识别不可用'],
  'Устройство недоступно': ['Device unavailable', 'Пристрій недоступний', '设备不可用'],
  'Неизвестная ошибка': ['Unknown error', 'Невідома помилка', '未知错误'],
  'Текст и изображения. Данные уходят в OpenAI.': [
    'Text and images. Data goes to OpenAI.',
    'Текст і зображення. Дані надсилаються в OpenAI.',
    '文本和图像。数据发送至 OpenAI。'
  ],
  'Текст и изображения. Аудио не отправляется — только распознанный текст.': [
    'Text and images. No audio is sent — only the transcribed text.',
    'Текст і зображення. Аудіо не надсилається — лише розпізнаний текст.',
    '文本和图像。不发送音频 — 仅发送识别出的文字。'
  ],
  'Текст и изображения. Данные уходят в Google.': [
    'Text and images. Data goes to Google.',
    'Текст і зображення. Дані надсилаються в Google.',
    '文本和图像。数据发送至 Google。'
  ],
  'Шлюз — отдельный получатель данных: он пересылает запрос выбранной модели.': [
    'A gateway is a separate data recipient: it forwards the request to the chosen model.',
    'Шлюз — окремий отримувач даних: він пересилає запит вибраній моделі.',
    '网关是独立的数据接收方：它会把请求转发给所选模型。'
  ],
  'Ollama (локально)': ['Ollama (local)', 'Ollama (локально)', 'Ollama（本地）'],
  'Полностью на этом компьютере. Работает офлайн.': [
    'Fully on this computer. Works offline.',
    'Повністю на цьому комп’ютері. Працює офлайн.',
    '完全在此电脑上运行。可离线使用。'
  ],
  'LM Studio (локально)': ['LM Studio (local)', 'LM Studio (локально)', 'LM Studio（本地）'],
  'Локальный OpenAI-совместимый сервер.': ['Local OpenAI-compatible server.', 'Локальний OpenAI-сумісний сервер.', '本地 OpenAI 兼容服务器。'],
  'Свой endpoint (OpenAI-compatible)': ['Custom endpoint (OpenAI-compatible)', 'Свій endpoint (OpenAI-compatible)', '自定义端点（OpenAI 兼容）'],
  'vLLM, LiteLLM и любой совместимый сервер. Проверьте, кому уходят данные.': [
    'vLLM, LiteLLM or any compatible server. Check who receives your data.',
    'vLLM, LiteLLM і будь-який сумісний сервер. Перевірте, кому йдуть дані.',
    'vLLM、LiteLLM 及任何兼容服务器。请确认数据发往何处。'
  ],
  'Провайдер не найден': ['Provider not found', 'Провайдера не знайдено', '未找到提供商'],
  'Модель без поддержки изображений — для экрана будет OCR': [
    'The model does not support images — OCR will be used for the screen',
    'Модель без підтримки зображень — для екрана буде OCR',
    '模型不支持图像 — 屏幕内容将使用 OCR'
  ],
  'Модель не распознала тестовое изображение («{v}»)': [
    'The model did not recognize the test image (“{v}”)',
    'Модель не розпізнала тестове зображення («{v}»)',
    '模型未能识别测试图像（“{v}”）'
  ],
  'нет ответа за {timeoutMs} мс': ['no response within {timeoutMs} ms', 'немає відповіді за {timeoutMs} мс', '{timeoutMs} 毫秒内无响应'],
  'ответ замер на {idleMs} мс': ['the response stalled for {idleMs} ms', 'відповідь завмерла на {idleMs} мс', '响应停滞了 {idleMs} 毫秒'],
  'оборвано после начала ответа: {v}': ['cut off after the response started: {v}', 'обірвано після початку відповіді: {v}', '回答开始后中断：{v}'],
  // main/screen
  'OCR-данные {l}: HTTP {status}': ['OCR data {l}: HTTP {status}', 'OCR-дані {l}: HTTP {status}', 'OCR 数据 {l}：HTTP {status}'],
  'OCR-данные {l}: контрольная сумма не совпала — файл не сохранён': [
    'OCR data {l}: checksum mismatch — the file was not saved',
    'OCR-дані {l}: контрольна сума не збіглася — файл не збережено',
    'OCR 数据 {l}：校验和不匹配 — 文件未保存'
  ],
  'OCR не установлен — скачайте языковые данные в «Диагностике»': [
    'OCR is not installed — download the language data in «Diagnostics»',
    'OCR не встановлено — завантажте мовні дані в «Діагностиці»',
    '未安装 OCR — 请在“诊断”中下载语言数据'
  ],
  // main/session
  'Модель вернула пустой ответ': ['The model returned an empty answer', 'Модель повернула порожню відповідь', '模型返回了空回答'],
  'лимит мог уйти на размышления — повторите или выберите другую модель': [
    'the limit may have gone on thinking — try again or choose another model',
    'ліміт міг піти на міркування — повторіть або виберіть іншу модель',
    '额度可能已被思考过程用完 — 请重试或选择其他模型'
  ],
  'Отправка в облако не разрешена': ['Sending to the cloud is not allowed', 'Надсилання в хмару не дозволено', '不允许发送到云端'],
  'включите её в «Приватность» или выберите локальную модель': [
    'enable it in «Privacy» or choose a local model',
    'увімкніть його в «Приватність» або виберіть локальну модель',
    '请在“隐私”中开启，或选择本地模型'
  ],
  'Продолжена прошлая сессия — контекст восстановлен.': [
    'Previous session resumed — context restored.',
    'Продовжено минулу сесію — контекст відновлено.',
    '已继续上次会话 — 上下文已恢复。'
  ],
  'Объясни условие': ['Explain the task', 'Поясни умову', '解释题目'],
  'Предложи подход': ['Suggest an approach', 'Запропонуй підхід', '提出思路'],
  'Разбери код': ['Review the code', 'Розбери код', '分析代码'],
  '[Экран] {v}': ['[Screen] {v}', '[Екран] {v}', '[屏幕] {v}'],
  'Пока нечего отвечать — вопрос не распознан': [
    'Nothing to answer yet — no question recognized',
    'Поки нема на що відповідати — питання не розпізнано',
    '暂无可回答的内容 — 未识别到问题'
  ],
  'Модель для изображений не выбрана': ['No model selected for images', 'Модель для зображень не вибрано', '未选择图像模型'],
  'Не выбрана модель для ответов — откройте «Провайдеры»': [
    'No answer model selected — open «Providers»',
    'Не вибрано модель для відповідей — відкрийте «Провайдери»',
    '未选择回答模型 — 请打开“提供商”'
  ],
  'Офлайн-режим: эта модель работает в облаке': [
    'Offline mode: this model runs in the cloud',
    'Офлайн-режим: ця модель працює в хмарі',
    '离线模式：此模型在云端运行'
  ],
  'Лимит запросов приложения — подождите или увеличьте лимит': [
    'App request limit — wait or raise the limit',
    'Ліміт запитів застосунку — зачекайте або збільште ліміт',
    '应用请求上限 — 请稍候或提高上限'
  ],
  '{label}: {message}. Переключено на {label2} — вы разрешили его как запасной.': [
    '{label}: {message}. Switched to {label2} — you allowed it as a fallback.',
    '{label}: {message}. Перемкнуто на {label2} — ви дозволили його як запасний.',
    '{label}：{message}。已切换到 {label2} — 您已允许将其作为备用。'
  ],
  // main/storage
  'Системное шифрование (DPAPI) недоступно — ключ не сохранён': [
    'System encryption (DPAPI) is unavailable — the key was not saved',
    'Системне шифрування (DPAPI) недоступне — ключ не збережено',
    '系统加密（DPAPI）不可用 — 密钥未保存'
  ],
  // main/windows
  'Copilot — подсказки': ['Copilot — hints', 'Copilot — підказки', 'Copilot — 提示'],
  // renderer/dashboard
  Главная: ['Home', 'Головна', '主页'],
  История: ['History', 'Історія', '历史记录'],
  'Профиль и документы': ['Profile & documents', 'Профіль і документи', '档案与文档'],
  Настройки: ['Settings', 'Налаштування', '设置'],
  офлайн: ['offline', 'офлайн', '离线'],
  'Удалить все сессии, транскрипты и журнал без возможности восстановления?': [
    'Delete all sessions, transcripts and the log permanently?',
    'Видалити всі сесії, транскрипти й журнал без можливості відновлення?',
    '永久删除所有会话、转录和日志？此操作无法恢复。'
  ],
  'Вся история удалена с этого компьютера.': [
    'All history was deleted from this computer.',
    'Усю історію видалено з цього комп’ютера.',
    '此电脑上的所有历史记录已删除。'
  ],
  'Да, удалить всё': ['Yes, delete everything', 'Так, видалити все', '是，全部删除'],
  Отмена: ['Cancel', 'Скасувати', '取消'],
  'Удалить всё': ['Delete all', 'Видалити все', '全部删除'],
  'Поиск по названию и транскрипту': ['Search titles and transcripts', 'Пошук за назвою і транскриптом', '按标题和转录搜索'],
  прервана: ['interrupted', 'перервана', '已中断'],
  'Ничего не найдено': ['Nothing found', 'Нічого не знайдено', '未找到任何内容'],
  'Выберите сессию слева.': ['Pick a session on the left.', 'Виберіть сесію ліворуч.', '请在左侧选择一个会话。'],
  'Экспортировано в Markdown': ['Exported to Markdown', 'Експортовано в Markdown', '已导出为 Markdown'],
  'Экспорт .md': ['Export .md', 'Експорт .md', '导出 .md'],
  'Экспортировано в JSON': ['Exported to JSON', 'Експортовано в JSON', '已导出为 JSON'],
  Удалить: ['Delete', 'Видалити', '删除'],
  Транскрипт: ['Transcript', 'Транскрипт', '转录'],
  'Сессия идёт': ['Session in progress', 'Сесія триває', '会话进行中'],
  'Готовы к разговору?': ['Ready for the conversation?', 'Готові до розмови?', '准备好对话了吗？'],
  Тренировка: ['Practice', 'Тренування', '练习'],
  'Интервью / звонок': ['Interview / call', 'Інтерв’ю / дзвінок', '面试 / 通话'],
  'Встреча (только транскрипт)': ['Meeting (transcript only)', 'Зустріч (лише транскрипт)', '会议（仅转录）'],
  'Вопросы можно читать вслух самому или вводить текстом — подсказки на ваш голос тоже.': [
    'Read questions aloud yourself or type them — hints respond to your voice too.',
    'Питання можна читати вголос самому або вводити текстом — підказки на ваш голос теж.',
    '可以自己朗读问题或输入文字 — 提示也会响应您的声音。'
  ],
  'Подсказки только на речь собеседника (системный звук). Ваш голос — в транскрипт и контекст.': [
    'Hints only for the other person’s speech (system audio). Your voice goes to the transcript and context.',
    'Підказки лише на мовлення співрозмовника (системний звук). Ваш голос — у транскрипт і контекст.',
    '仅针对对方的讲话（系统音频）给出提示。您的声音进入转录和上下文。'
  ],
  'Без подсказок: транскрипт встречи и вопросы сохраняются локально.': [
    'No hints: the meeting transcript and questions are saved locally.',
    'Без підказок: транскрипт зустрічі й питання зберігаються локально.',
    '无提示：会议转录和问题保存在本地。'
  ],
  'Открыть сессию': ['Open session', 'Відкрити сесію', '打开会话'],
  Завершить: ['Stop', 'Завершити', '结束'],
  '{title} · {segments} реплик': ['{title} · {segments} lines', '{title} · {segments} реплік', '{title} · {segments} 条发言'],
  'Продолжить прошлую сессию': ['Resume previous session', 'Продовжити минулу сесію', '继续上次会话'],
  Профиль: ['Profile', 'Профіль', '档案'],
  'Распознавание речи не установлено.': ['Speech recognition is not installed.', 'Розпізнавання мови не встановлено.', '未安装语音识别。'],
  Установить: ['Install', 'Встановити', '安装'],
  '— или задавайте вопросы текстом.': ['— or type your questions.', '— або ставте питання текстом.', '— 或者输入文字提问。'],
  'Не выбрана модель для ответов.': ['No answer model selected.', 'Не вибрано модель для відповідей.', '未选择回答模型。'],
  'Подключить провайдера': ['Connect a provider', 'Підключити провайдера', '连接提供商'],
  Микрофон: ['Microphone', 'Мікрофон', '麦克风'],
  'Звук собеседника: {label}': ['Remote audio: {label}', 'Звук співрозмовника: {label}', '对方音频：{label}'],
  'Звук собеседника': ['Remote audio', 'Звук співрозмовника', '对方音频'],
  Распознавание: ['Speech recognition', 'Розпізнавання', '语音识别'],
  'Модель ответов': ['Answer model', 'Модель відповідей', '回答模型'],
  Оверлей: ['Overlay', 'Оверлей', '悬浮窗'],
  'Защита экрана': ['Capture protection', 'Захист екрана', '防截屏保护'],
  Сеть: ['Network', 'Мережа', '网络'],
  'Что уходит провайдеру': ['What is sent to the provider', 'Що йде провайдеру', '发送给提供商的内容'],
  'на этом ПК': ['on this PC', 'на цьому ПК', '在此电脑上'],
  'Провайдер не выбран — никуда.': ['No provider selected — nowhere.', 'Провайдера не вибрано — нікуди.', '未选择提供商 — 不发送到任何地方。'],
  'Ответить сейчас': ['Answer now', 'Відповісти зараз', '立即回答'],
  'Пауза / продолжить': ['Pause / resume', 'Пауза / продовжити', '暂停 / 继续'],
  'Снимок области экрана': ['Capture screen region', 'Знімок області екрана', '屏幕区域截图'],
  'Развернуть / подробно': ['Expand / details', 'Розгорнути / детально', '展开 / 详细'],
  'Последние сессии': ['Recent sessions', 'Останні сесії', '最近的会话'],
  'Вся история →': ['All history →', 'Уся історія →', '全部历史记录 →'],
  '{questions} вопр.': ['{questions} q.', '{questions} пит.', '{questions} 个问题'],
  'Пока нет.': ['None yet.', 'Поки немає.', '暂无。'],
  'Сохранение истории выключено.': ['History saving is off.', 'Збереження історії вимкнено.', '历史记录保存已关闭。'],
  ' · первый токен {v} с': [' · first token {v} s', ' · перший токен {v} с', ' · 首个 token {v} 秒'],
  'Цена неизвестна': ['Price unknown', 'Ціна невідома', '价格未知'],
  ' · локально, бесплатно': [' · local, free', ' · локально, безкоштовно', ' · 本地，免费'],
  ' · токены оценочно': [' · tokens estimated', ' · токени оцінено приблизно', ' · token 数为估算'],
  Подробнее: ['Deep dive', 'Детальніше', '详细'],
  'Следующий вопрос': ['Next question', 'Наступне питання', '下一个问题'],
  'Снимок экрана': ['Screenshot', 'Знімок екрана', '屏幕截图'],
  'Сессия не запущена': ['No active session', 'Сесію не запущено', '会话未开始'],
  'локально · последние {contextWindowMin} мин идут в контекст': [
    'local · the last {contextWindowMin} min go into context',
    'локально · останні {contextWindowMin} хв ідуть у контекст',
    '本地 · 最近 {contextWindowMin} 分钟进入上下文'
  ],
  'Слушаю… Говорите или включите звук собеседника.': [
    'Listening… Speak or turn on the other side’s audio.',
    'Слухаю… Говоріть або увімкніть звук співрозмовника.',
    '正在聆听… 请讲话，或打开对方的音频。'
  ],
  'Пауза.': ['Paused.', 'Пауза.', '已暂停。'],
  'Здесь появится распознанная речь.': ['Recognized speech will appear here.', 'Тут з’явиться розпізнане мовлення.', '识别出的语音将显示在这里。'],
  'Задать вопрос текстом': ['Type a question', 'Поставити питання текстом', '输入文字提问'],
  Отправить: ['Send', 'Надіслати', '发送'],
  '{budgetBlocked}. Новые платные запросы остановлены до вашего решения.': [
    '{budgetBlocked}. New paid requests are stopped until you decide.',
    '{budgetBlocked}. Нові платні запити зупинено до вашого рішення.',
    '{budgetBlocked}。新的付费请求已暂停，等待您的决定。'
  ],
  'Продолжить сверх лимита': ['Continue over the limit', 'Продовжити понад ліміт', '超出上限继续'],
  'Возможный вопрос': ['Possible question', 'Можливе питання', '可能的问题'],
  'Новый вопрос': ['New question', 'Нове питання', '新问题'],
  'Ждут вопросы: {n}': ['Questions waiting: {n}', 'Чекають питання: {n}', '等待中的问题：{n}'],
  '— ответить на последний, остальные снять': [
    'to answer the latest one and drop the rest',
    '— відповісти на останнє, решту зняти',
    '— 回答最后一个，其余取消'
  ],
  'Это вопрос': ['It is a question', 'Це питання', '这是问题'],
  Нет: ['No', 'Ні', '否'],
  Вопрос: ['Question', 'Питання', '问题'],
  '· ревизия {revision}': ['· revision {revision}', '· редакція {revision}', '· 第 {revision} 版'],
  собеседник: ['interviewer', 'співрозмовник', '对方'],
  вы: ['you', 'ви', '您'],
  'Если распознано неверно': ['If it was misrecognized', 'Якщо розпізнано неправильно', '如果识别有误'],
  Исправить: ['Edit', 'Виправити', '修改'],
  'Ответить на исправленный': ['Answer the edited one', 'Відповісти на виправлене', '回答修改后的问题'],
  'Вопрос распознан. Автоответ выключен —': [
    'Question recognized. Auto answer is off —',
    'Питання розпізнано. Автовідповідь вимкнено —',
    '已识别到问题。自动回答已关闭 —'
  ],
  Ответить: ['Answer', 'Відповісти', '回答'],
  или: ['or', 'або', '或'],
  'Как только прозвучит вопрос — здесь появится ответ.': [
    'As soon as a question is asked, the answer appears here.',
    'Щойно прозвучить питання — тут з’явиться відповідь.',
    '一旦有人提问，答案就会显示在这里。'
  ],
  'Начните сессию или задайте вопрос текстом слева.': [
    'Start a session or type a question on the left.',
    'Почніть сесію або поставте питання текстом ліворуч.',
    '开始会话，或在左侧输入文字提问。'
  ],
  'Расход сессии: {usd} · запросов {requests}': [
    'Session spending: {usd} · {requests} requests',
    'Витрати сесії: {usd} · запитів {requests}',
    '会话花费：{usd} · 请求 {requests} 次'
  ],
  ' · {unknownPriced} без цены (лимит $ для них не контролируется)': [
    ' · {unknownPriced} without a price ($ limit does not cover them)',
    ' · {unknownPriced} без ціни (ліміт $ для них не контролюється)',
    ' · {unknownPriced} 个无价格（$ 上限对其无效）'
  ],
  'Последние вопросы': ['Recent questions', 'Останні питання', '最近的问题'],
  Язык: ['Language', 'Мова', '语言'],
  Звук: ['Audio', 'Звук', '音频'],
  Модель: ['Model', 'Модель', '模型'],
  Проверка: ['Self-test', 'Перевірка', '检查'],
  Согласие: ['Consent', 'Згода', '同意'],
  'Шаг {v} из {n}': ['Step {v} of {n}', 'Крок {v} з {n}', '第 {v} 步，共 {n} 步'],
  Назад: ['Back', 'Назад', '返回'],
  Пропустить: ['Skip', 'Пропустити', '跳过'],
  Далее: ['Next', 'Далі', '下一步'],
  'Добро пожаловать в Copilot': ['Welcome to Copilot', 'Ласкаво просимо до Copilot', '欢迎使用 Copilot'],
  'Помощник слушает разговор, вовремя замечает вопрос и показывает короткий ответ с опорой на ваше резюме. Распознавание речи — на этом компьютере, модель для ответов вы выбираете сами.':
    [
      'The assistant listens to the conversation, catches the question in time and shows a short answer grounded in your CV. Speech recognition runs on this computer; you pick the answer model yourself.',
      'Помічник слухає розмову, вчасно помічає питання й показує коротку відповідь з опорою на ваше резюме. Розпізнавання мови — на цьому комп’ютері, модель для відповідей ви обираєте самі.',
      '助手会聆听对话，及时发现问题，并根据您的简历给出简短回答。语音识别在此电脑上进行，回答模型由您自己选择。'
    ],
  'Язык интерфейса': ['Interface language', 'Мова інтерфейсу', '界面语言'],
  'Язык ответов': ['Answer language', 'Мова відповідей', '回答语言'],
  'Как в вопросе': ['Same as the question', 'Як у питанні', '与问题相同'],
  Русский: ['Russian', 'Російська', '俄语'],
  Українська: ['Ukrainian', 'Українська', '乌克兰语'],
  'Язык разговора': ['Conversation language', 'Мова розмови', '对话语言'],
  'Займёт около 3 минут. Любой шаг можно пропустить и настроить позже.': [
    'Takes about 3 minutes. You can skip any step and set it up later.',
    'Займе близько 3 хвилин. Будь-який крок можна пропустити й налаштувати пізніше.',
    '大约需要 3 分钟。任何步骤都可以跳过，稍后再设置。'
  ],
  'Звук: вы и собеседник — раздельно': ['Audio: you and the other side, separately', 'Звук: ви і співрозмовник — окремо', '音频：您和对方分开处理'],
  'Микрофон — это вы. Системный звук — голос собеседника из Zoom, Meet, Teams или браузера. Подсказки строятся по речи собеседника.': [
    'The microphone is you. System audio is the other person’s voice from Zoom, Meet, Teams or the browser. Hints are based on what they say.',
    'Мікрофон — це ви. Системний звук — голос співрозмовника із Zoom, Meet, Teams або браузера. Підказки будуються за мовленням співрозмовника.',
    '麦克风是您。系统音频是来自 Zoom、Meet、Teams 或浏览器的对方声音。提示根据对方的讲话生成。'
  ],
  'Работает локально (whisper.cpp): аудио не покидает компьютер. Нужно один раз скачать движок и модель — размер и проверка контрольной суммы показаны ниже.': [
    'Runs locally (whisper.cpp): audio never leaves the computer. Download the engine and a model once — sizes and checksum verification are shown below.',
    'Працює локально (whisper.cpp): аудіо не залишає комп’ютер. Потрібно один раз завантажити рушій і модель — розмір і перевірку контрольної суми показано нижче.',
    '在本地运行（whisper.cpp）：音频不会离开电脑。需要一次性下载引擎和模型 — 大小和校验和验证如下所示。'
  ],
  'Без распознавания можно вводить вопросы текстом.': [
    'Without recognition you can type questions.',
    'Без розпізнавання можна вводити питання текстом.',
    '没有语音识别也可以输入文字提问。'
  ],
  'Модель для ответов': ['Answer model', 'Модель для відповідей', '回答模型'],
  'Свой ключ (BYOK) или локальная модель. Ollama работает без интернета и без ключа.': [
    'Your own key (BYOK) or a local model. Ollama works offline and without a key.',
    'Свій ключ (BYOK) або локальна модель. Ollama працює без інтернету й без ключа.',
    '使用您自己的密钥（BYOK）或本地模型。Ollama 无需联网，也无需密钥。'
  ],
  'Другой провайдер': ['Another provider', 'Інший провайдер', '其他提供商'],
  'Проверяю текст и изображение…': ['Checking text and image…', 'Перевіряю текст і зображення…', '正在检查文本和图像…'],
  'Проверить соединение': ['Test connection', 'Перевірити з’єднання', '测试连接'],
  'Снимки экрана будут распознаваться локальным OCR. Отдельную vision-модель можно выбрать в настройках.': [
    'Screenshots will be read by local OCR. You can pick a separate vision model in Settings.',
    'Знімки екрана розпізнаватиме локальний OCR. Окрему vision-модель можна вибрати в налаштуваннях.',
    '屏幕截图将由本地 OCR 识别。可以在设置中单独选择视觉模型。'
  ],
  'Загрузить резюме (PDF/DOCX/TXT)': ['Upload CV (PDF/DOCX/TXT)', 'Завантажити резюме (PDF/DOCX/TXT)', '上传简历（PDF/DOCX/TXT）'],
  'Описание вакансии': ['Job description', 'Опис вакансії', '职位描述'],
  '✓ {name} — {chunks} фрагм.': ['✓ {name} — {chunks} chunks', '✓ {name} — {chunks} фрагм.', '✓ {name} — {chunks} 个片段'],
  'Ответы о вашем опыте строятся только на загруженных фактах. Чего нет в резюме, приложение не придумывает.': [
    'Answers about your experience use only the facts you uploaded. Anything missing from the CV is never made up.',
    'Відповіді про ваш досвід будуються лише на завантажених фактах. Чого немає в резюме, застосунок не вигадує.',
    '关于您经历的回答只基于您上传的事实。简历中没有的内容，应用不会编造。'
  ],
  'Проверка за 30 секунд': ['30-second check', 'Перевірка за 30 секунд', '30 秒检查'],
  'Нажмите «Начать» и задайте вопрос вслух, например: «Что такое идемпотентность в REST?» — или введите его. Появится окно подсказок.': [
    'Press “Start” and ask a question out loud, e.g. “What is idempotency in REST?” — or type it. The hints window will appear.',
    'Натисніть «Почати» і поставте питання вголос, наприклад: «Що таке ідемпотентність у REST?» — або введіть його. З’явиться вікно підказок.',
    '点击“开始”并大声提出一个问题，例如：“REST 中的幂等性是什么？”— 或者直接输入。提示窗口会随即出现。'
  ],
  'Идёт проверка… {left} с': ['Checking… {left} s', 'Іде перевірка… {left} с', '正在检查… {left} 秒'],
  Начать: ['Start', 'Почати', '开始'],
  'Распознано: {v}': ['Recognized: {v}', 'Розпізнано: {v}', '已识别：{v}'],
  '{provider} · {model} · первый токен {v} с': [
    '{provider} · {model} · first token {v} s',
    '{provider} · {model} · перший токен {v} с',
    '{provider} · {model} · 首个 token {v} 秒'
  ],
  'Последнее: согласие и честность': ['Last step: consent and honesty', 'Останнє: згода і чесність', '最后一步：同意与诚信'],
  'Записывать звук и использовать AI-подсказки можно только там, где это разрешено правилами и участники согласны. Copilot не обходит прокторинг и средства контроля и не обещает невидимости.':
    [
      'Record audio and use AI hints only where the rules allow it and participants agree. Copilot does not bypass proctoring or monitoring and does not promise invisibility.',
      'Записувати звук і використовувати AI-підказки можна лише там, де це дозволено правилами і учасники згодні. Copilot не обходить прокторинг і засоби контролю та не обіцяє невидимості.',
      '只有在规则允许且参与者同意的情况下，才可以录音并使用 AI 提示。Copilot 不会绕过监考或监控工具，也不承诺隐身。'
    ],
  'Сохранять историю сессий на этом компьютере': [
    'Keep session history on this computer',
    'Зберігати історію сесій на цьому комп’ютері',
    '在此电脑上保存会话历史'
  ],
  'Можно удалить в любой момент. Без истории нет восстановления после сбоя.': [
    'You can delete it any time. Without history there is no recovery after a crash.',
    'Можна видалити будь-коли. Без історії немає відновлення після збою.',
    '可随时删除。没有历史记录就无法在崩溃后恢复。'
  ],
  'Разрешить снимки экрана по моей команде': ['Allow screenshots on my command', 'Дозволити знімки екрана за моєю командою', '允许按我的指令截屏'],
  'Разрешить отправку в облачную модель': ['Allow sending to a cloud model', 'Дозволити надсилання в хмарну модель', '允许发送到云端模型'],
  'Нужно, только если модель для ответов — не на этом компьютере. Уходит вопрос, недавний транскрипт и подходящие фрагменты документов.': [
    'Needed only if the answer model is not on this computer. The question, recent transcript and relevant document chunks are sent.',
    'Потрібно, лише якщо модель для відповідей не на цьому комп’ютері. Надсилаються питання, недавній транскрипт і доречні фрагменти документів.',
    '仅当回答模型不在此电脑上时需要。发送的内容包括问题、最近的转录和相关文档片段。'
  ],
  'Я понимаю и буду сообщать участникам о записи и AI-обработке': [
    'I understand and will tell participants about recording and AI processing',
    'Я розумію і повідомлятиму учасникам про запис і AI-обробку',
    '我明白，并会告知参与者录音和 AI 处理的情况'
  ],
  'Настройка заняла {v} мин.': ['Setup took {v} min.', 'Налаштування зайняло {v} хв.', '设置用时 {v} 分钟。'],
  Готово: ['Done', 'Готово', '完成'],
  'HR / поведенческое': ['HR / behavioral', 'HR / поведінкове', 'HR / 行为面试'],
  'QA / тестирование': ['QA / testing', 'QA / тестування', 'QA / 测试'],
  'Coding-интервью': ['Coding interview', 'Coding-інтерв’ю', '编程面试'],
  'Рабочая встреча': ['Work meeting', 'Робоча зустріч', '工作会议'],
  'Максимально коротко': ['As short as possible', 'Максимально коротко', '尽量简短'],
  Естественно: ['Natural', 'Природно', '自然'],
  Академично: ['Academic', 'Академічно', '学术'],
  'На английском B2': ['English, B2 level', 'Англійською B2', '英语 B2 水平'],
  Резюме: ['CV', 'Резюме', '简历'],
  Вакансия: ['Job description', 'Вакансія', '职位'],
  Заметки: ['Notes', 'Нотатки', '笔记'],
  'Новый профиль': ['New profile', 'Новий профіль', '新档案'],
  '+ Профиль': ['+ Profile', '+ Профіль', '+ 档案'],
  'Название (например, «Яндекс — Senior Backend»)': [
    'Name (e.g. “Acme — Senior Backend”)',
    'Назва (наприклад, «Monobank — Senior Backend»)',
    '名称（例如“Acme — 高级后端”）'
  ],
  'Тип интервью': ['Interview type', 'Тип інтерв’ю', '面试类型'],
  'Стиль подачи': ['Delivery style', 'Стиль подачі', '表达风格'],
  'Заметки о себе и проектах (попадают в контекст как факты, которые вы подтверждаете)': [
    'Notes about you and your projects (added to context as facts you confirm)',
    'Нотатки про себе й проєкти (потрапляють у контекст як факти, які ви підтверджуєте)',
    '关于您自己和项目的笔记（作为您确认的事实加入上下文）'
  ],
  'Например: стек — Python/FastAPI, проект X: ускорил отчёты в 3 раза…': [
    'E.g.: stack — Python/FastAPI, project X: made reports 3× faster…',
    'Наприклад: стек — Python/FastAPI, проєкт X: пришвидшив звіти в 3 рази…',
    '例如：技术栈 — Python/FastAPI，项目 X：将报表速度提升 3 倍…'
  ],
  Сохранить: ['Save', 'Зберегти', '保存'],
  Сохранено: ['Saved', 'Збережено', '已保存'],
  'Удалить профиль': ['Delete profile', 'Видалити профіль', '删除档案'],
  'Документы профиля': ['Profile documents', 'Документи профілю', '档案文档'],
  '+ {v} (файл)': ['+ {v} (file)', '+ {v} (файл)', '+ {v}（文件）'],
  'Вставить текст': ['Paste text', 'Вставити текст', '粘贴文本'],
  'PDF, DOCX, TXT, MD. Текст извлекается и индексируется на этом компьютере. В ответ попадают только подходящие к вопросу фрагменты.': [
    'PDF, DOCX, TXT, MD. Text is extracted and indexed on this computer. Only chunks relevant to the question go into an answer.',
    'PDF, DOCX, TXT, MD. Текст витягується й індексується на цьому комп’ютері. У відповідь потрапляють лише фрагменти, доречні до питання.',
    'PDF、DOCX、TXT、MD。文本在此电脑上提取并建立索引。只有与问题相关的片段才会进入回答。'
  ],
  'Вставьте текст вакансии или резюме': ['Paste the job description or CV text', 'Вставте текст вакансії або резюме', '粘贴职位描述或简历文本'],
  '{v} (вставка)': ['{v} (pasted)', '{v} (вставка)', '{v}（粘贴）'],
  Добавить: ['Add', 'Додати', '添加'],
  '{chunks} фрагм.': ['{chunks} chunks', '{chunks} фрагм.', '{chunks} 个片段'],
  'Документов нет. Без резюме ответы будут общими — личный опыт не будет придумываться.': [
    'No documents. Without a CV answers stay generic — personal experience is never made up.',
    'Документів немає. Без резюме відповіді будуть загальними — особистий досвід не вигадуватиметься.',
    '没有文档。没有简历时回答会比较笼统 — 不会编造个人经历。'
  ],
  // renderer/dashboard/settings
  'Быстрый (процессор)': ['Fast (CPU)', 'Швидка (процесор)', '快速（CPU）'],
  '≈160 МБ': ['≈160 MB', '≈160 МБ', '≈160 MB'],
  '≈1 с на фразу на CPU. Подходит всем.': [
    '≈1 s per phrase on CPU. Works for everyone.',
    '≈1 с на фразу на CPU. Підходить усім.',
    'CPU 上每句约 1 秒。适合所有人。'
  ],
  'Точнее (процессор)': ['More accurate (CPU)', 'Точніша (процесор)', '更准确（CPU）'],
  '≈500 МБ': ['≈500 MB', '≈500 МБ', '≈500 MB'],
  '≈2 с на фразу — медленнее, но лучше на акцентах.': [
    '≈2 s per phrase — slower, but better with accents.',
    '≈2 с на фразу — повільніше, але краще з акцентами.',
    '每句约 2 秒 — 较慢，但对口音识别更好。'
  ],
  'Максимум (видеокарта NVIDIA)': ['Maximum (NVIDIA GPU)', 'Максимум (відеокарта NVIDIA)', '最高（NVIDIA 显卡）'],
  '≈1.3 ГБ': ['≈1.3 GB', '≈1.3 ГБ', '≈1.3 GB'],
  '≈0.1 с на фразу и лучшая точность. Первый запуск прогревается до 30 с.': [
    '≈0.1 s per phrase and the best accuracy. The first run warms up for up to 30 s.',
    '≈0.1 с на фразу і найкраща точність. Перший запуск прогрівається до 30 с.',
    '每句约 0.1 秒，准确度最高。首次运行需预热最多 30 秒。'
  ],
  'Смешанный — автоопределение (медленнее)': ['Mixed — auto-detect (slower)', 'Змішана — автовизначення (повільніше)', '混合 — 自动检测（较慢）'],
  'Загрузка {size}': ['Download {size}', 'Завантаження {size}', '下载 {size}'],
  'NVIDIA не найдена': ['NVIDIA not found', 'NVIDIA не знайдено', '未找到 NVIDIA'],
  Установлено: ['Installed', 'Встановлено', '已安装'],
  Доустановить: ['Finish install', 'Довстановити', '补全安装'],
  'Установить и выбрать': ['Install and select', 'Встановити й вибрати', '安装并选择'],
  'Загрузка: {name} — {v} / {v2} МБ': ['Downloading: {name} — {v} / {v2} MB', 'Завантаження: {name} — {v} / {v2} МБ', '正在下载：{name} — {v} / {v2} MB'],
  'Модели проверяются по SHA-256 после загрузки.': [
    'Models are verified by SHA-256 after download.',
    'Моделі перевіряються за SHA-256 після завантаження.',
    '模型下载后会通过 SHA-256 校验。'
  ],
  'Установка остановлена до загрузки модели — компьютер не прошёл проверку:': [
    'Installation stopped before the model download — this computer did not pass the check:',
    'Установлення зупинено до завантаження моделі — комп’ютер не пройшов перевірку:',
    '安装已在下载模型前停止 — 此电脑未通过检查：'
  ],
  'Всё равно установить': ['Install anyway', 'Усе одно встановити', '仍然安装'],
  'Распознавание речи не запускается': ['Speech recognition does not start', 'Розпізнавання мовлення не запускається', '语音识别无法启动'],
  'Сигнал есть — всё слышно.': ['Signal detected — all good.', 'Сигнал є — усе чути.', '有信号 — 一切都能听到。'],
  'Очень тихо — проверьте громкость.': ['Very quiet — check the volume.', 'Дуже тихо — перевірте гучність.', '声音很小 — 请检查音量。'],
  'Тишина. Проверьте выбранный микрофон и его громкость в Windows.': [
    'Silence. Check the selected microphone and its volume in Windows.',
    'Тиша. Перевірте вибраний мікрофон і його гучність у Windows.',
    '无声。请检查所选麦克风及其在 Windows 中的音量。'
  ],
  'Тишина. Включите звук в звонке/видео во время проверки.': [
    'Silence. Play sound in a call or video during the check.',
    'Тиша. Увімкніть звук у дзвінку чи відео під час перевірки.',
    '无声。检查时请在通话或视频中播放声音。'
  ],
  'Ошибка: {message}': ['Error: {message}', 'Помилка: {message}', '错误：{message}'],
  'Слушаю 4 с…': ['Listening for 4 s…', 'Слухаю 4 с…', '正在聆听 4 秒…'],
  'Слышит ли меня?': ['Can it hear me?', 'Чи чує мене?', '能听到我吗？'],
  'Слышит ли собеседника?': ['Can it hear the other person?', 'Чи чує співрозмовника?', '能听到对方吗？'],
  'Мой микрофон': ['My microphone', 'Мій мікрофон', '我的麦克风'],
  'Ваша речь — источник «user»': ['Your speech — the “user” source', 'Ваше мовлення — джерело «user»', '您的讲话 — “user”来源'],
  'Системный по умолчанию': ['System default', 'Системний за замовчуванням', '系统默认'],
  'Звук с выбранного устройства воспроизведения: наушников, динамиков или канала Sonar.': [
    'Audio from the selected playback device: headphones, speakers or a Sonar channel.',
    'Звук із вибраного пристрою відтворення: навушників, динаміків або каналу Sonar.',
    '来自所选播放设备的声音：耳机、扬声器或 Sonar 通道。'
  ],
  'Источник звука собеседника — устройство воспроизведения': [
    'Source of the other person’s audio — playback device',
    'Джерело звуку співрозмовника — пристрій відтворення',
    '对方音频来源 — 播放设备'
  ],
  'Автоматически — системный звук': ['Automatic — system audio', 'Автоматично — системний звук', '自动 — 系统音频'],
  'Выбранное устройство (список не получен)': ['The selected device (list unavailable)', 'Вибраний пристрій (список не отримано)', '所选设备（无法获取列表）'],
  'Список устройств не получен: {why}': ['Could not list the devices: {why}', 'Список пристроїв не отримано: {why}', '无法获取设备列表：{why}'],
  'Проверен весь звук Windows: {why}.': ['Checked all Windows audio: {why}.', 'Перевірено весь звук Windows: {why}.', '检查的是 Windows 的全部声音：{why}。'],
  'Если сессия начнётся сейчас, вместо выбранного устройства будет слышен весь звук Windows. Выбор сохранён: каждая новая сессия сначала пробует его.': [
    'If a session starts now, all Windows audio will be captured instead of the selected device. Your choice is kept: every new session tries it first.',
    'Якщо сесія почнеться зараз, замість вибраного пристрою буде чути весь звук Windows. Вибір збережено: кожна нова сесія спершу пробує його.',
    '如果现在开始会话，将收听 Windows 的全部声音，而不是所选设备。您的选择已保留：每次新会话都会先尝试它。'
  ],
  'Если помощник loopback.exe не заработает, вместо выбранного устройства будет слышен весь звук Windows, и статус об этом скажет. Если устройство отключено, приложение ждёт его.':
    [
      'If the helper loopback.exe does not work, all Windows audio will be captured instead of the selected device, and the status will say so. If the device is disconnected, the app waits for it.',
      'Якщо помічник loopback.exe не запрацює, замість вибраного пристрою буде чути весь звук Windows, і статус про це скаже. Якщо пристрій від’єднано, програма чекає на нього.',
      '如果辅助程序 loopback.exe 无法工作，将收听 Windows 的全部声音而不是所选设备，状态栏会说明。如果设备已断开，应用会等待它。'
    ],
  'Выбранное устройство недоступно': ['The selected device is unavailable', 'Вибраний пристрій недоступний', '所选设备不可用'],
  '«Автоматически» — весь звук Windows, как раньше. Отдельное устройство полезно, если звонок идёт в другие наушники или в канал виртуального микшера (например, Chat в SteelSeries Sonar). Выбор применяется при запуске новой сессии.':
    [
      '“Automatic” captures all Windows audio, as before. A specific device helps when the call goes to other headphones or to a virtual mixer channel (for example, Chat in SteelSeries Sonar). The choice applies when a new session starts.',
      '«Автоматично» — увесь звук Windows, як і раніше. Окремий пристрій корисний, якщо дзвінок іде в інші навушники або в канал віртуального мікшера (наприклад, Chat у SteelSeries Sonar). Вибір застосовується під час запуску нової сесії.',
      '“自动”捕获 Windows 的全部声音，与以前相同。如果通话声音输出到另一副耳机或虚拟混音器通道（例如 SteelSeries Sonar 中的 Chat），选择具体设备会更有用。该选择在开始新会话时生效。'
    ],
  'Совет: наушники убирают эхо собеседника в микрофоне.': [
    'Tip: headphones keep the other person’s voice out of your mic.',
    'Порада: навушники прибирають луну співрозмовника в мікрофоні.',
    '提示：戴耳机可以避免对方声音进入您的麦克风。'
  ],
  Устройства: ['Devices', 'Пристрої', '设备'],
  'Сырое аудио на диск не пишется. Пауза и «Завершить» останавливают захват полностью.': [
    'Raw audio is never written to disk. Pause and “Stop” halt capture completely.',
    'Сире аудіо на диск не записується. Пауза і «Завершити» повністю зупиняють захоплення.',
    '原始音频不会写入磁盘。“暂停”和“结束”会完全停止捕获。'
  ],
  'Распознавание речи (локально, whisper.cpp)': [
    'Speech recognition (local, whisper.cpp)',
    'Розпізнавання мовлення (локально, whisper.cpp)',
    '语音识别（本地，whisper.cpp）'
  ],
  'Язык речи': ['Speech language', 'Мова мовлення', '语音语言'],
  'Потоков процессора': ['CPU threads', 'Потоків процесора', 'CPU 线程数'],
  'Конец фразы': ['End of phrase', 'Кінець фрази', '句末判定'],
  'Надёжнее — пауза 0,7 с (по умолчанию)': [
    'More reliable — 0.7 s pause (default)',
    'Надійніше — пауза 0,7 с (за замовчуванням)',
    '更可靠 — 停顿 0.7 秒（默认）'
  ],
  'Быстрее — пауза 0,4 с': ['Faster — 0.4 s pause', 'Швидше — пауза 0,4 с', '更快 — 停顿 0.4 秒'],
  'Быстрее — ответ раньше, но вопрос с паузой может разбиться на части. Применяется к следующей сессии.': [
    'Faster gives an answer sooner, but a question with a pause in it may get split into parts. Applies to the next session.',
    'Швидше — відповідь раніше, але питання з паузою може розбитися на частини. Застосовується до наступної сесії.',
    '更快 — 回答更早出现，但中间有停顿的问题可能被拆成几段。从下一次会话开始生效。'
  ],
  'Словарь терминов — помогает правильно писать названия (через запятую)': [
    'Term glossary — helps spell names correctly (comma-separated)',
    'Словник термінів — допомагає правильно писати назви (через кому)',
    '术语表 — 帮助正确拼写名称（用逗号分隔）'
  ],
  'Последняя задержка распознавания: {lastLatencyMs} мс': [
    'Last recognition latency: {lastLatencyMs} ms',
    'Остання затримка розпізнавання: {lastLatencyMs} мс',
    '最近一次识别延迟：{lastLatencyMs} 毫秒'
  ],
  'Быстрый ответ (Say it, тезисы)': ['Quick answer (Say it, talking points)', 'Швидка відповідь (Say it, тези)', '快速回答（Say it、要点）'],
  'Снимки экрана (vision)': ['Screenshots (vision)', 'Знімки екрана (vision)', '屏幕截图（视觉）'],
  Классификация: ['Classification', 'Класифікація', '分类'],
  'Итог встречи': ['Meeting summary', 'Підсумок зустрічі', '会议总结'],
  'нужен ключ': ['key required', 'потрібен ключ', '需要密钥'],
  'без ключа': ['no key', 'без ключа', '无需密钥'],
  Название: ['Name', 'Назва', '名称'],
  'Адрес API': ['API address', 'Адреса API', 'API 地址'],
  'API-ключ': ['API key', 'API-ключ', 'API 密钥'],
  '(сохранён — введите новый, чтобы заменить)': [
    '(saved — enter a new one to replace it)',
    '(збережено — введіть новий, щоб замінити)',
    '（已保存 — 输入新密钥即可替换）'
  ],
  '(не обязателен)': ['(optional)', '(необов’язковий)', '（可选）'],
  'где взять': ['where to get it', 'де взяти', '在哪里获取'],
  'Ждать первый токен, мс': ['First token timeout, ms', 'Чекати перший токен, мс', '首个 token 等待时间，毫秒'],
  'Разрешить как запасной': ['Allow as fallback', 'Дозволити як резервний', '允许作为备用'],
  'Если основной провайдер недоступен (429/5xx/таймаут), запрос можно отправить сюда. Без этой галочки данные сюда не попадут.': [
    'If the main provider is unavailable (429/5xx/timeout), the request can go here. Without this box, no data is sent here.',
    'Якщо основний провайдер недоступний (429/5xx/таймаут), запит можна надіслати сюди. Без цієї позначки дані сюди не потраплять.',
    '如果主提供商不可用（429/5xx/超时），请求可以发到这里。不勾选此项，数据不会发送到这里。'
  ],
  'Ключ шифруется Windows (DPAPI) и не попадает в настройки, логи и экспорт.': [
    'The key is encrypted by Windows (DPAPI) and never ends up in settings, logs or exports.',
    'Ключ шифрується Windows (DPAPI) і не потрапляє в налаштування, журнали й експорт.',
    '密钥由 Windows（DPAPI）加密，不会出现在设置、日志和导出中。'
  ],
  'ID модели': ['Model ID', 'ID моделі', '模型 ID'],
  '— выберите модель —': ['— choose a model —', '— виберіть модель —', '— 选择模型 —'],
  'загрузка…': ['loading…', 'завантаження…', '加载中…'],
  'Обновить список из API': ['Refresh the list from the API', 'Оновити список з API', '从 API 刷新列表'],
  список: ['list', 'список', '列表'],
  вручную: ['manual', 'вручну', '手动'],
  'Соединение:': ['Connection:', 'З’єднання:', '连接：'],
  'ок, {models} моделей, {latencyMs} мс': [
    'ok, {models} models, {latencyMs} ms',
    'ок, {models} моделей, {latencyMs} мс',
    '正常，{models} 个模型，{latencyMs} 毫秒'
  ],
  'Текст:': ['Text:', 'Текст:', '文本：'],
  'ок, первый токен {ms} мс («{sample}»)': [
    'ok, first token {ms} ms (“{sample}”)',
    'ок, перший токен {ms} мс («{sample}»)',
    '正常，首个 token {ms} 毫秒（“{sample}”）'
  ],
  'Изображение:': ['Image:', 'Зображення:', '图像：'],
  'ок, модель видит картинки': ['ok, the model can see images', 'ок, модель бачить зображення', '正常，模型可以看到图片'],
  'нет — {error}. Для снимков будет локальный OCR.': [
    'no — {error}. Screenshots will use local OCR.',
    'ні — {error}. Для знімків буде локальний OCR.',
    '否 — {error}。截图将使用本地 OCR。'
  ],
  'Проверяю…': ['Checking…', 'Перевіряю…', '正在检查…'],
  '— не использовать —': ['— don’t use —', '— не використовувати —', '— 不使用 —'],
  'Подключённые провайдеры': ['Connected providers', 'Підключені провайдери', '已连接的提供商'],
  '+ Добавить': ['+ Add', '+ Додати', '+ 添加'],
  'ключ в DPAPI': ['key in DPAPI', 'ключ у DPAPI', '密钥在 DPAPI 中'],
  запасной: ['fallback', 'резервний', '备用'],
  Изменить: ['Change', 'Змінити', '更改'],
  'Пока нет. Для работы без интернета выберите Ollama.': [
    'None yet. Pick Ollama to work offline.',
    'Поки немає. Для роботи без інтернету виберіть Ollama.',
    '暂无。如需离线使用，请选择 Ollama。'
  ],
  'Какая модель за что отвечает': ['Which model does what', 'Яка модель за що відповідає', '各模型的用途'],
  'Список моделей берётся из API провайдера. Новую модель можно вписать вручную.': [
    'The model list comes from the provider’s API. You can type a new model in manually.',
    'Список моделей береться з API провайдера. Нову модель можна вписати вручну.',
    '模型列表来自提供商的 API。新模型可以手动输入。'
  ],
  Провайдеры: ['Providers', 'Провайдери', '提供商'],
  'Речь и звук': ['Speech & audio', 'Мова й звук', '语音与音频'],
  Подсказки: ['Overlay', 'Підказки', '提示窗口'],
  Приватность: ['Privacy', 'Приватність', '隐私'],
  Расходы: ['Spending', 'Витрати', '费用'],
  Диагностика: ['Diagnostics', 'Діагностика', '诊断'],
  'Окно подсказок': ['Overlay window', 'Вікно підказок', '提示窗口'],
  'Показать / скрыть': ['Show / hide', 'Показати / сховати', '显示 / 隐藏'],
  'Непрозрачность фона: {v}%': ['Background opacity: {v}%', 'Непрозорість фону: {v}%', '背景不透明度：{v}%'],
  'Фон окна подсказок просвечивает, текст остаётся чётким. 100% — непрозрачный.': [
    'The overlay background shows through while the text stays crisp. 100% is opaque.',
    'Фон вікна підказок просвічує, текст лишається чітким. 100% — непрозорий.',
    '提示窗口背景半透明，文字保持清晰。100% 为不透明。'
  ],
  'Размер шрифта: {v}%': ['Font size: {v}%', 'Розмір шрифту: {v}%', '字体大小：{v}%'],
  Тема: ['Theme', 'Тема', '主题'],
  Тёмная: ['Dark', 'Темна', '深色'],
  Светлая: ['Light', 'Світла', '浅色'],
  'Поверх всех окон': ['Always on top', 'Поверх усіх вікон', '始终置顶'],
  'Отвечать автоматически на распознанный вопрос': [
    'Answer recognized questions automatically',
    'Відповідати автоматично на розпізнане питання',
    '自动回答识别出的问题'
  ],
  'Выключено — ответ по кнопке/горячей клавише: дешевле и предсказуемее. Сомнительные реплики всегда показываются как «Возможный вопрос» без генерации.': [
    'Off — answers come on a button or shortcut: cheaper and more predictable. Uncertain lines always show as “Possible question” without generating.',
    'Вимкнено — відповідь за кнопкою чи гарячою клавішею: дешевше й передбачуваніше. Сумнівні репліки завжди показуються як «Можливе питання» без генерації.',
    '关闭 — 通过按钮或快捷键回答：更省钱，也更可控。不确定的发言始终显示为“可能的问题”，不会生成回答。'
  ],
  'Окно перетаскивается за верхнюю полосу и меняет размер за края. Положение и монитор запоминаются. Окно никогда не забирает фокус клавиатуры.': [
    'Drag the window by its top bar and resize it by the edges. Position and monitor are remembered. The window never takes keyboard focus.',
    'Вікно перетягується за верхню смугу і змінює розмір за краї. Положення й монітор запам’ятовуються. Вікно ніколи не забирає фокус клавіатури.',
    '拖动顶部栏可移动窗口，拖动边缘可调整大小。位置和显示器会被记住。窗口从不抢占键盘焦点。'
  ],
  'Защита от демонстрации экрана': ['Screen sharing protection', 'Захист від демонстрації екрана', '屏幕共享保护'],
  'Скрывать окно подсказок из захвата экрана': [
    'Hide the overlay from screen capture',
    'Приховувати вікно підказок із захоплення екрана',
    '在屏幕捕获中隐藏提示窗口'
  ],
  'Статус: {label}': ['Status: {label}', 'Статус: {label}', '状态：{label}'],
  'Это системный флаг Windows (SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE). Он': [
    'This is a Windows system flag (SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE). It',
    'Це системний прапорець Windows (SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE). Він',
    '这是 Windows 系统标志（SetWindowDisplayAffinity、WDA_EXCLUDEFROMCAPTURE）。它'
  ],
  'не гарантирует': ['does not guarantee', 'не гарантує', '不保证'],
  'невидимость: разные программы захватывают экран по-разному, и мы не обходим средства контроля. Режим тренировки работает полноценно без него.': [
    'invisibility: different programs capture the screen differently, and we do not bypass monitoring tools. Practice mode works fully without it.',
    'невидимість: різні програми захоплюють екран по-різному, і ми не обходимо засоби контролю. Режим тренування повноцінно працює без нього.',
    '隐身：不同程序捕获屏幕的方式不同，我们也不会绕过监控工具。练习模式在没有它的情况下也能完整使用。'
  ],
  'Как проверить у себя (2 минуты):': ['How to check it yourself (2 minutes):', 'Як перевірити в себе (2 хвилини):', '自行检查方法（2 分钟）：'],
  'Откройте подсказки (оверлей) поверх окна.': [
    'Open the overlay on top of a window.',
    'Відкрийте підказки (оверлей) поверх вікна.',
    '在某个窗口上方打开提示窗口（悬浮窗）。'
  ],
  'Начните демонстрацию экрана в Zoom/Meet/Teams или OBS.': [
    'Start sharing your screen in Zoom/Meet/Teams or OBS.',
    'Почніть демонстрацію екрана в Zoom/Meet/Teams або OBS.',
    '在 Zoom/Meet/Teams 或 OBS 中开始屏幕共享。'
  ],
  'Посмотрите на результат со второго устройства/второго аккаунта или в окне предпросмотра OBS.': [
    'Look at the result from a second device or account, or in the OBS preview.',
    'Подивіться на результат з другого пристрою чи другого акаунта або у вікні попереднього перегляду OBS.',
    '从第二台设备/第二个帐户或在 OBS 预览窗口中查看结果。'
  ],
  'Оверлей не виден — защита работает для этого способа захвата. Виден — не полагайтесь на неё.': [
    'Overlay not visible — protection works for this capture method. Visible — do not rely on it.',
    'Оверлей не видно — захист працює для цього способу захоплення. Видно — не покладайтеся на нього.',
    '看不到悬浮窗 — 保护对这种捕获方式有效。能看到 — 不要依赖它。'
  ],
  'Проверено автоматически: захват экрана Chromium (Electron desktopCapturer) — окно исключается. Не проверено: Zoom, Teams, Meet, OBS Game/Window Capture, RDP — проверьте сами по шагам выше.':
    [
      'Checked automatically: Chromium screen capture (Electron desktopCapturer) excludes the window. Not checked: Zoom, Teams, Meet, OBS Game/Window Capture, RDP — check them yourself with the steps above.',
      'Перевірено автоматично: захоплення екрана Chromium (Electron desktopCapturer) — вікно виключається. Не перевірено: Zoom, Teams, Meet, OBS Game/Window Capture, RDP — перевірте самі за кроками вище.',
      '已自动检查：Chromium 屏幕捕获（Electron desktopCapturer）— 窗口被排除。未检查：Zoom、Teams、Meet、OBS 游戏/窗口捕获、RDP — 请按上述步骤自行检查。'
    ],
  'Скрывать из захвата и главное окно, и выбор области': [
    'Also hide the main window and the region picker from capture',
    'Приховувати із захоплення і головне вікно, і вибір області',
    '同时在捕获中隐藏主窗口和区域选择'
  ],
  'Тот же флаг Windows. Если на звонке попросят показать экран, окна Copilot не попадут в поток — но вы их видите. Не гарантия: зависит от программы захвата.':
    [
      'The same Windows flag. If you are asked to share your screen on a call, Copilot windows stay out of the stream — but you still see them. Not a guarantee: it depends on the capture program.',
      'Той самий прапорець Windows. Якщо під час дзвінка попросять показати екран, вікна Copilot не потраплять у потік — але ви їх бачите. Не гарантія: залежить від програми захоплення.',
      '同一个 Windows 标志。如果通话中被要求共享屏幕，Copilot 的窗口不会出现在画面中 — 但您自己能看到。这不是保证：取决于捕获程序。'
    ],
  'Окно и трей': ['Window & tray', 'Вікно й трей', '窗口与托盘'],
  'Сворачивать в трей при закрытии и сворачивании': [
    'Minimize to tray on close and minimize',
    'Згортати в трей під час закриття і згортання',
    '关闭和最小化时缩小到托盘'
  ],
  'Окно прячется в значок рядом с часами, приложение и сессия продолжают работать. Полный выход — через меню значка в трее.': [
    'The window hides into the tray icon; the app and session keep running. Quit fully from the tray icon menu.',
    'Вікно ховається в значок біля годинника, застосунок і сесія продовжують працювати. Повний вихід — через меню значка в треї.',
    '窗口会隐藏到时钟旁的图标中，应用和会话继续运行。完全退出请使用托盘图标菜单。'
  ],
  'Аварийная остановка полностью закрывает приложение': [
    'Emergency stop quits the app completely',
    'Аварійна зупинка повністю закриває застосунок',
    '紧急停止时完全关闭应用'
  ],
  'По умолчанию аварийная остановка только глушит захват и прячет подсказки, а приложение остаётся в трее. С этой опцией — приложение полностью завершается (процесса не остаётся).':
    [
      'By default an emergency stop only cuts capture and hides the overlay, and the app stays in the tray. With this option the app quits completely (no process is left).',
      'За замовчуванням аварійна зупинка лише вимикає захоплення і ховає підказки, а застосунок лишається в треї. З цією опцією застосунок повністю завершується (процесу не лишається).',
      '默认情况下，紧急停止只会切断捕获并隐藏提示，应用仍留在托盘中。启用此选项后，应用会完全退出（不留下进程）。'
    ],
  'Показать / скрыть подсказки': ['Show / hide overlay', 'Показати / сховати підказки', '显示 / 隐藏提示'],
  'Пауза / продолжить (или начать сессию)': ['Pause / resume (or start a session)', 'Пауза / продовжити (або почати сесію)', '暂停 / 继续（或开始会话）'],
  'Прокрутить подсказки вверх': ['Scroll overlay up', 'Прокрутити підказки вгору', '向上滚动提示'],
  'Прокрутить подсказки вниз': ['Scroll overlay down', 'Прокрутити підказки вниз', '向下滚动提示'],
  'Развернуть / подробный ответ': ['Expand / detailed answer', 'Розгорнути / детальна відповідь', '展开 / 详细回答'],
  'Аварийная остановка всего': ['Stop everything', 'Аварійна зупинка всього', '紧急停止全部'],
  'Глобальные горячие клавиши': ['Global shortcuts', 'Глобальні гарячі клавіші', '全局快捷键'],
  'Работают из любой программы (IDE, Zoom, OBS) и не перехватывают остальной ввод. Нажмите «Изменить», затем сочетание с Ctrl/Alt/Shift.': [
    'They work from any program (IDE, Zoom, OBS) and do not intercept other input. Press “Change”, then a combination with Ctrl/Alt/Shift.',
    'Працюють із будь-якої програми (IDE, Zoom, OBS) і не перехоплюють інше введення. Натисніть «Змінити», потім комбінацію з Ctrl/Alt/Shift.',
    '在任何程序中都有效（IDE、Zoom、OBS），且不会拦截其他输入。点击“更改”，然后按下包含 Ctrl/Alt/Shift 的组合键。'
  ],
  'Нажмите сочетание…': ['Press a combination…', 'Натисніть сполучення…', '请按下组合键…'],
  Разрешения: ['Permissions', 'Дозволи', '权限'],
  'Захват микрофона': ['Microphone capture', 'Захоплення мікрофона', '麦克风捕获'],
  'Захват системного звука (голос собеседника)': [
    'System audio capture (the other person’s voice)',
    'Захоплення системного звуку (голос співрозмовника)',
    '系统音频捕获（对方的声音）'
  ],
  'Снимки экрана по моей команде': ['Screenshots on my command', 'Знімки екрана за моєю командою', '按我的指令截屏'],
  'Никогда не делаются автоматически и не отправляются без подтверждения.': [
    'Never taken automatically and never sent without confirmation.',
    'Ніколи не робляться автоматично і не надсилаються без підтвердження.',
    '从不自动截屏，未经确认也不会发送。'
  ],
  'Отправка текста облачным провайдерам': ['Send text to cloud providers', 'Надсилання тексту хмарним провайдерам', '向云端提供商发送文本'],
  'Нужно для OpenAI / Anthropic / Gemini / AnyModel. Для Ollama не требуется.': [
    'Needed for OpenAI / Anthropic / Gemini / AnyModel. Not needed for Ollama.',
    'Потрібно для OpenAI / Anthropic / Gemini / AnyModel. Для Ollama не потрібно.',
    'OpenAI / Anthropic / Gemini / AnyModel 需要。Ollama 不需要。'
  ],
  'Телеметрии нет: приложение ничего не отправляет своим разработчикам.': [
    'No telemetry: the app sends nothing to its developers.',
    'Телеметрії немає: застосунок нічого не надсилає своїм розробникам.',
    '无遥测：应用不会向开发者发送任何数据。'
  ],
  'Работать без интернета': ['Work without internet', 'Працювати без інтернету', '离线工作'],
  'Блокирует все внешние адреса на уровне приложения. Работают только локальные модели (Ollama, LM Studio) и локальное распознавание.': [
    'Blocks all external addresses inside the app. Only local models (Ollama, LM Studio) and local recognition work.',
    'Блокує всі зовнішні адреси на рівні застосунку. Працюють лише локальні моделі (Ollama, LM Studio) і локальне розпізнавання.',
    '在应用层面阻止所有外部地址。仅本地模型（Ollama、LM Studio）和本地语音识别可用。'
  ],
  Данные: ['Data', 'Дані', '数据'],
  'История, транскрипты и индексы документов лежат в SQLite в': [
    'History, transcripts and document indexes are stored in SQLite in',
    'Історія, транскрипти й індекси документів зберігаються в SQLite у',
    '历史记录、转录和文档索引存储在 SQLite 中，位置：'
  ],
  '. Ключи — в отдельном файле, зашифрованном Windows (DPAPI). Сырое аудио не сохраняется.': [
    '. Keys are in a separate file encrypted by Windows (DPAPI). Raw audio is never saved.',
    '. Ключі — в окремому файлі, зашифрованому Windows (DPAPI). Сире аудіо не зберігається.',
    '。密钥保存在由 Windows（DPAPI）加密的单独文件中。原始音频不会被保存。'
  ],
  'Важно: то, что приложение не шлёт данные своим серверам, не значит, что данные не уходят провайдеру модели. Облачный провайдер получает текст вопроса и выбранный контекст по своей политике данных.':
    [
      'Note: the app not sending data to its own servers does not mean nothing reaches the model provider. A cloud provider receives the question text and the chosen context under its own data policy.',
      'Важливо: те, що застосунок не надсилає дані своїм серверам, не означає, що дані не йдуть провайдеру моделі. Хмарний провайдер отримує текст питання й вибраний контекст згідно зі своєю політикою даних.',
      '注意：应用不向自己的服务器发送数据，并不意味着数据不会发送给模型提供商。云端提供商会按照其数据政策接收问题文本和所选上下文。'
    ],
  'История и журнал диагностики удалены.': ['History and diagnostics log deleted.', 'Історію та журнал діагностики видалено.', '历史记录和诊断日志已删除。'],
  'Удалить всю историю': ['Delete all history', 'Видалити всю історію', '删除全部历史记录'],
  'Ответственность за допустимость записи и AI-подсказок в конкретном интервью/встрече — на пользователе. Сообщайте участникам о записи.': [
    'You are responsible for whether recording and AI assistance are allowed in a given interview or meeting. Tell participants about recording.',
    'Відповідальність за допустимість запису та AI-підказок у конкретному інтерв’ю чи зустрічі — на користувачеві. Повідомляйте учасників про запис.',
    '在具体的面试或会议中是否允许录音和使用 AI 提示，由用户自行负责。请告知参与者正在录音。'
  ],
  Лимиты: ['Limits', 'Ліміти', '上限'],
  'Максимум $ за сессию (пусто — без лимита)': [
    'Max $ per session (empty — no limit)',
    'Максимум $ за сесію (порожньо — без ліміту)',
    '每次会话最高 $（留空 — 无上限）'
  ],
  'Максимум $ в день': ['Max $ per day', 'Максимум $ на день', '每天最高 $'],
  'Запросов в минуту': ['Requests per minute', 'Запитів на хвилину', '每分钟请求数'],
  'Одновременных запросов': ['Concurrent requests', 'Одночасних запитів', '并发请求数'],
  'При достижении лимита платные запросы останавливаются до вашего подтверждения. Провайдер сам не переключается. Локальные модели лимитом $ не ограничиваются.':
    [
      'When a limit is reached, paid requests stop until you confirm. The provider never switches on its own. Local models are not subject to $ limits.',
      'Коли ліміт досягнуто, платні запити зупиняються до вашого підтвердження. Провайдер сам не перемикається. Локальні моделі лімітом $ не обмежуються.',
      '达到上限后，付费请求会暂停，直到您确认。提供商不会自动切换。本地模型不受 $ 上限限制。'
    ],
  'Цены моделей': ['Model prices', 'Ціни моделей', '模型价格'],
  'Цены меняются — впишите актуальные с сайта провайдера ($ за 1 млн токенов). Без цены расход показывается как «Цена неизвестна», а не $0.': [
    'Prices change — enter current ones from the provider’s site ($ per 1M tokens). Without a price, spending shows as “Price unknown”, not $0.',
    'Ціни змінюються — впишіть актуальні з сайту провайдера ($ за 1 млн токенів). Без ціни витрата показується як «Ціна невідома», а не $0.',
    '价格会变化 — 请填写提供商网站上的最新价格（每 100 万 token 的 $）。没有价格时，花费显示为“价格未知”，而不是 $0。'
  ],
  вход: ['input', 'вхід', '输入'],
  выход: ['output', 'вихід', '输出'],
  'Сначала выберите модели на вкладке «Провайдеры».': [
    'Choose models on the “Providers” tab first.',
    'Спершу виберіть моделі на вкладці «Провайдери».',
    '请先在“提供商”选项卡中选择模型。'
  ],
  'Текущая сессия': ['Current session', 'Поточна сесія', '当前会话'],
  'Запросов: {requests} · расход: {usd}': ['Requests: {requests} · spent: {usd}', 'Запитів: {requests} · витрати: {usd}', '请求：{requests} · 花费：{usd}'],
  ' · без цены: {unknownPriced}': [' · no price: {unknownPriced}', ' · без ціни: {unknownPriced}', ' · 无价格：{unknownPriced}'],
  'Проверка системы': ['System check', 'Перевірка системи', '系统检查'],
  'Запустить проверку': ['Run check', 'Запустити перевірку', '运行检查'],
  'Установить OCR (≈10 МБ)': ['Install OCR (≈10 MB)', 'Встановити OCR (≈10 МБ)', '安装 OCR（≈10 MB）'],
  'Проверит ключи, распознавание, соединение с моделями, горячие клавиши, защиту окна, офлайн-режим и базу.': [
    'Checks keys, recognition, model connections, shortcuts, window protection, offline mode and the database.',
    'Перевірить ключі, розпізнавання, з’єднання з моделями, гарячі клавіші, захист вікна, офлайн-режим і базу.',
    '将检查密钥、语音识别、模型连接、快捷键、窗口保护、离线模式和数据库。'
  ],
  'Проблема в Copilot': ['Problem in Copilot', 'Проблема в Copilot', 'Copilot 出现问题'],
  'Журнал (без ключей и текстов разговоров)': ['Log (no keys or conversation text)', 'Журнал (без ключів і текстів розмов)', '日志（不含密钥和对话文本）'],
  Пусто: ['Empty', 'Порожньо', '空'],
  // renderer/dashboard
  уровень: ['level', 'рівень', '电平'],
  'Отчёт скопирован — вставьте его в сообщение о проблеме.': [
    'Report copied — paste it into your problem report.',
    'Звіт скопійовано — вставте його в повідомлення про проблему.',
    '报告已复制 — 请将其粘贴到问题反馈中。'
  ],
  'Отчёт скопирован. Вставьте его в форму на GitHub, проверьте и отправьте.': [
    'Report copied. Paste it into the GitHub form, review it and submit.',
    'Звіт скопійовано. Вставте його у форму на GitHub, перевірте й надішліть.',
    '报告已复制。请将其粘贴到 GitHub 表单中，检查后提交。'
  ],
  'Скопировать отчёт диагностики': ['Copy diagnostics report', 'Скопіювати звіт діагностики', '复制诊断报告'],
  'Сообщить о проблеме на GitHub': ['Report a problem on GitHub', 'Повідомити про проблему на GitHub', '在 GitHub 上报告问题'],
  'В отчёте версии, железо, состояние распознавания и технический журнал — без ключей и текстов разговоров.': [
    'The report contains versions, hardware, speech recognition state and a technical log — no keys and no conversation text.',
    'У звіті — версії, залізо, стан розпізнавання й технічний журнал — без ключів і текстів розмов.',
    '报告包含版本、硬件、语音识别状态和技术日志 — 不含密钥和对话文本。'
  ],
  // shared
  'выбранное устройство воспроизведения недоступно': [
    'the selected playback device is unavailable',
    'вибраний пристрій відтворення недоступний',
    '所选播放设备不可用'
  ],
  'Собеседника не слышно: выбранное устройство воспроизведения недоступно. Подключите его, и звук вернётся сам; другое устройство из «Настройки → Речь и звук» включится со следующей сессии.': [
    'The other person cannot be heard: the selected playback device is unavailable. Connect it and the sound comes back by itself; another device from «Settings → Speech & audio» takes effect with the next session.',
    'Співрозмовника не чути: вибраний пристрій відтворення недоступний. Під’єднайте його, і звук повернеться сам; інший пристрій із «Налаштування → Мова й звук» увімкнеться з наступної сесії.',
    '听不到对方的声音：所选播放设备不可用。重新连接后声音会自动恢复；在“设置 → 语音与音频”中选择的其他设备将从下一次会话开始生效。'
  ],
  'помощник loopback.exe не найден': ['the helper loopback.exe was not found', 'помічник loopback.exe не знайдено', '未找到辅助程序 loopback.exe'],
  'помощник loopback.exe не запускается или завершился с ошибкой': [
    'the helper loopback.exe does not start or has failed',
    'помічник loopback.exe не запускається або завершився з помилкою',
    '辅助程序 loopback.exe 无法启动或运行出错'
  ],
  'помощник loopback.exe не отвечает': ['the helper loopback.exe is not responding', 'помічник loopback.exe не відповідає', '辅助程序 loopback.exe 无响应'],
  'слышен весь звук Windows, потому что {why}': [
    'all Windows audio is being captured because {why}',
    'чути весь звук Windows, бо {why}',
    '正在收听 Windows 的全部声音，因为{why}'
  ],
  'Захватывается ВЕСЬ звук Windows, а не только выбранное устройство, потому что {why}. Вместе с собеседником слышно всё остальное, что играет на компьютере.': [
    'ALL Windows audio is being captured, not just the selected device, because {why}. Everything else playing on this computer is heard along with the other person.',
    'Захоплюється ВЕСЬ звук Windows, а не лише вибраний пристрій, бо {why}. Разом зі співрозмовником чути все інше, що грає на комп’ютері.',
    '正在捕获 Windows 的全部声音，而不只是所选设备，因为{why}。除对方外，电脑上播放的其他声音也会被收进来。'
  ],
  // renderer/lib
  'выключен в настройках': ['off in settings', 'вимкнено в налаштуваннях', '已在设置中关闭'],
  пауза: ['paused', 'пауза', '已暂停'],
  'микрофон недоступен: {msg}. Выберите другое устройство в настройках': [
    'microphone unavailable: {msg}. Pick another device in Settings',
    'мікрофон недоступний: {msg}. Виберіть інший пристрій у налаштуваннях',
    '麦克风不可用：{msg}。请在设置中选择其他设备'
  ],
  'звук собеседника недоступен: {msg}': ['the other person’s audio is unavailable: {msg}', 'звук співрозмовника недоступний: {msg}', '对方音频不可用：{msg}'],
  'звук собеседника недоступен: {why}, а весь звук Windows захватить не удалось: {msg}': [
    'the other person’s audio is unavailable: {why}, and all Windows audio could not be captured: {msg}',
    'звук співрозмовника недоступний: {why}, а весь звук Windows захопити не вдалося: {msg}',
    '对方音频不可用：{why}，且无法捕获 Windows 的全部声音：{msg}'
  ],
  '{why} — переподключаюсь…': ['{why} — reconnecting…', '{why} — перепідключаюся…', '{why} — 正在重新连接…'],
  'смена микрофона': ['microphone changed', 'зміна мікрофона', '麦克风已更换'],
  'устройство подключено': ['device connected', 'пристрій підключено', '设备已连接'],
  'устройство отключено': ['device disconnected', 'пристрій від’єднано', '设备已断开'],
  'смена устройства вывода': ['output device changed', 'зміна пристрою виводу', '输出设备已更换'],
  'система не отдала аудиодорожку': ['the system returned no audio track', 'система не віддала аудіодоріжку', '系统未提供音轨'],
  'звук вывода по умолчанию (loopback)': ['default output audio (loopback)', 'звук виводу за замовчуванням (loopback)', '默认输出音频（loopback）'],
  микрофон: ['microphone', 'мікрофон', '麦克风'],
  // renderer/overlay
  'Слушаю…': ['Listening…', 'Слухаю…', '正在聆听…'],
  'Дослушиваю вопрос…': ['Hearing the question out…', 'Дослуховую питання…', '正在听完问题…'],
  'Генерирую…': ['Generating…', 'Генерую…', '正在生成…'],
  'Пауза — захват остановлен': ['Paused — capture stopped', 'Пауза — захоплення зупинено', '已暂停 — 捕获已停止'],
  '{v} с': ['{v} s', '{v} с', '{v} 秒'],
  Свернуть: ['Collapse', 'Згорнути', '收起'],
  Развернуть: ['Expand', 'Розгорнути', '展开'],
  Скрыть: ['Hide', 'Сховати', '隐藏'],
  Код: ['Code', 'Код', '代码'],
  '. Платные запросы остановлены.': ['. Paid requests are stopped.', '. Платні запити зупинено.', '。付费请求已暂停。'],
  '· уточнено': ['· refined', '· уточнено', '· 已更新'],
  'Жду вопрос.': ['Waiting for a question.', 'Чекаю на питання.', '等待提问。'],
  '— ответить сразу.': ['to answer right away.', '— відповісти одразу.', '— 立即回答。'],
  Копировать: ['Copy', 'Копіювати', '复制'],
  'Код появится после «Подробнее» или снимка экрана с режимом «с кодом».': [
    'Code appears after “Deep dive” or a screenshot with “with code”.',
    'Код з’явиться після «Детальніше» або знімка екрана з режимом «з кодом».',
    '代码会在点击“详细”或使用“含代码”模式截屏后出现。'
  ],
  'Пока пусто': ['Empty for now', 'Поки порожньо', '暂时为空'],
  // renderer/picker
  'Выделите область мышью. Esc — отмена.': [
    'Drag to select an area. Esc to cancel.',
    'Виділіть область мишею. Esc — скасувати.',
    '用鼠标框选区域。Esc — 取消。'
  ],
  'с кодом': ['with code', 'з кодом', '含代码'],
  'Размыть область': ['Blur area', 'Розмити область', '模糊区域'],
  'Отправится только выделенная область, после нажатия кнопки.': [
    'Only the selected area is sent, after you press a button.',
    'Буде надіслано лише виділену область, після натискання кнопки.',
    '只有框选的区域会在点击按钮后发送。'
  ],
  'Модель без vision: текст распознается локально (OCR) и уйдёт текстом.': [
    'Model without vision: text is read locally (OCR) and sent as text.',
    'Модель без vision: текст розпізнається локально (OCR) і піде текстом.',
    '模型不支持视觉：文字将在本地识别（OCR）并以文本形式发送。'
  ],
  'Нет vision-модели и OCR — установите OCR в «Диагностике».': [
    'No vision model or OCR — install OCR in “Diagnostics”.',
    'Немає vision-моделі та OCR — встановіть OCR у «Діагностиці».',
    '没有视觉模型和 OCR — 请在“诊断”中安装 OCR。'
  ],
  ' Обведите личные данные — они будут закрашены.': [
    ' Circle any personal data — it will be painted over.',
    ' Обведіть особисті дані — їх буде зафарбовано.',
    ' 框出个人信息 — 它们会被涂抹遮盖。'
  ],
  'Не заданы адрес или модель облачного STT': [
    'Cloud STT address or model is not set',
    'Не задано адресу або модель хмарного STT',
    '未设置云端 STT 地址或模型'
  ],
  'Речь отправляется выбранному STT-провайдеру (/audio/transcriptions)': [
    'Speech is sent to the selected STT provider (/audio/transcriptions)',
    'Мовлення надсилається вибраному STT-провайдеру (/audio/transcriptions)',
    '语音会发送给所选的 STT 提供商（/audio/transcriptions）'
  ],
  '{model} · облако · {ms} мс': ['{model} · cloud · {ms} ms', '{model} · хмара · {ms} мс', '{model} · 云端 · {ms} 毫秒'],
  '{model} · облако': ['{model} · cloud', '{model} · хмара', '{model} · 云端'],
  'Офлайн-режим: облачный STT заблокирован': [
    'Offline mode: cloud STT is blocked',
    'Офлайн-режим: хмарний STT заблоковано',
    '离线模式：云端 STT 已阻止'
  ],
  'Отправка аудио в облачный STT не разрешена — включите отправку в облако в «Приватность»': [
    'Sending audio to cloud STT is not allowed — enable cloud sending in «Privacy»',
    'Надсилання аудіо до хмарного STT не дозволено — увімкніть надсилання в хмару в «Приватність»',
    '不允许将音频发送至云端 STT — 请在“隐私”中开启云端发送'
  ],
  'Не задан API-ключ для облачного STT': [
    'No API key set for cloud STT',
    'Не задано API-ключ для хмарного STT',
    '未设置云端 STT 的 API 密钥'
  ],
  'Чешский (Čeština)': ['Czech (Čeština)', 'Чеська (Čeština)', '捷克语（Čeština）'],
  'Для чешского языка на CPU модель Base часто ошибается. Выберите Small ниже или переключитесь на облачный STT (Groq whisper-large-v3-turbo) во вкладке «Речь и звук».':
    [
      'For Czech on CPU, the Base model makes frequent errors. Pick Small below or switch to cloud STT (Groq whisper-large-v3-turbo) in «Speech & audio».',
      'Для чеської мови на CPU модель Base часто помиляється. Виберіть Small нижче або перейдіть на хмарний STT (Groq whisper-large-v3-turbo) у вкладці «Мова й звук».',
      '在 CPU 上识别捷克语时，Base 模型经常出错。请在下方选择 Small，或在“语音与音频”中切换到云端 STT（Groq whisper-large-v3-turbo）。'
    ],
  'Распознавание речи (облачный STT)': [
    'Speech recognition (cloud STT)',
    'Розпізнавання мовлення (хмарний STT)',
    '语音识别（云端 STT）'
  ],
  'Локально (whisper.cpp)': ['Local (whisper.cpp)', 'Локально (whisper.cpp)', '本地（whisper.cpp）'],
  'Облако (/audio/transcriptions)': ['Cloud (/audio/transcriptions)', 'Хмара (/audio/transcriptions)', '云端（/audio/transcriptions）'],
  'Облачный STT (OpenAI-compatible) — например Groq whisper-large-v3-turbo для быстрого и точного чешского. Ключ хранится в DPAPI.': [
    'Cloud STT (OpenAI-compatible) — e.g. Groq whisper-large-v3-turbo for fast, accurate Czech. The key is stored in DPAPI.',
    'Хмарний STT (OpenAI-compatible) — наприклад Groq whisper-large-v3-turbo для швидкої й точної чеської. Ключ зберігається в DPAPI.',
    '云端 STT（OpenAI 兼容）— 例如使用 Groq whisper-large-v3-turbo 快速准确识别捷克语。密钥存储在 DPAPI 中。'
  ],
  'Разрешить отправку в облако': ['Allow sending to cloud', 'Дозволити надсилання в хмару', '允许发送到云端'],
  'Для облачного STT нужно разрешение на отправку в облако.': [
    'Cloud STT requires permission to send data to the cloud.',
    'Для хмарного STT потрібен дозвіл на надсилання даних у хмару.',
    '使用云端 STT 需要允许将数据发送到云端。'
  ],
  'Сохранить ключ': ['Save key', 'Зберегти ключ', '保存密钥'],
  'Ключ сохранён': ['Key saved', 'Ключ збережено', '密钥已保存'],
  'Удалить ключ': ['Remove key', 'Видалити ключ', '删除密钥'],
  'Проверить STT': ['Test STT', 'Перевірити STT', '测试 STT'],
  'STT отвечает: {ms} мс': ['STT responded in {ms} ms', 'STT відповідає: {ms} мс', 'STT 响应：{ms} 毫秒'],
  'Плавнее — пауза 1,1 с (рекомендуется для чешского)': [
    'More patient — 1.1 s pause (recommended for Czech)',
    'Плавніше — пауза 1,1 с (рекомендовано для чеської)',
    '更舒缓 — 停顿 1.1 秒（推荐用于捷克语）'
  ]
}
