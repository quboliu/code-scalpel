# 03 方案设计

## 文档信息

- Task ID: 202606041346-code-file-browser-theme-grill
- 需求标题: Code File Browser 品牌化 IDE 视觉方案
- 日期: 2026-06-04
- 负责人: Codex

## 1. 设计目标

- 将 Code File Browser 从 VS Code 复刻感转为 Code Scalpel 自有品牌化 IDE 风格。
- 保留高密度代码阅读能力。
- light/dark 两套主题都品牌化。
- 本轮只影响 Code File Browser。
- 实现前完成 Claude review。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 继续使用 Monaco 默认 `light` / `vs-dark`，只微调外壳 CSS | 改动最小 | 编辑器和外壳仍割裂，VS Code 感明显 | 否 |
| B | 定义 Code File Browser 专属 Monaco light/dark 主题，并同步调整外壳色阶 | 范围受控，能解决截图问题，保留 IDE 能力 | 需要截图级验证和细调色值 | 是 |
| C | 建全站 Monaco 主题系统，所有 Monaco surface 共用 | 长期一致性较好 | 本轮风险过大，会波及 Draw/Skill/Doc | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 Code File Browser 专属 Monaco 主题模块，导出 `code-scalpel-light` / `code-scalpel-dark` 的注册逻辑。
- `MonacoViewer` 必须通过 `beforeMount(monaco)` 注册两套主题，再通过 `theme` prop 使用 `code-scalpel-light` / `code-scalpel-dark`；禁止在组件外裸调全局 `monaco.editor.setTheme()`。
- `constants.ts` 中的文件浏览器 light/dark 色阶调整为统一工作台 surface。
- 状态栏从 VS Code 蓝改为中性信息栏，只保留小面积品牌信号。
- minimap 保留能力但低对比；短文件场景可弱化或隐藏。
- 语法高亮采用低饱和专业色，品牌金棕只用于状态提示。
- Draw source、Skill editor、Markdown source editor 等其他 Monaco 不接入本轮主题。

### 3.3 实现约束

#### Monaco 主题注册

- 主题注册必须发生在 `@monaco-editor/react` 的 `beforeMount`，不能放在 `onMount`，避免 editor create 时找不到自定义 theme 而闪回默认主题。
- `defineTheme` 可幂等调用；主题名固定为 `code-scalpel-light` / `code-scalpel-dark`。
- `MonacoViewer` 只能通过 `theme` prop 应用主题；不要用全局 `monaco.editor.setTheme()` 做额外切换。

#### Monaco 内部色与外壳色的边界

- `--fb-*` CSS 变量只控制文件树、tab、面包屑、状态栏、弹层等外壳。
- Monaco 编辑器内部必须通过 `defineTheme.colors` 和 `rules` 设置，不能假设 CSS 变量会进入 Monaco canvas/DOM 内部。
- `defineTheme.colors` 至少覆盖：
  - `editor.background`
  - `editor.foreground`
  - `editorGutter.background`
  - `editorLineNumber.foreground`
  - `editorLineNumber.activeForeground`
  - `editor.lineHighlightBackground`
  - `editor.selectionBackground`
  - `editor.inactiveSelectionBackground`
  - `editorCursor.foreground`
  - `editorWhitespace.foreground`
  - `editorIndentGuide.background`
  - `editorIndentGuide.activeBackground`
  - `editorBracketMatch.background`
  - `editorBracketMatch.border`
  - `minimap.background`
  - `minimap.selectionHighlight`
  - `minimapSlider.background`
  - `scrollbarSlider.background`
  - `scrollbarSlider.hoverBackground`
  - `overviewRuler.border`

#### VS Code 蓝替换清单

- 外壳变量中必须替换以下蓝色来源：
  - `--fb-bg-status`
  - `--fb-border-focus`
  - `--fb-indicator`
  - `--fb-drop-indicator`
  - `--fb-bg-selection`
  - `--fb-bg-ctx-hover`
- Monaco 内部必须同步替换默认蓝色 selection、line highlight、cursor、bracket match 等状态色。
- 状态栏背景改中性 surface 时，必须同步调整 `--fb-text-status`，确保 light/dark 对比度可读。

#### minimap 语义

- 用户显式 `minimapEnabled=false` 时必须关闭 minimap。
- 默认开启时优先通过低对比主题色、`renderCharacters: false`、`showSlider: 'mouseover'` 等方式弱化。
- 短文件隐藏或弱化 minimap 只能作为 derived 显示策略，不应破坏用户开关语义。

#### 语法高亮

- token `rules` 应覆盖 keyword、string、number、comment、type、function、property、operator 等常见类别。
- 颜色应低饱和但可区分。
- 品牌金棕不进入主要 token rules，只用于焦点、选中、当前项、匹配括号等状态提示。

