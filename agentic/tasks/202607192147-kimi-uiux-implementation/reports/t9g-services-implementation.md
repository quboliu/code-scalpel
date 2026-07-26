# T9-G / P41 — Services 监控页精修实施报告（仅桌面）

分支：`feat/202607192147-kimi-uiux-lane-g-t9g-services-r2`（开工前已核对，基线 `311e47c`）。
范围：P41 #2—#7（依据 `06-kimi-implementation-plan.md` §2.9 T9-G 与 §5.3 B2 行）。
基线：T1-F（P41 #1 `dataUpdatedAt` 陈旧条 + `services-states.test.tsx`）已在分支上就位，本批只消费、不重做；15s 轮询预算、计数、原始 API 数据一律未动。

## 1. 逐条映射

落点文件：`src/app/(dashboard)/tasks/services/page.tsx`、`src/lib/api/types/observability.ts`、两个既有测试文件、六语 `messages/*.json`。

| # | 条目 | 实施 | 源码证据 |
|---|---|---|---|
| 2 | 状态稳定排序 | 新增 `statusRank`（down=0 → degraded=1 → unknown=2 → up=3），`[...data.services].sort(...)` 复制后排序（ES2019 起 `Array.prototype.sort` 稳定，同状态维持服务端原始顺序）；仅改呈现顺序，`data.services` 原数组、计数、刷新预算零改动（测试断言原数组顺序不变） | `services/page.tsx` `statusRank`/`sortedServices`；测试「sorts down, degraded, unknown before up…」 |
| 3 | 真实 URL 与安全链接 | `ObservabilityServiceStatus` 与 `ObservabilityLink` 各加手写可选 `url?: string`（文件本为手写，非 OpenAPI 生成，无 drift 风险）。新增纯函数 `resolveServiceLinkTarget(url, port, path?)`：①有 `url` → `new URL` 解析且仅 `http:`/`https:` 放行（canonical 优先）；②`javascript:`/`data:`/相对/不可解析 → `invalid`，**不渲染链接且不回退端口拼接**，呈现「链接不可用」诚实说明；③`url` 缺失且有 `port` → 既有 `http://<hostname>:<port>` fallback，可见文案「打开推断地址」明示非 canonical；④两者皆无 → `internal` 内部服务说明。未猜测/构造任何 path（quick link 的 `path` 为后端下发原样透传）。全部外链 `target="_blank" rel="noreferrer"` | `services/page.tsx` `resolveServiceLinkTarget`/`ServiceLink`/`QuickLinkCard`；`observability.ts:27—39,95—103` |
| 4 | PromQL 细节 | metric 卡从「query 塞进 StatTile `hint` 截断行」改为：有真实 `query` 时在卡下渲染语义 `<details>/<summary>` 折叠面板，完整 query 以 `<code>` 等宽输出（可选中复制），`overflow-x-auto whitespace-pre` 保证长行不破坏网格；无 `query` 不渲染空 disclosure；`hint` 回归只表达 unavailable 语义（available/unavailable 值语义未动） | `services/page.tsx` metrics Panel 内 `<details>` |
| 5 | 状态辨识与内部服务 | 状态点色拉开：up=emerald-500 / degraded=amber-500（原 rose-400 与 down 红过近）/ down=red-500 / unknown=neutral-400（原 unknown 也落 rose-400，无区分）；徽章 tone 同步（degraded 改 amber 系）。状态从不只靠颜色：既有状态文本徽章全部保留。内部服务说明改为六语 key「内部服务 — 无对外入口」，明确原因是**没有对外入口**，与「URL 非法不可用」「缺 URL 的推断地址 fallback」三种文案互不混淆（替换原硬编码 zh/en 二元文案） | `services/page.tsx` `serviceDotTone`/`serviceTone`/`ServiceLink` |
| 6 | 桌面网格与可达性 | 卡片结构仅作层次整理（quick link 抽为 `QuickLinkCard`，非法 URL 时降级为同尺寸非链接卡），**未新增/修改任何断点类**（diff 扫描 `sm:/md:/lg:/xl:/2xl:/max-*:` 命中 0，既有断点原样保留）。每个外链 `aria-label` 带服务/链接名与目标性质：`observability.ariaOpenNamed`（canonical，「在新标签页打开 {name}」）与 `observability.ariaOpenInferred`（fallback，明示推断地址），不再只有「打开服务」泛文案。quick link 卡既有 `focus-visible:ring` 键盘焦点保留；`<summary>` 原生可聚焦并补同款 focus ring；T1-F 陈旧条/整页错误零改动 | `services/page.tsx` `ServiceLink`/`QuickLinkCard` aria-label |
| 7 | 测试 | 见 §3 | 两个既有测试文件，未新建 |

## 2. 数据 / 安全 URL 决策记录

- **scheme 白名单**：仅 `http:`/`https:`。`new URL` 解析失败（含相对 URL，无 base 必抛）与非法 scheme 同归 `invalid`。
- **不回退原则**：`url` 字段存在但非法时，即使 `port` 存在也**不**回退拼接——后端既然下发了 canonical url 却是非法值，说明配置有错，静默回退会把错误伪装成可用入口；UI 呈现「链接不可用 — 上报的 URL 不是合法的 http(s) 地址」。
- **fallback 明示**：仅 `url` 缺失且有 `port` 时用 `http://<当前 hostname>:<port>`（沿用既有 `buildServiceUrl`），可见文案与 aria-label 均标注「推断地址/inferred」，不假装 canonical。
- **诚实语义零退化**：metric available/unavailable、T1-F 陈旧条（`role="status"` + 恢复后消失）、无缓存整页错误均保持，既有 2 个状态测试原样通过。

