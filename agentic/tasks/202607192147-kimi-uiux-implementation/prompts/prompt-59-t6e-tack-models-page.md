# Kimi K3 task — T6-E `/tack/models` 页面级精修

你是 Kimi Code K3。本轮由你自主主导 T6-E `/tack/models` 页面级 UI/UX 精修、测试与报告。Codex 只做低频只读监控和你结束后的最终 review；除非你越界或明确阻塞，Codex 不会中途干预。

## 当前工作区与分支

- 仓库：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 当前分支必须是：`feat/202607192147-kimi-uiux-lane-c-t6e-tack-models`
- 基线来自正式集成分支 `feat/202607192147-kimi-uiux-implementation` 的 `914c931`。

开始前先运行：

```bash
git status --short --branch
git log -1 --oneline --decorate
```

如果不在上述分支，或发现除 Codex 维护的 `commands.md`/prompts 外的非本任务改动，立即停止并报告。

## 读取范围

只读取下列范围；不要全仓库扫描：

- `src/app/(dashboard)/tack/models/page.tsx`
- `src/app/(dashboard)/tack/models/lib/registry.ts`
- `src/__tests__/tack/` 内相邻 Tack 测试模式
- `src/components/hf/ErrorState.tsx`
- `src/components/hf/CardSkeleton.tsx`
- `src/components/hf/PageHeader.tsx`
- `src/components/tack/Pill.tsx`
- `src/components/ui/button.tsx`
- `src/lib/i18n.tsx`
- `src/lib/api/domains/agent.ts`
- `src/lib/api/types/agent.ts`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `docs/backend-requests.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`

如果为了验证 toast action、文件导入/导出、localStorage 测试写法，需要窄范围读取相关组件或测试，可以读取精确文件；不要扩成全目录扫描。

## 可写范围

只允许修改/新增：