### 3.2 选择理由

- 用户已确认品牌化 IDE、高密度工作台、统一 surface、light/dark 双主题、quiet minimap、neutral status bar、muted syntax palette。
- Code File Browser 是截图问题所在，限定范围可降低回归风险。
- Monaco 是当前代码查看组件，继续使用能保留性能、语言高亮和 IDE 能力。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Claude 方案 review | HITL | — | US-5 | Claude 输出 review 意见并记录处理结论 |
| S-2 | 专属 Monaco 主题注册 | AFK | S-1 | US-1, US-2, US-4 | 浏览器加载后 Monaco theme name 生效，无默认主题闪回 |
| S-3 | 外壳 surface 与状态栏降噪 | AFK | S-1 | US-1, US-2, US-3 | 截图确认状态栏无 VS Code 蓝，外壳与编辑器协调 |
| S-4 | minimap 和语法色降噪 | AFK | S-2 | US-3 | 短文件/长文件场景截图验证 |
| S-5 | 回归与截图级验证 | AFK | S-2,S-3,S-4 | 全部 | 构建通过 + Playwright/Puppeteer 截图级冒烟，含其他 Monaco surface 运行时回归截图 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Code File Browser 专属 Monaco 主题注册 | 只在 `MonacoViewer` 使用 |
| 代码（模块/接口级） | 文件浏览器 light/dark CSS 变量调整 | 对齐统一工作台 surface |
| 代码（模块/接口级） | 状态栏和 minimap 视觉降噪 | 保留信息和导航能力 |
| 接口 | 无 | 不改 API |
| 配置 | 无 | 不改部署配置 |
| 文档 | 更新 `CONTEXT.md` 和任务文档 | 记录 canonical 词和设计决策 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 不改 API 和数据。
- 前端兼容: 仅 Code File Browser 视觉变化；保留 `files.code-theme`。
- 数据兼容: 无影响。
- 部署兼容: 无影响。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 自定义 Monaco 主题未及时注册 | 默认主题闪现或主题不生效 | 在 `MonacoViewer.beforeMount` 注册主题 | 首屏截图和 console error |
| token 色对比不足 | 代码阅读困难 | 低饱和但保持 token 类型区分 | JSON/TS/MD 示例截图 |
| minimap 降噪过度 | 长文件导航变差 | 保留长文件 minimap，短文件弱化或隐藏 | 长文件场景截图 |
| 误伤其他 Monaco | 其他工作流视觉回归 | 不改其他 Monaco 调用点，不裸调全局 `setTheme` | git diff + Draw/Skill/Doc Monaco 运行时截图 |
| 状态栏对比不足 | 状态文字不可读 | `--fb-bg-status` 和 `--fb-text-status` 同步调整 | light/dark 状态栏截图 |

## 9. 回滚方案

### 9.1 回滚条件

- Monaco 主题注册导致编辑器不可用。
- 截图验证显示可读性明显下降。
- 其他 Monaco surface 被意外影响。

### 9.2 回滚步骤

1. 将 `MonacoViewer` 的 theme 恢复为 `light` / `vs-dark`。
2. 回退文件浏览器 `--fb-*` 色阶调整。
3. 删除或停用专属主题注册模块。

### 9.3 回滚影响

- 代码阅读能力恢复现状；视觉割裂问题回归。

## 10. 验证方案

### 10.1 构建验证

- 前端 TypeScript/build 检查。

### 10.2 测试验证

- 若已有相关测试可运行，运行受影响前端测试。

### 10.3 冒烟验证

- 截图级验收为强制项，不能用 build 通过或 curl 200 代替。
- 启动前端页面，打开 `/codesets/[id]/files`。
- 截取 light/dark 两套主题截图。
- 至少覆盖短 JSON 文件、一个较长真实代码文件（如 Go/TSX）和 target line 跳转高亮。
- 验证 dark 切换后刷新仍保持 dark，刷新后不闪回默认主题。
- 对 Draw `CodeEditorPanel`、Skill editor Monaco、Markdown source editor 各取一张运行时截图，证明其他 Monaco surface 未被本轮全局污染。
- 收集 console error。
- 优先使用项目既有 `frontend-verify` 流程做截图、DOM 几何和 console error 门禁；若使用隔离栈，需确认前端 build-time API 地址指向正确后端。

### 10.4 监控观察点

- Monaco 是否正常渲染。
- 主题切换是否持久化。
- 状态栏信息是否仍完整。
- 其他 Monaco surface 是否未被运行时全局 theme 污染。

## 11. 设计结论

- 是否可实施: 已完成 Claude review，并按 review 意见修订后实施。
- 实施边界: 只改 Code File Browser。
- 需补充事项: 无；截图级验收已确认为强制项。
