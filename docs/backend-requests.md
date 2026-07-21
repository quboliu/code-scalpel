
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
