
## 模型页（/tack/models）后端接入需求（202607050155 追加轮，前端蓝图已上线；202607192147 T6-E 增补）

前端已按「模型池 + 能力标签 + 按能力默认 + 功能点绑定」做好配置蓝图（暂存 localStorage），需要后端：
1. **模型池 CRUD**：`GET/POST/PUT/DELETE /agent/model-pool`——条目字段 provider/model/base_url/api_key/caps[]（能力枚举：chat/embedding/vision/image-gen/stt/tts/tool-use/structured）；
2. **按能力默认**：`PUT /agent/model-pool/defaults`——Record<capability, entryId>；
3. **功能点绑定**：`GET/PUT /agent/feature-bindings`——Record<functionKey, {model_entry_id, params:{max_timeout,max_parallel,max_tokens,temperature,context_window,retries}}>；功能点 key 清单见前端 `tack/models/lib/registry.ts` FUNCTION_POINTS（19 个，含每个 key 的后端调用点 source 对账路径）；
4. 各调用点改造为运行时按 functionKey 解析绑定（缺省回退能力默认 → 现有全局配置），逐点接入可分批。

T6-E 增补（版本化导入导出已在前端落地，B12 云端持久化待后端排期）：
5. **导入导出/幂等迁移**：前端 v1 导出 schema 为 `{schema:"cs-models-blueprint", version:1, exportedAt, localPool[], capDefaults{}, bindings{}}`（见 `tack/models/lib/registry.ts` buildExport/parseImport）。后端接入时需提供一次性幂等迁移端点（如 `POST /agent/model-pool/import`），接受同一 v1 载荷整体导入；重复提交同版本快照不得产生重复条目（建议按客户端 entry id 幂等）。
6. **冲突/版本字段**：模型池条目、按能力默认、功能点绑定三类资源均需携带 `updated_at`（或 etag/版本号），便于多标签页/多设备写入时做 last-write-wins 之外的冲突检测；`GET` 响应应包含该字段，`PUT` 支持 `If-Unmodified-Since` 式乐观并发。
7. **引用一致性**：删除模型池条目时，后端必须同步清理 `defaults` 与 `feature-bindings` 中指向该条目的引用（或拒绝并返回 409 冲突清单），与前端 `removeEntryEverywhere` 语义对齐，避免悬挂 modelId。
8. **能力校验**：写入 defaults/bindings 时校验 entry 是否具备对应 capability / 功能点所需能力全集，非法引用返回 422 并指明字段。

## Space×Studio 统一（202607050629）追加
- doc-creation / draw-agent 需要 space 文件入口（现硬绑 document/diagram_set id），
  让 Studio 在项目空间 scope 下也能走 AI 创作链路。

## Commercial e2e ground truth（202607080100）追加

TODO-004 前端已新增 `e2e/commercial-smoke.spec.ts`，其中 Market fork/reference affordance 的严格验证依赖真实 `diagram_paradigm` Market asset。

当前真实 endpoint `GET /api/v1/market/assets?type=diagram_paradigm` 返回空数据；但后端 `pkg/api/market/service_test.go` 的 Market 测试期望该类型上架（2 个 public + 1 个 system）。这导致：

1. 默认 commercial e2e 会记录 `fixture-gap` 并通过，避免阻塞 Market/Studio/legacy alias 的基础骨架；
2. 设置 `E2E_REQUIRE_MARKET_REFERENCE=1` 后会 fail closed，证明当前部署缺少 reference ground truth；
3. 后端需要补一个幂等 seed 或 demo fixture，使至少一个 public/system `diagram_paradigm` 具备 `published_version_id`、`default_version_id` 和 active version，供 Market reference/borrow 路径做真实验证。

建议后端触达：

- `internal/bootstrap/*`：新增或扩展系统图范式 seed；
- `internal/models/diagram_template.go`：沿用 `public + owner_id` 平台资产语义；
- `pkg/api/market/service_test.go`：保留 `type=diagram_paradigm` 行为期望；
- 部署后用 `E2E_REQUIRE_MARKET_REFERENCE=1` 复跑 `e2e/commercial-smoke.spec.ts -g diagram_paradigm`。

## B3 · Generation Run 关联产物服务端过滤（202607192147 T7-C 登记）

`GET /projects/{id}/artifacts` 目前只接受 `page` / `page_size`，响应为 `{ artifacts, total, page, page_size }`，没有按生成运行过滤的参数。Run Detail 页（`/codesets/[id]/runs/[runId]`）需要"本次运行关联的全部产物"，前端 v1 只能翻页拉全项目产物后在客户端按 `generation_run_id === run.id` 过滤——这只是过渡方案：项目产物量增长后，每次打开运行详情都要拉全量列表，浪费带宽且分页抖动期可能漏匹配。

请后端为 `GET /projects/{id}/artifacts` 增加可选查询参数：

- `generation_run_id`（string，可选）：传入时只返回 `generation_run_id` 等于该值的产物。

