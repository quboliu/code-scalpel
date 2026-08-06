# 04 - 验证与部署记录

- Task ID: 202605240059-draw-agent-codegen-discipline
- 日期：2026-05-24

## 一、改动文件清单

### 后端（Go）

| 文件 | 类型 | 改动 |
|---|---|---|
| `pkg/api/drawchat/validate.go` | 新增 | `ValidateSource(engine, source)` + 各引擎校验子函数（mermaid 拒 SQL DDL/缺头部、plantuml 必 @start/@end、graphviz 必 (di)?graph、markmap 必 # 标题、excalidraw JSON+type=excalidraw、drawio 必 mxfile、d2 宽松） + `firstNLines()` helper |
| `pkg/api/drawchat/validate_test.go` | 新增 | 13 个 test 函数覆盖各引擎 happy + reject |
| `pkg/api/drawchat/service.go` | 修改 | `splitSourceAndProse` 严化（只接受目标引擎名 fence）；`Run()` 在 source 推送前调 `ValidateSource`，失败发结构化 error event |
| `pkg/api/drawchat/service_test.go` | 新增 | 测严化后 splitSourceAndProse 行为（mermaid 引擎不再吸收 ```sql fence） |
| `pkg/agent/tools/drawtools/prompts.go` | 修改 | 重写 `PromptCommon`（围栏纪律 + 禁 SQL DDL + 意图映射 + 自检）；重写 `cheatMermaid`（加 erDiagram/flowchart/classDiagram 完整示例 + 禁词 + 意图映射兜底） |
| `pkg/agent/tools/drawtools/prompts_test.go` | 新增 | 5 个 test 函数回归 cheatsheet 内容（erDiagram 示例 + 禁 SQL 警告 + 意图映射 + PromptCommon 围栏要求） |

### 前端（TypeScript）

| 文件 | 类型 | 改动 |
|---|---|---|
| `web/app/src/app/(dashboard)/workbench/draw/lib/types.ts` | 修改 | `ChatMessage` 加 `meta.generationFailed / meta.lastError`；`AgentEvent` error variant 加 optional `code / hint / snippet` |
| `web/app/src/app/(dashboard)/workbench/draw/hooks/useDrawAgentChat.ts` | 修改 | applyEvent 的 error case 解析结构化字段并写入 message.meta（向后兼容老 error event） |
| `web/app/src/app/(dashboard)/workbench/draw/components/chat/AIChat.tsx` | 修改 | 新增 `regenerateFromMessage` callback（找上一条 user message + 拼 hint 后缀 + 重发）；AssistantStepCard 接 `onRegenerate` prop；失败时显式渲染 reason + hint inline 红卡 + 「携带提示重新生成」按钮；右上角原 dead 重发按钮也实装 onClick |

## 二、自动验证

### 2.1 后端单测

```bash
go test ./pkg/api/drawchat/... ./pkg/agent/tools/drawtools/...
```

结果：
```
ok      github.com/quboliu/code-scalpel/backend/pkg/api/drawchat    0.025s
ok      github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools    (cached)
```

覆盖：
- `TestValidateSource_Mermaid_RejectsSQLDDL` 5 case（CREATE/ALTER/DROP TABLE、PRIMARY KEY (、混合 SQL）
- `TestValidateSource_Mermaid_AcceptsValidHeaders` 11 case（各种合法图类型头）
- `TestValidateSource_Mermaid_RejectsUnknownHeader`
- `TestValidateSource_{PlantUML,Graphviz,Markmap,Excalidraw,Drawio,D2}` 各引擎 happy + reject
- `TestValidateSource_Empty` 空字符串/纯空白
- `TestValidateSource_UnknownEngine_NoOp` 未知引擎透传
- `TestFirstNLines`
- `TestSplitSourceAndProse_StrictEngineFence` 5 case（mermaid fence 通过；sql fence 不通过；bare fence 不通过；大写 MERMAID 不通过；plantuml fence 通过）
- `TestCheatMermaid_ContainsErDiagramExample / ContainsSQLProhibition / ContainsIntentMapping`
- `TestPromptCommon_ContainsSQLProhibition / RequiresEngineFence`

### 2.2 前端校验

```bash
cd web/app && npx tsc --noEmit
```
结果：✅ exit 0

```bash
npx vitest run
```
结果：✅ 12 文件 / 81 case 全过

### 2.3 部署

```bash
cd deployments && docker compose up -d --build server frontend
```
结果：✅ server + frontend 双容器 Started

### 2.4 接口可达性

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:8080/api/v1/draw-agent/chat \
  -H 'Content-Type: application/json' -d '{"engine":"mermaid","message":"test"}'
```
结果：✅ `401`（auth middleware 在岗，端点 routing 正确）

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/workbench/draw
```
结果：✅ `200`

## 三、未做的自动验证（解释原因）

- **端到端 LLM 调用**：实际 prompt 发给 DeepSeek 验「生成 mysql 的架构」是否返回 erDiagram。原因：
  1. `/api/v1/draw-agent/chat` 需要 Bearer token，CLI 无 session 直接调
  2. 真实 LLM 调用消耗 token / 受网络抖动影响，CI 不可靠
  3. 校验函数已用单测覆盖（mermaid 拒 SQL DDL 被多 case 验证）
- **代替方案**：让用户浏览器实测（见第 4 节）

## 四、用户浏览器症状级验证清单（必做）

在 `http://192.168.67.3:3000/workbench/draw`：

| 优先级 | 用例 | 期望 |
|---|---|---|
| **P0** | 复测截图原场景：选 mermaid 引擎，输入「生成 mysql 的架构」 | 不再出现 `Parse error on line 3: TABLE users (`；要么直接渲染出 erDiagram，要么显式失败卡片显示 reason + hint，按钮可重试 |
| **P0** | 失败卡片「携带提示重新生成」按钮 | 点击后发起一次新生成；prompt 应附「上次生成失败：...」hint；本次大概率成功 |
| **P0** | 右上角小 RotateCcw 按钮 | 点击与红卡按钮等效 |
| **P1** | 选 plantuml，输入「画一个登录时序」 | 返回合法 `@startuml ... @enduml` |
| **P1** | 选 graphviz，输入「画一个进程调用依赖图」 | 返回合法 `digraph G {...}` |
| **P2** | events 展开面板 | 失败时默认展开，可看到 error event 的 hint/snippet；成功时默认折叠 |
| **P2** | 历史对话功能不受影响 | 切换历史会话正常 |
| **P3** | DrawShell 其他功能（Save / Export / 引擎切换 / hash 加载图集） | 不回归 |

## 五、回滚

单 commit `git revert <hash>` 即可。代码改动全部局部，无 schema migration、无外部副作用。