- `src/app/(dashboard)/tack/models/page.tsx`
- `src/app/(dashboard)/tack/models/lib/registry.ts`
- `src/__tests__/tack/models-page.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `docs/backend-requests.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6e-tack-models-page.md`

不要修改 `commands.md`、prompt 文件、依赖、lockfile、OpenAPI/generated types、后端、其它页面。

## 严禁事项

- 不要切分支、不要 merge、不要 rebase、不要 commit、不要 push。
- 不要部署，不要启动/停止/重启服务，不要触碰 `:3000`。
- 不要动 main。
- 不要引入虚构后端能力：B12 是“后端未来接入”，本轮只能做前端蓝图、localStorage 版本化导入导出、后端请求登记。
- 不要新增依赖。
- 不要使用 subagent。
- 不要用 `pkill -f` / `pgrep -f`。

## T6-E 目标

实施计划要求：P32 全项。

文件白名单：`src/app/(dashboard)/tack/models/page.tsx`、`src/app/(dashboard)/tack/models/lib/registry.ts`、`messages/*.json`、`docs/backend-requests.md`，新建 `src/__tests__/tack/models-page.test.tsx`。

行为变化：

1. **蓝图文案诚实化 + 暂存计数**
   - 页首说明必须清楚区分：
     - 后端真实配置：`generation` / `embedding` 来自 `api.agent.getConfig()`；
     - 其它新增模型池条目、能力默认值、功能点绑定目前仅存 localStorage；
     - 云端持久化属于 B12 后端后续。
   - 显示本地暂存计数：local pool entries、defaults、bindings 三类都要可见。

2. **版本化导出/导入**
   - 设计 v1 schema，必须包含 version/schema 标识、导出时间、`localPool`、`capDefaults`、`bindings`。
   - 导出必须一次性从三处 localStorage state 生成一致快照并下载 JSON。
   - 导入必须：
     - 解析 JSON；
     - 校验 v1 schema；
     - 校验 pool entry、capability、function key、param key 基本合法性；
     - 先展示差异预览（至少新增/删除/覆盖数量或三类对象数量差异），再由用户确认应用；
     - 应用时原子覆盖三处 state + 三个 localStorage key；
     - 畸形 JSON / schema / 值必须拒绝，不得部分写入。
   - 不需要真实后端 API。

3. **隐式默认显式化**
   - 当前默认回退逻辑（chat → backend:generation、embedding → backend:embedding、capDefaults 命中）必须在 UI 上显式说明。
   - 每个功能点 select 的“默认/未绑定”状态要能让用户知道实际跟随哪个默认；无候选时也要诚实显示。

4. **删除 8 秒 undo toast**
   - 删除本地模型池条目时，不要立即不可恢复。
   - 用 sonner toast action 提供 8 秒 undo（或 duration 8000）。
   - undo 必须恢复三处引用的一致快照：localPool、capDefaults、bindings。
   - 删除时也必须同步清理 capDefaults 和 bindings 中指向该本地模型的引用，避免悬挂 modelId。
   - backend origin 条目不可删除。

5. **绑定卡响应式 + 默认态文本**
   - 功能点绑定卡移动端要可读：控件换行/堆叠合理，select 不挤爆。
   - 默认态文本必须明确，比如“默认 · provider/model”“未绑定 · 暂无可用默认”。

6. **i18n**
   - 页面所有可见文案、toast、aria-label、empty/loading/error、import/export 文案都进入 `tack.models.*`。
   - 六语言 `tack.models` key set 必须完全一致、无空值。
   - 注意：现有 `tack.models` keys 多数来自 `/tack/llm` 旧配置页，仍被 `/tack/llm` 使用。不要删除旧 key，除非你确认无引用。最安全做法是保留旧 key，并追加 models 页所需新 key。

7. **B12 后端登记**
   - 更新 `docs/backend-requests.md` 中模型页后端接入需求。
   - 不要覆盖其它章节。
   - 登记内容应明确云端 CRUD、默认值、功能点绑定、导入导出/幂等迁移、冲突/版本字段需求。

8. **tack-config 分区 loading/error**
   - `api.agent.getConfig()` loading 时，后端真实 generation/embedding 区域应有 skeleton/loading，不要误显示为空。
   - error 时，应以 `ErrorState` 展示可重试错误，同时本地蓝图区（local pool/import-export/bindings）仍可用，不能整页假空。

9. **测试**
   - 新建 `src/__tests__/tack/models-page.test.tsx`。
   - 至少覆盖：
     - `getConfig` loading/error 分区：error 可重试，且本地蓝图区仍可见；
     - 本地暂存计数；
     - add entry 写入 localStorage；
     - set default 写入 defaults 并 UI 显式默认；
     - update function binding 写入 bindings；
     - delete local entry 清理三处引用，并 undo 恢复三处快照；
     - export 生成 v1 JSON，包含三 key 的一致快照；
     - import malformed JSON/schema 被拒绝且 localStorage 不变；
     - import valid v1 先展示差异预览，确认后原子覆盖三处 state/localStorage；
     - i18n key mock 不露 key；如测试读取 en messages，支持 `{var}` 插值。

## 已知源码事实

- 当前 page 有大量 `zh ? ... : ...` 内联文案。
- 当前 `registry.ts` localStorage key：
  - `cs-model-pool`
  - `cs-fn-bindings`
  - `cs-cap-defaults`
- 当前 `registry.ts` load 函数解析失败会回退空结构；save 函数直接写 localStorage。
- 当前 page 里模型能力 chip 渲染处存在重复 `key={cap}`，本轮应自然修掉。
- 当前 `messages.*.json` 的 `tack.models` 主要是旧 LLM 配置页文案。不要破坏 `/tack/llm`。
- `docs/backend-requests.md` 已有模型页 B12 需求小节，本轮应增补/更新，而非删除其它后端请求。
- `src/lib/i18n.tsx` 不支持 ICU plural，只支持 `{var}` 简单替换；不要使用 ICU 语法作为新文案。

## 自主权

你可以自主决定：

- v1 export/import schema 的具体字段名（需稳定并在报告记录）。
- 差异预览 UI 的具体呈现。
- 是否在 `registry.ts` 中新增 schema validator / snapshot helper / atomic save helper。
- 是否在 `page.tsx` 内抽局部组件。
- 测试组织与 mock 方式。

但必须遵守 localStorage 三 key 一致性红线；不能为追求简单牺牲交互可靠性。

## 必跑自检

完成后运行并在报告中记录：

```bash
git status --short
git diff --check
npm run test -- src/__tests__/tack/models-page.test.tsx
npm run test -- src/__tests__/tack
npm run typecheck
npm run lint -- --file "src/app/(dashboard)/tack/models/page.tsx" --file src/app/(dashboard)/tack/models/lib/registry.ts --file src/__tests__/tack/models-page.test.tsx
```

再运行六语言 `tack.models` key-set 检查，确认六语言完全一致、无空值；同时 grep 检查生产页面没有新增明显硬编码用户文案。

## 报告

新增 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6e-tack-models-page.md`，华文（新加坡中文），包含：

- 分支、改动文件、未触碰范围；
- v1 import/export schema；
- localStorage 三 key 一致性策略；
- UI/UX 升级点；
- 验收标准逐项对应；
- 实际运行命令与结果；
- 风险/回滚；
- 明确说明未部署、未触碰 `:3000`、未动 main。

## 最终输出

最终只输出：

- 修改文件列表；
- 自检结果摘要；
- 是否有阻塞；
- 不要 commit/push/deploy。
