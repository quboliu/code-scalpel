# 01 需求分析

## 文档信息

- Task ID: 202606041346-code-file-browser-theme-grill
- 需求标题: Code File Browser 品牌化 IDE 视觉方案
- 日期: 2026-06-04
- 负责人: Codex
- 关联需求/工单: 用户基于截图 `PixPin_2026-06-05_01-44-35.png` 提出

## 1. 需求背景

### 1.1 业务背景

Code File Browser 是 Codeset 内的代码阅读和跳转工作区，用户会长时间在其中查看源文件、目录树、图谱入口、实体跳转和代码元信息。

### 1.2 触发原因

截图显示当前界面保留明显 VS Code 风格：纯白编辑器硬块、VS Code 蓝状态栏、默认 Monaco 浅色主题和外层 Code Scalpel 页面之间色彩断层明显。

### 1.3 当前痛点

- 编辑器区域像被嵌入页面的 VS Code iframe，而不是 Code Scalpel 自有工作区。
- 状态栏蓝色 `#007acc` 与全站黄/金棕品牌强调色冲突。
- Monaco 默认 `light` / `vs-dark` 主题与文件浏览器外壳 surface 不能形成同一张工作台。
- minimap 和右侧空白在短文件场景下放大视觉割裂。

## 2. 目标与非目标

### 2.1 目标

- 将 Code File Browser 转为 Code Scalpel 自有品牌化 IDE 风格。
- light/dark 两套 Code File Browser 主题都品牌化。
- 用高密度工作台风格保留代码阅读效率。
- 保留状态栏、minimap、语法高亮等 IDE 能力，但降低视觉噪音。
- 在动手改代码前将最终方案交给 Claude review。

### 2.2 非目标

- 不把本次主题推广到 Draw source、Skill editor、Markdown source editor 等其他 Monaco 使用处。
- 不改后端 API、数据结构、鉴权、存储和部署配置。
- 不重做导航栏、整站主题系统或全站设计语言。
- 不删除 Monaco Editor，也不迁移到 CodeMirror。

## 3. 用户故事（User Stories）

1. 作为代码阅读用户，我希望 Code File Browser 的编辑器和外壳颜色协调，以便长时间读代码时不被界面断层干扰。
2. 作为 Code Scalpel 用户，我希望代码工作区有自己的品牌风格，以便产品体验不显得像套了 VS Code 皮。
3. 作为代码阅读用户，我希望保留状态栏、语法高亮和 minimap 的效率能力，以便仍然快速定位文件信息和代码结构。
4. 作为主题切换用户，我希望浅色和深色都保持 Code Scalpel 风格，以便切换主题后体验不断裂。
5. 作为维护者，我希望改动范围只限 Code File Browser，以便降低对 Draw、Skill、Doc 等其他 Monaco 场景的回归风险。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 截图反馈、设计方向确认、实现边界确认。
- 系统输入: 当前 Code File Browser 实现、Monaco 依赖、全站品牌色 token。
- 依赖输入: Claude review 意见。

### 4.2 输出

- 页面/接口输出: Code File Browser 视觉更协调的 light/dark 代码工作区。
- 数据输出: 无。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/components/file-browser`
- `/codesets/[id]/files` 页面中的 Code File Browser surface

### 5.2 涉及接口

- 无。

### 5.3 涉及配置

- 无部署配置；可能继续使用既有 `files.code-theme` localStorage key。

### 5.4 涉及数据/存储

- 无数据库或服务端存储变更。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: Monaco 自定义主题需在编辑器 mount 前注册；本轮不影响其他 Monaco surface。
- 时间约束: 先完成设计、Claude review、再实现。
- 兼容性约束: 保持 light/dark 切换和既有 localStorage 行为。
- 安全/权限约束: 无新增权限。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Monaco 主题注册时机不正确 | 首次渲染闪回默认主题 | 中 | 在 `MonacoViewer` 专属注册路径注册主题，并做浏览器验证 |
| 低饱和语法色对比不足 | 代码可读性下降 | 中 | 以可读性优先，截图和 DOM/像素验证结合 |
| 本轮误影响其他 Monaco | Draw/Skill/Doc 编辑体验回归 | 低 | 主题只在 `MonacoViewer` 使用，不改其他组件 |
| 短文件 minimap 处理不当 | 截图中右侧空白仍明显 | 中 | 对短文件弱化或隐藏 minimap，并保留长文件导航 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 品牌化视觉 | Code File Browser 不再出现大面积 VS Code 蓝，编辑器和外壳 surface 协调 | US-1, US-2 |
| AC-2 | light/dark 一致 | light/dark 都使用 Code Scalpel 自定义 Monaco 主题和外壳色阶 | US-4 |
| AC-3 | IDE 能力保留 | 状态栏、语法高亮、minimap 能力仍可用且视觉降噪 | US-3 |
| AC-4 | 范围受控 | Draw、Skill editor、Markdown source editor 等其他 Monaco 不被本轮代码改动，且运行时截图证明未被全局 Monaco theme 污染 | US-5 |
| AC-5 | 评审前置 | 实现前已将最终方案交给 Claude review，并记录采纳/不采纳结论 | US-5 |
| AC-6 | 截图级验收 | light/dark 两套主题均需截图验证，覆盖短 JSON 文件、较长真实代码文件和 target line 跳转高亮，并确认无 console error | US-1, US-2, US-3, US-4 |
| AC-7 | 主题持久化 | 切到 dark 后刷新页面仍保持 dark，且刷新后无默认主题闪回 | US-4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无；用户已确认截图级验收为强制验收。
- 是否存在阻塞: 代码实现前必须完成 Claude review。
