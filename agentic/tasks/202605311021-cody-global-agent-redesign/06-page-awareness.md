# 06 — Cody 页面感知 + 页面操作（page awareness & action bridge）

本文件记录在 Cody 全局智能体基础上新增「页面感知 + 页面操作」能力的设计与交付。

## 一、需求

让 Cody：

1. 随时感知用户当前在哪个页面/模块，页面上有哪些资源和能力。
2. 随时回答用户关于当前页面/模块的问题（这个页面能干嘛、这个 codeset 有哪些分析等）。
3. 随时帮用户操作当前页面（导航、触发动作、切换视图等）。

登录链路（专属管家）与公共链路（公共客服）都要支持页面感知 Q&A；页面操作仅登录链路需要（公共链路给导航类安全动作）。

## 二、设计方案

### 2.1 前端页面上下文采集（route-driven deriver）

不要求每个页面手写注册（surface 太大、易漏）。改为**集中式路由推导器** `web/app/src/lib/cody/page-context.ts`：

- 输入：`pathname`（`usePathname`）+ 已知资源名（从 store / react-query 拿到的 codeset 名等，可选）。
- 输出：结构化 `PageContext`：
  ```ts
  interface PageContext {
    route: string            // 当前 pathname
    module: string           // 模块 key，如 'codeset-graph'
    title: string            // 人类可读标题
    description: string      // 该页能干嘛（喂给 advisor）
    resources: PageResource[]// 当前页可见的关键资源（id+name+type）
    actions: PageAction[]    // 该页 agent 可触发的白名单动作
  }
  interface PageAction {
    id: string               // 唯一动作 id（白名单 key）
    label: string            // 人类可读
    description: string      // 给 agent 看的用途
    kind: 'navigate' | 'click' | 'custom'
    to?: string              // navigate 类目标路由
    params?: Record<string,{type:string;description:string;required?:boolean}>
  }
  ```
- 一个 `ROUTE_TABLE` 把每个路由 pattern 映射到 module/title/description/actions。导航类动作（跳到 codeset 各 tab、回列表、新建等）全部预置，无需页面参与。
- 可选增强：`useCodyPageContextStore`（zustand）让具体页面 push 动态资源（如当前 codeset 的 name、当前选中节点），deriver 合并。第一阶段先只做 route 推导 + codeset 路由参数注入，页面 push 作为可扩展点保留。

### 2.2 请求携带 page_context

- `useCodyPageContextStore` 暴露 `getSnapshot()` 返回当前 `PageContext`（JSON 化）。
- `useAdvisorStore.sendMessage` 在发请求时读取 snapshot，作为 `page_context`（JSON 字符串）放进 `/advisor/chat` 与 `/advisor/public/chat` 请求体。
- `api.advisor.chat` / `publicChat` 请求体新增可选 `page_context?: string`。

### 2.3 后端注入 page_context

链路：handler → `Chat`/`PublicChat` → `RunAdvisorChat(options)` → `executeFreeForm` → loop `PromptContext.Options["page_context"]` → 顾问 prompt builder 新增动态 section。

- `chatRequest`/`publicChatRequest` 新增 `PageContext string json:"page_context"`。
- `AdvisorEngine.Chat` 与 `PublicChat` 签名新增 `pageContext string` 参数，塞进 options `page_context`。
- 顾问与公共顾问 prompt builder 各加一个 dynamic section `buildAdvisorPageContextSection`，读取 `ctx.Options["page_context"]`，注入「# 当前页面」段落（route/module/description/resources/actions 清单），并指导 agent：回答当前页问题优先用此上下文；需要操作页面时调用 `request_page_action`。

### 2.4 动作桥（action bridge）—— 复用现有 tool_use SSE，无新事件

关键洞察：loop 已对每次工具调用 emit `tool_use` 事件，携带 `tool_name` + 完整 `args`。因此动作桥可零新增 SSE 事件类型：

