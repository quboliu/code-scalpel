# Lane C / T2-F：LLM 运行时配置 403 权限诚实化（production-only）

执行者：Kimi Code K3。范围：`src/app/(dashboard)/tack/llm/page.tsx` 单文件生产修改。

## 1. 护栏结果

开始时执行：

```
pwd                          → /home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops
git branch --show-current    → feat/202607192147-kimi-uiux-lane-c-t2f-llm-403
git rev-parse HEAD           → 3f6a26ecf91c1eee5ef7b6332e465c3b8da5cc15
git status --short           → （空，tracked worktree 干净）
```

全部与预期一致，未触碰 main、容器、端口、`node_modules/`。

## 2. 五 mutation / 五可见分区源码对账（含冻结文档勘误）

独立读取 `src/app/(dashboard)/tack/llm/page.tsx` 后确认，页面 `useMutation` 共 **5 个**，与可见写分区一一对应：

| 页面可见写分区 | mutation（源码行，修改前） |
|---|---|
| 生成模型（ConfigPanel「Generation Model」） | `generationMutation`（L99） |
| Embedding / RAG | `embeddingMutation`（L118） |
| Feature flags（`tack.llm.flags` 区 boolean 开关） | `flagMutation`（L135） |
| Agent provider 绑定（「Agent Routing」RouteRow select） | `bindingMutation`（L144） |
| 工具级路由（「Tool Routing」RouteRow select） | `toolRouteMutation`（L153） |

页面中不存在第 6 个写 mutation，也不存在 vision 相关 UI 或 API 调用。**冻结文档中「六类页面 mutation」系误写**：后端第 6 条特权端点是 vision 配置，当前页面未暴露。本次未为凑数新增任何 vision UI/API，与执行包要求一致。

`ApiError` 契约（`src/lib/api/_client.ts` L96-115）：`class ApiError extends Error`，构造参数 `public status: number`，403 时 `code` 默认为 `'forbidden'`；由 `src/lib/api/index.ts` L5 导出。判定依据采用 `error instanceof ApiError && error.status === 403`，不做 message 字符串猜测。

## 3. 实现证据（均位于 `src/app/(dashboard)/tack/llm/page.tsx`）

### 3.1 统一 403 判定

- 新增 `type RuntimeConfigSection = 'generation' | 'embedding' | 'bindings' | 'toolRoutes' | 'flags'`。
- 新增单一处理契约 `handleRuntimeConfigError(section, error, fallback)`：`ApiError.status === 403` 时锁定对应分区并 `toast.error(t('tack.llm.adminOnlyRuntimeConfig'))`；否则调用 `fallback()` 走原错误语义。五个 mutation 共用此函数，无字符串判断、无重复实现。

### 3.2 独立、累积、仅会话内的锁区状态

- `const [lockedSections, setLockedSections] = useState<Record<RuntimeConfigSection, boolean>>({...全 false})`。
- 仅 `useState`，未写 localStorage/cookie/全局 store；锁定单调累积（已锁分区重复 403 不会解锁或重置）。
- 五个 mutation 的 `onError` 分别传入 `'generation' / 'embedding' / 'flags' / 'bindings' / 'toolRoutes'`，首次 403 只锁对应分区，其余分区不受影响。

### 3.3 真 disable + 持久提示

- **generation / embedding**：`ConfigPanel` 新增 `locked` / `notice` props。锁定时表单字段区改为 `<fieldset disabled={locked}>`（面板内全部 input/select/toggle 真 disabled），Save 按钮 `disabled={pending || locked}`；面板头部下方渲染 amber 持久横幅 `t('tack.llm.adminOnlyRuntimeConfig')`。
- **bindings / tool-routes**：对应 `ConfigSection` 新增 `notice` prop 渲染同款持久横幅；`RouteRow` 的 `pending` 传入 `bindingMutation.isPending || lockedSections.bindings` / `toolRouteMutation.isPending || lockedSections.toolRoutes`，复用既有 `disabled={pending || ...}` 使 select 真 disabled。
- **flags**：`ConfigSection` 持久横幅 + boolean 开关 `disabled={flagMutation.isPending || lockedSections.flags}`。
- 持久提示与分区绑定常驻展示，非瞬时 toast；403 同时触发同文案 toast。

