# Studio 系统测试语料库（ST）覆盖矩阵

> 类比数据库开发的 SQL ST：每条用例是一个**真实用户作业**（初始内容 + 标注 + 指令），
> 打真实部署栈 + 真实 LLM 管线，用**确定性断言**判产物（语法校验 / 结构 diff / 契约检查），
> 不用 LLM 评 LLM。目标：所有可能出问题的场景都有编号用例钉住。
>
> 运行：`npm run test:st`（全量，LLM 驱动，约 30-60 分钟）
> 　　　`npx playwright test e2e/studio-st --grep @smoke`（冒烟档）
> 环境：`ST_API_URL`（默认 http://localhost:8080/api/v1）、`E2E_BASE_URL`（UI 用例）
> 状态：✅ 已实现 · 🔜 计划（下一批）· 🐞 已知缺陷钉子（预期红，修复后转绿）

## 素材浏览回归

| ID | 场景 | 验证 |
|---|---|---|
| LIB-SEARCH-1 | 搜索同一目录内的两个匹配文件 | 文件树回归用例与账号实测 |
| LIB-LANDING-1 | 直接从个人工作室首页查看并打开真实素材 | 登录页面回归与工作台组件测试 |
| LIB-SEND-1 | 帮助和发送按钮均能被鼠标实际点击 | 真实发送及帮助弹窗验证 |
| LIB-MATH-1 | 包含矩阵的文档在工作室和文章阅读器渲染 | 阅读器回归用例与授权转载实测 |

## 通用断言（每条用例默认全查）

