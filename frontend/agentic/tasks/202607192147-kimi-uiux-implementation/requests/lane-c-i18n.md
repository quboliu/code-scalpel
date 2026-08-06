# Lane C / T1-D i18n key 登记请求

Lane C（tack/hooks、memory、skills、tools 四页）生产代码已直接引用以下 8 个新 key（裁决：lane 阶段允许显示 raw key，集成 owner 在部署前补齐六语言 messages）。

| Key | English 建议 | 华文建议 |
| --- | --- | --- |
| `tack.hooks.loadErrorTitle` | Failed to load hooks | Hook 加载失败 |
| `tack.hooks.loadErrorDescription` | The hook list could not be retrieved. Check your connection and try again. | 无法获取 Hook 列表，请检查连接后重试。 |
| `tack.memory.loadErrorTitle` | Failed to load memories | 记忆加载失败 |
| `tack.memory.loadErrorDescription` | The memory list could not be retrieved. Check your connection and try again. | 无法获取记忆列表，请检查连接后重试。 |
| `tack.skills.loadErrorTitle` | Failed to load skills | 技能加载失败 |
| `tack.skills.loadErrorDescription` | The skill list could not be retrieved. Check your connection and try again. | 无法获取技能列表，请检查连接后重试。 |
| `tack.tools.loadErrorTitle` | Failed to load tools | 工具加载失败 |
| `tack.tools.loadErrorDescription` | The tool list could not be retrieved. Check your connection and try again. | 无法获取工具列表，请检查连接后重试。 |

补充说明：

- 四页同时引用 `common.retry` 作为 `ErrorState` 的 `retryLabel`；该 key 不在本次 8 个新 key 之列，若 messages 中已存在则无需新增，请集成 owner 核对。
- 需补齐语言：en、zh、zh-TW、ja、ko、ru（共六语言）。
- 使用位置：`src/app/(dashboard)/tack/{hooks,memory,skills,tools}/page.tsx` 的列表加载错误分支（共享组件 `src/components/hf/ErrorState.tsx`）。

---

# Lane C / T7-I i18n key 收编建议（P09 文件浏览器 `?` 帮助 dialog）

T7-I 的 `?` 快捷键帮助 dialog **未**在产品代码引用新 key——沿用 `/codesets/[id]/files` 页既有的 locale 二元文案模式（`locale === 'zh' ? … : …`）。以下 15 个 key 的**六语（en / zh / zh-TW / ja / ko / ru）proposal 已齐全**，供统一收编时直接落位；产品代码在这些 key 补齐前不得调用。

| Key | en | zh | zh-TW | ja | ko | ru |
| --- | --- | --- | --- | --- | --- | --- |
| `files.help.title` | Keyboard Shortcuts | 键盘快捷键 | 鍵盤快捷鍵 | キーボードショートカット | 키보드 단축키 | Сочетания клавиш |
| `files.help.description` | Shortcuts available on this page. | 本页可用的键盘快捷键。 | 本頁可用的鍵盤快捷鍵。 | このページで利用できるショートカットです。 | 이 페이지에서 사용할 수 있는 단축키입니다. | Сочетания клавиш, доступные на этой странице. |
| `files.help.commandPalette` | Command Palette | 命令面板 | 命令面板 | コマンドパレット | 명령 팔레트 | Палитра команд |
| `files.help.quickOpen` | Quick Open | 快速打开文件 | 快速開啟檔案 | クイックオープン | 빠른 파일 열기 | Быстрое открытие файла |
| `files.help.toggleSidebar` | Toggle Sidebar | 切换侧栏 | 切換側欄 | サイドバーの切り替え | 사이드바 전환 | Переключить боковую панель |
| `files.help.closeTab` | Close Active Tab | 关闭当前标签 | 關閉目前分頁 | アクティブなタブを閉じる | 현재 탭 닫기 | Закрыть текущую вкладку |
| `files.help.switchTabs` | Switch Tabs | 切换标签 | 切換分頁 | タブの切り替え | 탭 전환 | Переключить вкладку |
| `files.help.treeNavigation` | File Tree Navigation | 文件树导航 | 檔案樹導覽 | ファイルツリーのナビゲーション | 파일 트리 탐색 | Навигация по дереву файлов |
| `files.help.openOrToggle` | Open File / Toggle Folder | 打开文件 / 展开目录 | 開啟檔案 / 展開目錄 | ファイルを開く / フォルダーを切り替え | 파일 열기 / 폴더 토글 | Открыть файл / развернуть папку |
| `files.help.openHelp` | Open This Help | 打开本帮助 | 開啟此說明 | このヘルプを開く | 이 도움말 열기 | Открыть эту справку |
| `files.help.closeOverlays` | Close Overlays | 关闭浮层 | 關閉浮層 | オーバーレイを閉じる | 오버레이 닫기 | Закрыть всплывающие панели |
| `files.tree.ariaLabel` | File tree | 文件树 | 檔案樹 | ファイルツリー | 파일 트리 | Дерево файлов |
| `files.tree.announceExpanded` | Expanded {name} | 已展开 {name} | 已展開 {name} | {name} を展開しました | {name} 펼침 | {name} развёрнуто |
| `files.tree.announceCollapsed` | Collapsed {name} | 已收起 {name} | 已收合 {name} | {name} を折りたたみました | {name} 접음 | {name} свёрнуто |
| `files.tree.announceSelected` | Selected {name} | 已选择 {name} | 已選取 {name} | {name} を選択しました | {name} 선택됨 | {name} выбрано |

补充说明：

- 六语 proposal 已全部给出（en、zh、zh-TW、ja、ko、ru）；本批未编辑任何 `messages/*.json`，产品代码未调用上述任何 key。
- 使用位置：`files.help.*` → `src/app/(dashboard)/codesets/[id]/files/page.tsx`（`?` 帮助 dialog 标题/描述与 `FILES_HELP_SHORTCUTS` 各行）；`files.tree.*` → `src/components/file-browser/file-tree.tsx`（`role="tree"` 的 `aria-label` 与 `role="status"` 播报）。