- 新增平台工具 `request_page_action`（`pkg/agent/tools/platform_page_action.go`）：参数 `action_id`(必填) + `params`(可选 object)。它是「信号工具」——后端只做轻校验并返回确认文本（"已请求页面动作 X"），真正执行在前端。
- 前端 `useAdvisorStore` 的 SSE 消费循环里，`case 'tool_use'`：若 `data.tool_name === 'request_page_action'`，解析 `data.args.action_id` + `data.args.params`，交给 `executePageAction()`。
- `executePageAction(actionId, params)`：在当前 `PageContext.actions` 白名单里查 `actionId` → 命中才执行：
  - `kind:'navigate'` → `router.push(action.to)`（to 支持 `:param` 用 params 填充）；
  - `kind:'click'` → 通过一个轻量「页面动作执行器注册表」找到页面注册的回调执行（第一阶段先支持 navigate，click 注册表作为可扩展骨架）。
  - 未命中白名单 → 拒绝执行（安全边界）。
- router.push 需要在 React 组件上下文里。方案：`Cody.tsx` 用 `useRouter()` 拿 router，注册一个 `setPageActionExecutor(router)`；store 持有 executor 引用调用。或更简单：在 Cody 组件内 effect 订阅 store 的 `pendingAction`，store 只往 `pendingAction` 写，Cody effect 执行 router.push 后清空。**采用后者**（store 不 import next/navigation，干净）。

### 2.5 安全边界（产品决策）

- agent 只能触发**当前页面 PageContext.actions 白名单**内的动作；白名单由前端 route deriver 控制，agent 不能凭空 navigate 任意 URL（即使它想 navigate 到危险路由，没在白名单也不执行）。
- 第一阶段动作类型限定 `navigate`（纯前端路由跳转，无副作用，低风险）；`click`/`custom`（可能触发删除等副作用）留注册表骨架，暂不开放破坏性动作。
- 公共链路：page_context 注入 + 导航动作可用；项目级工具仍被 `public_advisor_mode` 过滤掉，不受影响。

## 三、分阶段

- **Phase 1（页面感知 Q&A）**：2.1 路由推导 + 2.2 请求携带 + 2.3 后端注入。低风险。
- **Phase 2（页面操作）**：2.4 动作桥（navigate 白名单）+ 2.5 安全边界。

两阶段一次性交付，但 click/custom 破坏性动作仅留骨架不开放。

## 四、改动文件清单（实际见 §五）

前端：
- `web/app/src/lib/cody/page-context.ts`（新）route deriver + ROUTE_TABLE + types
- `web/app/src/stores/useCodyPageContextStore.ts`（新）当前快照 + pendingAction
- `web/app/src/stores/useAdvisorStore.ts`：sendMessage 带 page_context；tool_use 拦截 request_page_action
- `web/app/src/components/cody/Cody.tsx`：useRouter 执行 pendingAction；挂 usePathname 同步快照
- `web/app/src/lib/api.ts`：chat/publicChat 请求体加 page_context

后端（由 codex gpt-5.3-codex-spark xhigh 实施，Claude review）：
- `pkg/api/advisor/handler.go`：chatRequest/publicChatRequest 加 `page_context`，Chat/PublicChat 调用传参
- `pkg/agent/advisor.go`：Chat/PublicChat 签名加 `pageContext string`，非空时塞进 options
- `pkg/agent/advisor_prompt.go`：新增 `buildAdvisorPageContextSection`，挂到顾问 + 公共顾问 builder
- `pkg/agent/tools/platform_page_action.go`（新）`request_page_action` 工具
- `pkg/agent/tools/register_platform.go`：注册新工具
- `.dockerignore`：补 `deployments/.data-cody`（修 server 镜像 build context 权限失败）

## 五、验证结果（症状级，隔离 cody-verify 栈，真实数据）

构建：`go build ./...` exit 0；`npx tsc --noEmit` exit 0（初次 named-capture-group 不兼容已改位置捕获）。