## 3. i18n / a11y

- 新增 6 个 key（均在 `observability.*` 顶层，按既有字母序插入）：`ariaOpenInferred`、`ariaOpenNamed`、`internalService`、`linkUnavailable`、`openInferred`、`promqlQuery`。
- 六语（zh/zh-TW/en/ja/ko/ru）key 集合完全相同（扁平化比较 106 键逐一相等）、值均非空；`{name}` 占位六语一致。zh-TW/ja/ko/ru 的 observability 区既有内容为英文镜像，本次新增 key 仍给出真实翻译（非空约束）。
- a11y：外链 aria-label 含名称+性质；状态=色点+文字徽章双通道；`<details>` 原生键盘可达；焦点环未削弱；未新增动画。

## 4. 测试命令及实测结果（全部实跑）

- `npm test -- src/__tests__/tasks/services-states.test.tsx src/__tests__/tasks/services-i18n.test.tsx` → **2 files / 15 tests 全部通过**（vitest 4.1.0）。
  - `services-states.test.tsx`（保留 T1-F 2 例，新增 10 例）：稳定排序+原数组不被改写；canonical url 优先于 port；http 合法 scheme；`javascript:`/`data:`/相对 URL 三例不渲染链接且不回退（断言 DOM 不含端口号）；缺 url 的 fallback（href=`http://localhost:9001` + 推断文案 + aria）；内部服务说明；quick link canonical/fallback/非法三态及命名 aria-label；PromQL `<details>` 存在性、summary 文案、完整 query 等宽可超长滚动、无 query 不渲染。
  - `services-i18n.test.tsx`（保留 2 例，新增 1 例 + 既有断言扩充）：zh/en 页内新增可见文案（「打开推断地址」/「PromQL 查询」等）；六语新增 key 同构且非空（扁平化 key 集 vs en 全等 + trim 长度 >0）。
- `npm run typecheck`（`tsc --noEmit`）→ **零错误**。
- `git diff --check` → **通过**。
- 定向 ESLint（页面 + 类型 + 两测试）→ **0 errors / 0 warnings**。
- 断点扫描：页面 diff 新增行中 `sm:/md:/lg:/xl:/2xl:/max-*:` 命中 **0**。
- messages diff 审计：六语各精确 **+6 行**，无删除、无其他变更（`git diff --stat` 6 files / 36 insertions）。

## 5. B2 后端登记提醒（不越权实施）

- **B2：后端应在 observability 服务与 link 载荷中下发 canonical `url` 字段**（v2 排期，由 Codex 集成时处理）。前端 v1 已就位：类型为手写可选字段，存在时 scheme 白名单校验后优先渲染；缺失时维持 host+port fallback 并明示推断性质。后端开始下发后前端零改动即可消费；下发非法值时前端呈现「链接不可用」而非回退，后端联调需注意。

## 6. 白名单核对

`git status` 变更集：`services/page.tsx`、`observability.ts`、`services-states.test.tsx`、`services-i18n.test.tsx`、六语 `messages/*.json`、本报告——全部在白名单内。未触碰 API client、路由、共享组件（StatTile/AssetGrid 仅消费未改）、全局 CSS、其他任务页面、OpenAPI 生成文件、后端文档。（`agentic/.../prompts/prompt-116-t9g-services-desktop.md` 为任务 prompt 本身的未跟踪文件，非本批产出。）

## 7. 过程中的失败 / 越界记录

- **ko 译文笔误**：批量插入脚本中韩语 `internalService` 首音节误写为 U+B0A8（nam），正确音节为 U+B0B4（nae，即「内部」一词的首字；错误形含义为「南部」）。首次 Edit 修复时还误删行尾换行导致与下一行合并，经 Read 复核发现后先修复换行，再用 node 以 Unicode 转义 `U+B0A8 U+BD80 → U+B0B4 U+BD80` 精确替换，最终 `JSON.parse` 复核输出正确韩语（意为「内部服务 — 无对外入口」）。最终状态以 `messages/ko.json` diff 与六语同构/非空测试通过为准。
- **依赖缺失**：worktree 无 `node_modules`（`vitest: not found`），执行 `npm ci --no-audit --no-fund`（1449 包，锁文件安装，未改 `package*.json`）后测试/类型检查方可运行。
- 无其他越界；未 commit/push/merge，未起停服务，未触碰 `:3000`。

## 8. 审计返修（K3）：空 canonical URL 不得回退

- **根因**：`resolveServiceLinkTarget` 以 `if (url)` truthiness 判定 URL 是否下发。后端显式下发 `url: ""` 时被误判为 URL 缺失，回退到 `host:port`，违背「URL 字段存在但非合法绝对 http(s) URL 即不可用、绝不端口回退」的规则。
- **修复**：判定改为 `if (url !== undefined)`（`src/app/(dashboard)/tasks/services/page.tsx`）。空字符串进入 invalid 路径：不渲染链接、显示 `observability.linkUnavailable`、DOM 不含端口。`undefined`（字段缺失）才允许 host+port fallback，既有契约不变。
- **新增测试**：`services-states.test.tsx` 新增 1 例独立断言 —— `url: ''` 且有 `port: 9100` 时无 `<a>`、显示 `observability.linkUnavailable`、DOM 不含 `9100`。
- **验证**：`npm test -- services-states + services-i18n` → 2 files / **16 tests 全通过**；`npm run typecheck` 零错误；`git diff --check` 通过；全量 diff 新增行断点扫描（`sm:/md:/lg:/xl:/2xl:/max-*:`）命中 **0**。
