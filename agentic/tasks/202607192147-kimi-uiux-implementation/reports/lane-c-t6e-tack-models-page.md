# Lane C · T6-E `/tack/models` 页面级精修报告

## 基本信息

- 分支：`feat/202607192147-kimi-uiux-lane-c-t6e-tack-models`（基线 `914c931`，来自 `feat/202607192147-kimi-uiux-implementation`）
- 改动文件：
  - `src/app/(dashboard)/tack/models/page.tsx`（整体重写）
  - `src/app/(dashboard)/tack/models/lib/registry.ts`（追加快照/schema/校验/差异/清理 helper，存量 load/save 不动）
  - `src/__tests__/tack/models-page.test.tsx`（新建，18 个测试）
  - `messages/en.json`、`zh.json`、`zh-TW.json`、`ja.json`、`ko.json`、`ru.json`（`tack.models` 追加 50 个新 key，旧 key 全保留）
  - `docs/backend-requests.md`（模型页 B12 小节增补第 5—8 条，其它章节未动）
- 未触碰范围：`commands.md` 与 prompts（Codex 维护）、依赖/lockfile、OpenAPI/generated types、后端、其它页面、`/tack/llm` 所用 `tack.llm.*` key、main 分支、`:3000` 服务。

## v1 导入/导出 schema

定义于 `registry.ts`（`EXPORT_SCHEMA` / `EXPORT_VERSION` / `buildExport` / `serializeExport` / `parseImport`）：

```json
{
  "schema": "cs-models-blueprint",
  "version": 1,
  "exportedAt": "<ISO 8601 时间戳>",
  "localPool": [{ "id": "local:xxx", "provider": "…", "model": "…", "baseUrl?": "…", "apiKeyMasked?": "…", "caps": ["chat", …], "origin": "local" }],
  "capDefaults": { "<capability>": "<entryId>" },
  "bindings": { "<functionKey>": { "modelId?": "<entryId>", "params": { "<paramKey>": "…" } } }
}
```

校验规则（`parseImport`，任何失败整体拒绝，不做部分写入）：

- JSON 必须可解析；`schema`/`version`/`exportedAt` 三标识齐全且匹配 v1，否则拒绝（reason: `json`/`schema`）；
- pool entry：id/provider/model 非空字符串、caps 非空且全部属于 8 个合法能力枚举、id 不重复、不得占用后端保留 id（`backend:generation`/`backend:embedding`）；导入条目统一归一为 `origin: "local"`；
- capDefaults：key 必须是合法能力，value 必须指向导入池内条目或后端保留 id，且该条目确实具备对应能力；
- bindings：key 必须是 19 个真实 FUNCTION_POINTS 之一；`modelId` 引用必须存在，且被引用模型的能力列表必须覆盖该功能点所需的全部能力（与页面下拉候选同一规则，例如 `cody.chat` 需要 `chat`，绑定 `backend:embedding` 会被拒绝）；`params` key 必须属于 6 个合法 PARAM_DEFS，value 为字符串。

导出从三处 state 一次性取同一份快照生成（`serializeExport({localPool, capDefaults, bindings})`），保证三 key 一致。

## localStorage 三 key 一致性策略

红线：凡跨 `cs-model-pool` / `cs-cap-defaults` / `cs-fn-bindings` 的写入，一律走整体快照：

- `ModelsSnapshot` + `loadSnapshot` / `saveSnapshot`：三 key 同一调用内顺序写全；
- 页面唯一快照落点 `applySnapshot(snapshot)`：同一份快照同时更新三个 React state 与三个 localStorage key，删除 undo、导入确认共用此路径；
- 删除条目走 `removeEntryEverywhere`：过滤 pool 的同时，清理 capDefaults 中指向该 id 的默认、bindings 中指向该 id 的 modelId（params 保留；modelId 与 params 皆空的 binding 整键移除），杜绝悬挂引用；
- 单 key 操作（add entry / set default / update binding）维持原独立 save，不跨 key，不破坏一致性。

## UI/UX 升级点（对应 P32 验收）