### 3.4 非 403 保持原语义

- generation/embedding：`fallback` 内保留原 `toast.error(error.message || (zh ? '保存失败' : 'Save failed'))`。
- flags / bindings / toolRoutes：`fallback` 内保留原各自固定文案 toast（'更新失败' / '绑定更新失败' / 'Tool route 更新失败'）。400/500/网络错误不会触发锁区。

## 4. 硬边界自检

- 未读 user/auth 对象，未引用 `is_admin`，未新增 `can_manage_runtime_config` 或任何 capability true/false/unknown 预判；初始加载五分区全部保持可写。
- 未新增 vision 表单/API；未改任何 mutation 载荷、query key（`tack-config` / `tool-routes` 原样）、invalidate 契约或成功 toast。
- 未做 T6-C 内容：无查询错误处理、dirty 保护/门禁、字段分组、锚点、数值校验、行级 pending、a11y 重构、内联英文收编。
- 未新建共享组件，仅扩展目标页内私有组件 `ConfigPanel` / `ConfigSection`。
- 权限文案只引用新 i18n key `tack.llm.adminOnlyRuntimeConfig`，未新增内联 `zh ? ... : ...` 权限文案。
- 修改文件仅白名单内 `src/app/(dashboard)/tack/llm/page.tsx`；新建文件仅本报告。

## 5. 验证结果（严格串行）

```
git diff --check                                        → 通过（无输出，exit 0）
./node_modules/.bin/eslint 'src/app/(dashboard)/tack/llm/page.tsx' → 通过（无输出，exit 0，无新增 warning）
git status --short                                      → 见下节
```

未运行 typecheck / Vitest / build（按执行包要求留给 Codex 完整门禁）。

## 6. 最终 git status --short（报告写完后执行，原样记录）

```
 M src/app/(dashboard)/tack/llm/page.tsx
?? agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t2f-llm-403.md
```

## 7. Codex 独立审计与行为证据

> 本节由 Codex 在 Kimi session `session_f5d967ba-d589-40fb-96b3-ba5787990d5e` exit 0 后追加。上节 status 是 Kimi 交付瞬间的原始边界；后续六语和测试是 Codex 验收产物。

### 7.1 源码与边界复核

- Codex 独立复读了目标页、前端 `domains/agent.ts` / `ApiError`、后端 `handler.go` 与 R9 授权测试：页面确实只有 5 个可见 mutation，后端第 6 条特权写端点是本页未暴露的 vision。Kimi 的勘误与源码完全一致。
- 逐行 diff 确认锁定只由 `error instanceof ApiError && error.status === 403` 触发，五分区独立累积，非 403 走原 fallback；未读 role/auth，未实现 capability，未改 API 载荷、query key、invalidate 或成功语义。
- generation/embedding 的 disabled fieldset + Save、bindings/tool-routes 的 select、flags 的 boolean button 都是真实 disabled，而不是只改外观。Kimi 生产代码本轮无需纠正。

### 7.2 Codex 补齐与串行验证

- `messages/en|zh|ja|ko|ru|zh-TW.json` 各新增且只新增 `tack.llm.adminOnlyRuntimeConfig`；Node 深比较确认六语均为 1/1 目标 leaf、非空，其他旧 leaf 零改动。
- 新增 `src/__tests__/tack/llm-page-permissions.test.tsx`：分别向 generation、embedding、bindings、tool-routes、flags 注入真实 `new ApiError(403, ...)`，逐一断言只锁定对应分区、其余仍可写、持久提示与 toast 同文案；另有累积双锁和 500 不误锁回归。
- 定向 Vitest 最终 **1 file / 7 tests 全绿**；`npm run typecheck` 全绿；目标页+新测试 ESLint 0 error / 0 warning；`git diff --check` 通过。
- 完整 pre-push gate 留待本 Lane commit/push 时串行执行，本节不把尚未发生的全量门禁写成已通过。

### 7.3 Kimi 本轮质量结论

K3 对算术勘误、分区边界、HTML disabled 语义和非 403 保持的判断准确，生产 diff 可直接接受。主要短板仍是 harness 与输出效率：前置推演和逐处编辑过于冗长，但本轮没有因慢引入越界或质量退化。