API 层：`POST /api/v1/advisor/public/chat` 带 `page_context` 返回 session；SSE 真 LLM 答「这个页面展示了当前代码集的代码结构图谱…」——证明 page_context 已注入 prompt 并被使用。

浏览器端到端（`scripts/cody-page-awareness-smoke.mjs`，真登录 admin@codescalpel.local，zod 样例 codeset）：
- 进 `/codesets/<id>/graph` → 唤出 Cody → 问「我现在在哪个页面？这个页面能干嘛？」→ Cody 准确回答「你当前在 Codeset 图谱页面（/codesets/<id>/graph），可视化查看代码集的包/类/函数及依赖图谱…」；请求体确实携带结构化 page_context（route/module/title/description/resources/actions）。截图 `/tmp/cody-smoke-shots/03-awareness-answer.png`。
- 接着「帮我打开这个 codeset 的『文件』tab」→ agent 调 `request_page_action` → 前端校验白名单 → 路由从 `/graph` 跳到 `/files`，Files tab 激活。截图 `/tmp/cody-smoke-shots/04-after-action.png`。
- 7/8 PASS，唯一 FAIL 为无关静态资源 404（非 page error）。

## 六、已知限制 / 未完成项

- 第一阶段动作桥仅放行 `navigate` 类（纯前端跳转，无副作用）；`click`/`custom`（可能触发删除等）仅留注册表骨架，未开放。
- 页面资源（resources）目前主要由路由参数推导（codeset id）。页面 push 动态资源（如当前选中节点、codeset 名）的 `setExtraResources` 接口已就绪但尚未在各页面接入——可作为后续增强逐页接。
- page_context 走 system prompt 注入（每轮请求带），未做缓存优化；体量小，影响可忽略。
- 公共链路也注入 page_context 并可用 navigate 动作；项目级工具仍被 `public_advisor_mode` 过滤，安全不受影响。

---

## 主 agent 验收（2026-05-31）

subagent（codex 实施后端 + Claude 实施前端）交付后，主 agent 亲自把关，**发现并修复 3 处问题**：

1. **动作桥 prompt 太软**：原"请调用 request_page_action"，实测 LLM 对导航类请求常不调工具。
   → 强化 `buildAdvisorPageContextSection`：用户表达任何切页/换 tab/换视图意图且白名单有匹配时**必须立即调用工具**、按 label/description 语义匹配选 action_id。
2. **`GLOBAL_NAV_ACTIONS` 定义却从未合并**：`derivePageContext` 只用 `base.actions()`，跨模块导航（去文档集/图集）无匹配动作。
   → 每页动作追加全局模块导航（按 id 去重），Cody 可从任意页带用户去任意顶层模块。
3. **一次前端"重建"实为失败**：`cd web/app && cd ..` 落到 `web/` 致 `docker build web/app` context 找不到（exit 0 是 tail 的退出码，误导）。
   → 改用绝对路径 context 重建，并**核实镜像时间戳确实更新**后再验证。

**症状级复验（隔离栈真机，登录 admin，zod codeset）**：
- 安全审核：后端 `request_page_action` 是纯信号工具（无副作用）；前端只执行当前页白名单内 `navigate` 动作；`resolveActionTarget` 仅模板+param 替换、无法导航任意 URL。边界干净。
- 页面感知 Q&A：page_context 注入、答当前页准确 ✓
- 页面导航可用率：**4/4**（同模块 tab：文件/概览；跨模块：文档集/图集）✓
- `go build ./...` exit 0 / `tsc --noEmit` exit 0 ✓

**已知限制**：动作桥第一阶段仅 navigate；图谱页内子视图（探索器/查询/洞察）等 in-page 切换属 phase-2 `click`/`custom` 动作，未实现。LLM 对极相似模块名（如「文档集」vs「Codesets/代码集」）偶有歧义，靠 label/description 缓解。

**结论**：验收通过，feature 达标。codex 后端产出经 review 正确；Claude 补的 3 处修复使可用率达标。`pkg/agent/tools/platform.go` 的 gofmt 格式化保留。