1. **蓝图文案诚实化 + 暂存计数**：页首说明拆三句——后端真实（`api.agent.getConfig()` 的 generation/embedding）、仅存本机 localStorage、云端持久化属 B12 后续；`models-staged-counts` 实时显示 pool entries / capability defaults / feature bindings 三类暂存计数。
2. **版本化导出/导入**：蓝图说明区提供导出/导入按钮；导入先解析校验，畸形即 toast 拒绝且 localStorage 不动；合法 v1 先出差异预览面板（三类各自的 新增/删除/覆盖 计数 + 无差异提示），用户确认后 `applySnapshot` 原子覆盖，可取消。
3. **隐式默认显式化**：池区上方明示回退规则（chat → 后端 generation、embedding → 后端 embedding，仅在对应后端条目真实存在时生效）；`effectiveDefaultId` 统一计算显式/隐式默认，星标与 select 默认态共用同一来源。
4. **删除 8 秒 undo toast**：sonner `toast(msg, { duration: 8000, action: { label: Undo } })`；undo 恢复删除前三 key 完整快照；backend origin 条目无删除按钮。
5. **绑定卡响应式 + 默认态文本**：功能点标题 `basis-40` + truncate，select 移动端 `w-full`、桌面 `sm:w-auto sm:max-w-[260px]` 不再挤爆；空选项文案明确为 `default · provider/model` 或 `unbound · no default available`（无候选/无默认时诚实显示）。
6. **i18n**：页面 chrome 文案、toast、aria-label/title、empty/loading/error、导入导出全部走 `tack.models.*`；六语言 key set 完全一致（88 keys，含旧 key）、无空值；旧 LLM 页 key 全保留。能力/模块/功能点/参数名称仍来自 registry 领域表（zh/en，既有设计），本轮未扩为六语言——属刻意保留范围，后续如需六语言化应整体迁移 registry 领域表。
7. **B12 登记**：`docs/backend-requests.md` 模型页小节增补第 5—8 条（幂等导入迁移、冲突/版本字段、删除引用一致性、能力校验），未覆盖其它章节。
8. **tack-config 分区 loading/error**：模型池拆为「后端真实配置」与「本地暂存条目」两小节；loading 时后端区渲染 `CardSkeleton` 骨架（不误显示空态），error 时后端区渲染可重试的 `ErrorState`（inline），本地蓝图区（池/绑定/导入导出）在任何后端状态下保持可用。
9. **附带修复**：能力 chip 的 React key 由裸 `cap` 改为 `${entry.id}-${cap}` / `${fn.key}-${cap}`，消除重复 key 隐患；删除按钮补 `aria-label`，select 补 `aria-label`（功能点名）。

## 测试覆盖（`src/__tests__/tack/models-page.test.tsx`，18 个）

- getConfig loading 骨架分区（不误空、本地可用）；error 分区（ErrorState 可重试、重试后恢复、本地蓝图区仍在）；
- 暂存计数文案；add entry 写 `cs-model-pool`；set default 写 `cs-cap-defaults` 且 chip `aria-pressed` 星标；
- select 隐式默认文案（`default · openai/gpt-4o`）、无候选时的 `unbound · no default available`；绑定 modelId 与 params 写 `cs-fn-bindings`；
- 删除清理三处引用 + toast `duration: 8000` + action undo 恢复完整快照；
- 导出生成 v1 JSON（stub `URL.createObjectURL` 捕获 Blob 校验 schema/version/exportedAt/三 key 一致）；
- 导入：畸形 JSON、错误 schema、非法值（未知能力/悬空引用/非法 param key/绑定模型能力不覆盖功能点所需全集——含后端保留 id 与本地池条目两种情形）全部拒绝且 localStorage 不变；
- 合法 v1 先差异预览（三类 added/removed/changed 计数）→ 确认原子覆盖三 key → UI 同步；取消路径不写入；
- i18n mock 直接读真实 `messages/en.json`（含 `{var}` 插值），断言页面不露 `tack.models.` key 原形、不留插值残片；
- `removeEntryEverywhere`、`parseImport` 纯函数 round-trip 单测。

## 实际运行命令与结果

| 命令 | 结果 |
| --- | --- |
| `git status --short` | 仅白名单内文件 + Codex 维护的 commands.md/prompts |
| `git diff --check` | 通过（无空白错误） |
| `npm run test -- src/__tests__/tack/models-page.test.tsx` | 18/18 通过 |
| `npm run test -- src/__tests__/tack` | 8 个文件 82/82 通过 |
| `npm run typecheck` | 通过（无错误） |
| `npm run lint -- --file page.tsx --file registry.ts --file models-page.test.tsx` | 无 warning/error |
| 六语言 `tack.models` key-set 脚本 | 88 keys 完全一致、无空值 |
| 页面硬编码文案 grep | 仅注释与 registry 领域表 zh/en 选择逻辑，无新增硬编码用户文案 |

## 风险与回滚

- 风险低：localStorage key 名称与存量 load/save 行为未变，旧数据自然载入；导入校验拒绝一切畸形载荷，无部分写入路径；`/tack/llm` 不受影响（`tack.llm.*` 未动，e2e 不引用 `tack.models`）。
- registry 领域表（能力/功能点名称）仍为 zh/en，六语言 UI 下这些名词不随语言切换——既有设计，本轮刻意保留。
- 回滚：`git checkout 914c931 --` 上述改动文件即可，无 schema/数据迁移负担。

## 声明

未部署、未启动/停止任何服务、未触碰 `:3000`、未动 main；未 commit/push/merge/rebase；未新增依赖；未引入虚构后端能力（B12 仅为前端蓝图 + 后端登记）。