语义要求：

- 分页／`total` 语义不变：`total` 指过滤后的匹配总数，`page` / `page_size` 在过滤结果上生效；不传该参数时行为与现状完全一致。
- 与现有排序保持一致（当前默认排序不变），前端按首页第一条作为"最新产物"入口。

后端落地后，前端切换方式：Run Detail 页的 `listAllProjectArtifacts` 翻页拉全 helper 替换为 `api.artifacts.list(projectId, { page: 1, page_size: 20, generation_run_id: runId })`（API client 同步加可选参数），删除客户端过滤与"已扫描全量产物"完整性口径文案，UI 其余部分不动。

## B4 · Paradigms 列表服务端搜索与分页（202607192147 T8-I 登记）

`GET /paradigms` 目前只接受 `target_kind` / `origin` 两个过滤参数，响应为 `{ paradigms, total }`，没有搜索与分页参数。范式货架页（`/paradigms`）前端 v1 只能全量拉取后在客户端做标题/摘要搜索（300ms 防抖）与三种排序；且每张卡片的当前版本号/绑定数还要分别追加 `GET /paradigms/{id}/versions` 与 `GET /paradigms/{id}/links`（N+1，前端已改为有界并发、逐卡渐进水合来缓解首屏阻塞）。范式量增长后，全量拉取 + N+1 会成为明确的带宽与延迟瓶颈。

请后端为 `GET /paradigms` 增加可选查询参数：

- `q`（string，可选）：按 `title` / `summary` 做大小写不敏感的包含匹配；与 `target_kind` / `origin` 组合为 AND 语义。
- `page`（number，可选，默认 1）、`page_size`（number，可选，给出默认值与上限，如默认 20、上限 100）。

语义要求：

- `total` 指应用全部过滤条件（含 `q`）后的匹配总数；`page` / `page_size` 在过滤后的结果集上生效；不传新参数时行为与现状完全一致（向后兼容，前端 v1 客户端过滤路径可平滑切换）。
- 排序语义需明确：默认排序（建议 `updated_at` 降序）应文档化，并说明同值 tie-break；如同时提供 `sort` 参数，请枚举可选值（前端现有 `updated` / `title` / `links` 三种）。
- 若可行，列表项内联 `link_count` 与 `current_version_no`（或等效聚合字段），消除每卡两次追加请求的 N+1。

后端落地后，前端切换方式：货架页 queryFn 改为 `api.paradigms.list({ target_kind, origin, q, page, page_size })`（API client 同步补可选参数），删除客户端搜索防抖过滤与逐卡元数据水合，搜索/排序/分页 UI 保持不变。

## B7 · Agent 会话按 ID 查询（202607192147 T9-C 登记）

`/tasks/agent?session=<id>` 的前端 v1 只会在已加载的 `recent` 列表中定位并高亮会话；若该会话不在最近窗口，页面会明确提示而不会伪造数据。这不支持可分享的稳定深链或历史会话直接打开。

请后端新增按 ID 查询 Agent 会话的端点，例如：

- `GET /agent/sessions/{id}`：返回与 observability `recent` 条目至少同等的会话字段（id、项目、类型/策略、状态、步数、时长、工具调用、token、创建时间），并明确当前用户的鉴权与不存在时的 404 语义。

语义要求：

- 只能返回当前 JWT 用户有权读取的会话；无权访问与不存在均不得泄露其它用户元数据。
- 返回的状态、时长、token 口径须与 `GET /observability/agent` 的 recent sessions 一致，避免详情页与监控页互相矛盾。
- 前端接入 v2 时：保留最近列表内的即时定位；未命中时才请求该端点，成功后以单条详情呈现，404/无权时继续使用当前诚实提示，不把失败伪装成空会话。

## B2 · Observability 服务 canonical URL（202607192147 T9-G 登记）

`GET /observability` 当前服务与快捷链接仅给出 `port` / `path`。前端 v1 因而只能用当前浏览器 host 拼接地址，并且已经明确标注为「推断地址」；它不应被当成真实、可跨环境使用的服务入口。

请在以下两类返回项补充可选的 canonical URL：

- `services[]`：`url?: string`
- `links[]`：`url?: string`

语义要求：

- 值必须是后端配置并确认可访问的绝对 `http://` 或 `https://` URL，可包含端口、路径、查询参数；不应返回内部主机名、相对路径、`javascript:` / `data:` 等非 HTTP(S) 值。
- 有合法 `url` 时它优先于现有 `port` / `path`；前端将直接使用该 canonical URL。
- 不提供字段表示「尚无 canonical URL」，前端才保留 host+port 的推断 fallback，并清楚标示其推断性质。
- 若后端显式下发空字符串或非法 URL，前端会显示「链接不可用」且**不会**静默回退到端口拼接；这样配置错误可被观察到而不会伪装成可用入口。
- 不传该字段时现有响应与前端 v1 行为保持兼容。