1. 任务在预算内完成（无 error 事件、无会话超时）
2. 产物引擎 = 画布引擎（引擎锁不破防）
3. 产物通过该引擎的真实语法校验（见 lib/validators.ts）
4. 聊天回复无 ``` 围栏源码泄漏、无寒暄包装
5. 数据卫生：用例创建的资产带 `st-` 前缀并在收尾清理

## A 组 · 生成任务（类型 × 档位）

| ID | 类型 | 档位 | 场景 | 状态 |
|---|---|---|---|---|
| A-MD-1 | markdown | 常见 | 生成一篇三段式技术简介（doc-creation） | ✅ |
| A-MD-2 | markdown | 复杂 | 带表格+代码块+多级标题的规范文档 | ✅ |
| A-MD-3 | markdown | 边界 | 超长意图（>2k 字）；产物无寒暄包装、无围栏包裹 | ✅ |
| A-MM-1 | mermaid | 常见 | 登录时序图 | ✅ @smoke |
| A-MM-2 | mermaid | 复杂 | 数据库 ER 图（诱导 SQL DDL 的意图，必须产 erDiagram 非 CREATE TABLE） | ✅ |
| A-MM-3 | mermaid | 边界 | 意图含 exec()/rm -rf/分号注入字样（安全误杀回归） | ✅ |
| A-D2-1 | d2 | 常见 | 三服务调用关系图 | ✅ |
| A-D2-2 | d2 | 复杂 | 分组嵌套 + 形状/样式要求 | ✅ |
| A-GV-1 | graphviz | 常见 | 依赖 DAG | ✅ |
| A-PU-1 | plantuml | 常见 | 用例图（@start/@end 配对完整性） | ✅ |
| A-MK-1 | markmap | 常见 | 知识脑图（单根、层级连续） | ✅ |
| A-EX-1 | excalidraw | 常见 | 流程草图（骨架 JSON 合法、箭头 start/end 绑定） | ✅ |
| A-EX-2 | excalidraw | 复杂 | 分层架构（元素数 ≥8、无 NaN 坐标） | ✅ |
| A-IO-1 | drawio | 常见 | 三步流程图（wellformed、底座 cell、无 geometry 属性写法） | ✅ @smoke |
| A-IO-2 | drawio | 复杂 | Linux 进程线程架构图原案重放（≥30 cell、容器泳道、edge 无悬空） | ✅ |
| A-IO-3 | drawio | 边界 | 超长意图 + XML 特殊字符（& < > " 中文引号）转义正确 | ✅ |
| A-ALL-1 | 全引擎 | 边界 | 模糊意图（「画个图」）：应产出合法最小图或礼貌澄清，不报错 | ✅ |
| A-IO-4 | drawio | 边界 | 要求 >40 节点巨图：完整合法产出或如实建议拆分，绝不半截 XML | ✅ |

## B 组 · 批注修改任务

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| B-MD-1 | markdown | 选中一句话 + 评论「改为主动语态」→ replace_range：选区变化、**其余全文逐字未变** | ✅ 绿（曾抓获真缺陷：CreatePlan 丢弃顶层 selection_anchor 致选区精修整体失效；已修复——契约对齐 + replace_range 无锚 fail-closed，BE task 202607101330） |
| B-MD-2 | markdown | 仅批注无指令（instruction 空，靠 comment 驱动） | ✅ |
| B-IO-1 | drawio | 框选批注命中 cell + 「把它改成红色」→ **modification_mode=cell_patches**、目标 cell style 变、其余 cell 逐字节不变 | ✅ @smoke |
| B-IO-2 | drawio | 批注命中 cell + 改文字（value 替换，geometry 不动） | ✅ |
| B-IO-3 | drawio | 无语义 target（空白区域框选）：明确拒绝文案且标注保留 | ✅（f-annotation-ui） |
| B-EX-1 | excalidraw | element_patches：改单元素背景色，未涉元素（含手调箭头 points）逐字节不变 | ✅ |
| B-DSL-1 | mermaid | 标注选中节点文本 + 评论改名 → 目标节点改名、节点总数不变 | ✅ |
| B-UI-1 | mermaid | 真实画布圈选 → 语义捕获 → 发送 → 画布改名（端到端 UI 链）。**抓获真缺陷**：sanitizeSvg（DOMPurify）硬防剥除 foreignObject，htmlLabels 模式的 mermaid 预览全是无字图——已根治（渲染侧 htmlLabels:false，安全零妥协） | ✅ |
| B-N-1 | 边界 | 多标注（3 条不同 cell）一次提交：各按其评论改色、边逐字节不变 | ✅ |

## C 组 · 编辑任务（指令式）

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| C-MM-1 | mermaid | 「加一个『超时』分支连到『失败』」→ 节点数 +≥1、原节点全保留、语法合法 | ✅ @smoke |
| C-IO-1 | drawio | 「把『处理』和『结束』之间加一个『审核』节点」→ cell 数 +≥2（节点+边）、原 id 保留 | ✅ |
| C-D2-1 | d2 | 改连线标签 → 目标标签出现、其余行保持 | ✅ |
| C-MD-1 | markdown | 「在第二节后加一节『性能考量』」→ 新标题出现、原有标题全保留 | ✅ |
| C-X-1 | 边界 | 修改不存在的元素（「把『不存在的节点X』改红」）→ 如实说明找不到，**不幻觉产出**、原文未变或明确说明 | ✅ |
| C-X-2 | 边界 | 连续两次修改（同 conversation）：第二次基于第一次结果 | ✅ |
| C-MD-2 | 边界 | 大文档（24 节）整篇润色：标题结构保持率 100%、长度不塌缩 (>70%) | ✅ |
| C-QA-1 | 快捷动作 | Fix syntax：喂坏语法 mermaid → 修复后 parse 通过且节点全保留 | ✅ |
| C-QA-2 | 快捷动作 | 转图表入口收敛：markdown 可见、图类文件不可见（缺陷已修） | ✅（f-annotation-ui） |

## D 组 · 管线边界与已知缺陷钉子（🐞 预期红，修复后转绿）

| ID | 场景 | 状态 |
|---|---|---|
| D-1 | 切文件时 in-flight 流不得写入新文件（跨文件污染） | ✅ 绿（修复：AbortController + 任务-文件绑定写入守卫） |
| D-2 | 陈旧闭包：打字→画标注→发送，标注必须进请求 | ✅ 绿（f-annotation-ui） |
| D-3 | dsl 流式半成品不得被自动保存持久化（断流后库里内容合法） | ✅ 绿（修复：ai-stream 只上画布不落库，持久化仅在 ai-final） |
| D-4 | 任务失败不清空标注（用户可直接重试） | ✅ 绿（并入 B-IO-3 用例断言） |
| D-5 | 空 d2 新文件预览不发渲染请求（502 噪音） | ✅ 绿（修复：空源码显式空态，不打网络） |
| D-6 | 切文件/断流后面板即时解锁 | ✅ 绿（并入 D-1 用例断言） |
| D-7 | 新建/切到空 excalidraw 文件：画布必须空白，且用户操作后旧文件场景绝不写入新文件（2026-07-12 用户报告：所有新建 excalidraw 与已有图内容相同——双缺陷：空内容外部更新被跳过不清画布 + 切换瞬间 board 带上一文件内容挂载，自动保存写回污染；自 07-01 v2 迁入即存在，污染内容长期小于感知阈值） | ✅ 绿（修复：StudioShell 切文件同步清空内容【共享层不变量，全编辑器受益】+ sceneForExcalidrawUpdate 空白内容返回显式空场景【与 drawio EMPTY_XML 语义对齐】；红钉复现→修复→转绿） |

## R 组 · 上下文引用（add to chat / 选区引用，r-chat-reference.spec.ts）

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| R-SEL-1 | markdown | 源码视图选中文本 → 浮动「加入对话」pill → 引用 chip 名带行号（`名 · L2`）→ 发送后 doc-creation goal 含选中文本与引用头 | ✅ |
| R-SEL-2 | 快捷键 | ⌘L/Ctrl+L：有活动选区 → 加**选区**引用；选区折叠后再按 → 加**整文件**引用（原行为回归钉） | ✅ |

## P 组 · 范式双链参照（S4b）

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| P-REF-1 | UI/API | Composer 分别选择范式与带 ✦N 的资产 → 请求顶层 `paradigm_references` 契约精确；生成中/完成后「参照中」展开项与服务端 `resolved_references` 一致 | 🔜 已登记；本切片先由契约/组件 Vitest 钉住，真实栈症状级用例后续补齐 |

## V 组 · 渲染反馈闭环（行动-反馈，v-render-feedback.spec.ts）

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| V-1 | mermaid | 画布是坏语法源码，用户发问 → 请求 message 注入 `[Canvas render status] … FAILED`（AI 对渲染态不再盲飞，确定性无 LLM 等待） | ✅ |
| V-2 | mermaid | 真实生成合法图 → 消息绿标「已更新画布 · 渲染校验通过」，无失败标记（诚实宣称通过路径，真实 LLM） | ✅ |
| V-3 | 单测 | 自愈循环逻辑（校验失败喂回重试 ≤2、unknown 不误报、空源不注入）：`renderValidate.test.ts`（vitest，非 ST） | ✅ |

## N 组 · 会话持久化与恢复（方案 C：会话一等实体 + 文件锚定，n-conversation.spec.ts）

> 安全边界：D-1/D-6（切文件中断 in-flight 流、迟到写入丢弃）是本组改造的硬约束，必须保持绿。
> 语义护栏：回放历史 ≠ 回放画布——画布真源是文件当前源码，历史里的旧 source 只折叠为标记。

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| N-1 | API | 同一 conversation_id 两轮生成后：list 端点（按 diagram_set_id 过滤）含该会话；replay 端点消息 ≥4 条、首条 role=user、content 为 ContentBlock 数组（读端点回归钉子） | ✅ |
| N-2 | UI | 发一轮生成 → 切到另一文件 → 切回：聊天历史自动恢复（用户原话 + 已更新画布标记可见），不新起会话 | ✅ |
| N-3 | UI | 「新会话」按钮 → 聊天清空；历史面板列出旧会话（标题=首条消息截断）并可一键切回，历史文本重现 | ✅ |
| N-4 | UI | 刷新页面后历史自动恢复（服务端为真源，SPA 缓存失效不影响） | ✅ |

## S 组 · Studio 壳结构（T5-B，task 202607192147；本批仅登记，不新增 spec）

> 覆盖 `src/components/studio/StudioShell.tsx` 的页面级壳结构改造：响应式三栏 ↔ 单栏、
> 栏宽持久化、深链失效提示、hideAi 门控、上传门控。组件级契约已由
> `src/__tests__/studio/studio-shell-responsive.test.tsx` 与
> `src/__tests__/studio/shell-upload-gating.test.tsx`（vitest）钉住；下表登记真实浏览器 smoke 需求。

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| S-SHELL-1 | UI | <lg 窄屏：单栏画布 + 底部 tab bar（资产/画布/AI）；资产/AI 经 ResponsivePaneDrawer 出入，ESC 可关 | 🔜 已登记（T5-B 只登记不加 spec） |
| S-SHELL-2 | UI | lg+ 桌面：三栏拖拽调宽，刷新后栏宽从 `cs:studio:shell-layout:v1` 恢复；hideAi 时读写独立 no-ai key | 🔜 已登记 |
| S-SHELL-3 | UI | `/studio?doc=<失效 id>` 深链：树加载后 toast 提示一次且仅一次；有效深链照旧选中 | 🔜 已登记 |
| S-SHELL-4 | UI | hideAi（Space 页）：无 AI tab/抽屉、不请求 vision capability；个人 scope 上传按钮禁用并显示说明 | 🔜 已登记 |

### S 组 · Studio 内容件（T5-C，同批次登记）

> 覆盖 `CanvasPane` 模式 tab 语义、`FileTree` 树 a11y、`?` 帮助浮层、aiBusy 可见性、
> 视图级 ErrorBoundary。组件级契约已由
> `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`、
> `src/__tests__/studio/studio-file-tree-a11y.test.tsx`、
> `src/__tests__/studio/studio-shell-help-busy.test.tsx`（vitest）钉住；下表登记真实浏览器 smoke 需求。

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| S-CONTENT-1 | UI | CanvasPane 模式 tab：tablist/tab/tabpanel ARIA、←/→ 循环、Home/End、markdown/DSL/visual/csv 四族；空态 CTA + 快捷键卡 | 🔜 已登记（T5-C 只登记不加 spec） |
| S-CONTENT-2 | UI | FileTree 树语义：tree/treeitem/roving tabindex、方向键导航、Enter/Space 选中与展开、inline rename 不被劫持 | 🔜 已登记（T5-C 只登记不加 spec） |
| S-CONTENT-3 | UI | `?` 帮助浮层：快捷键/按钮打开、input 内不拦截、ESC 关闭、aria-keyshortcuts | 🔜 已登记（T5-C 只登记不加 spec） |
| S-CONTENT-4 | UI | aiBusy：画布角标可见；busy 切文件轻提示但仍立即切换（D-1 abort 机制不变） | 🔜 已登记（T5-C 只登记不加 spec） |
| S-CONTENT-5 | UI | Canvas/AiPanel 视图级 ErrorBoundary：单侧崩溃另一侧仍在，切文件（resetKeys）后恢复 | 🔜 已登记（T5-C 只登记不加 spec） |

### S 组 · Space 只读页与 Lexicon（T5-D，同批次登记）

> 覆盖 codeset Space 只读页：i18n 只读信息条、StudioShell `toolbarActions` 扩展槽、
> Lexicon 桌面 panel / 移动 drawer（ResponsivePaneDrawer）、FileTree 删除确认迁共享
> ConfirmDialog、readOnly + allowUpload/allowDelete 例外能力回归。组件级契约已由
> `src/__tests__/space/space-studio-view.test.tsx`、
> `src/__tests__/studio/file-tree-delete-confirm.test.tsx`、
> `src/__tests__/studio/studio-shell-responsive.test.tsx`（vitest）钉住；下表登记真实浏览器 smoke 需求。

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| S-SPACE-1 | UI | Space 只读信息条：i18n 文案明示「项目空间 · 只读预览」与「上传/删除仍是 Space 管理动作，内容编辑去 Studio」；点文件「编辑」跳 `/studio?space=<id>&path=<path>` | 🔜 已登记（T5-D 只登记不加 spec） |
| S-SPACE-2 | UI | Lexicon 触发器在 StudioShell toolbarActions：桌面位于资产区 header，窄屏位于画布上方工具条；带 `data-testid="space-lexicon-toggle"` + aria-pressed/aria-controls | 🔜 已登记 |
| S-SPACE-3 | UI | Lexicon 面板复用：桌面右侧 sidebar panel；窄屏经 ResponsivePaneDrawer（Radix Dialog，ESC/overlay 可关），同一面板内容两种容器 | 🔜 已登记 |
| S-SPACE-4 | UI | FileTree 删除确认：共享 ConfirmDialog 危险确认（描述含节点名），确认才调 onDelete，取消/ESC 不调 | 🔜 已登记 |
| S-SPACE-5 | UI | Space readOnly 例外能力回归：allowUpload 上传入口可用、allowDelete 删除可用；hideAi 无 AI 面板且不请求 vision capability | 🔜 已登记 |

### S 组 · Profile Reader 折叠轨与移动端 disclosure（T5-E，同批次登记）

> 覆盖 codeset Profile Reader（`ProfileCardReader.tsx`）：桌面左右栏迁移到共享
> `PaneRailChrome`（aria-expanded / aria-controls / 折叠 hidden 面板），`<lg` 下
> outline / source files 由 style menu switch 驱动的 inline disclosure（非抽屉）、
> profileReader 六语文案收编。组件级契约已由
> `src/__tests__/codesets/profile-card-reader-rails.test.tsx` 与
> `src/__tests__/hf/pane-rail-chrome.test.tsx`（vitest）钉住；下表登记真实浏览器 smoke 需求。

| ID | 类型 | 场景 | 状态 |
|---|---|---|---|
| S-PROFILE-1 | UI | 桌面左右 rail 迁 PaneRailChrome：toggle aria-expanded/aria-controls 正确，折叠后面板 hidden 且竖排标题可见，展开约 260px/320px、折叠轨约 36px | 🔜 已登记（T5-E 只登记不加 spec） |
| S-PROFILE-2 | UI | <lg 移动端 outline inline disclosure：style menu switch 打开后内联区块出现于正文上方，heading jump 滚动与 hash 更新不退化，关闭按钮可关、switch 可重开 | 🔜 已登记 |
| S-PROFILE-3 | UI | <lg 移动端 source files inline disclosure：loading/error/empty 三态与桌面 rail 语义一致，树节点点击仍触发源码预览 popover | 🔜 已登记 |
| S-PROFILE-4 | UI | profileReader 文案六语（en/zh/zh-TW/ja/ko/ru）齐全：rail toggle label、disclosure 标题/说明/关闭、源码树三态无硬编码英文残留 | 🔜 已登记 |
| S-PROFILE-5 | UI | 正文滚动容器不被 disclosure 遮挡或破坏：disclosure 收起后正文占满，滚动同步 active heading 不漂移 | 🔜 已登记 |

## 判定器（lib/validators.ts）

- mermaid：`mermaid.parse()`（仓内依赖）
- drawio：结构校验（wellformed XML、底座 cell 0/1、vertex 必有 mxGeometry 且 w/h>0、edge source/target 存在、id 唯一、无 geometry 属性写法）
- excalidraw：JSON 合法、elements 数组、坐标数值有效、arrow 绑定引用存在
- d2 / plantuml：POST 后端 /render/{engine} 真实渲染 200
- graphviz：@viz-js/viz 真实渲染（仓内依赖）
- markmap：单一 # 根、层级不跳档
- markdown：无 ``` 整篇包裹、无「好的/以下是」寒暄前缀
