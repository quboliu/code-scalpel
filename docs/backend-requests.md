
## 模型页（/tack/models）后端接入需求（202607050155 追加轮，前端蓝图已上线）

前端已按「模型池 + 能力标签 + 按能力默认 + 功能点绑定」做好配置蓝图（暂存 localStorage），需要后端：
1. **模型池 CRUD**：`GET/POST/PUT/DELETE /agent/model-pool`——条目字段 provider/model/base_url/api_key/caps[]（能力枚举：chat/embedding/vision/image-gen/stt/tts/tool-use/structured）；
2. **按能力默认**：`PUT /agent/model-pool/defaults`——Record<capability, entryId>；
3. **功能点绑定**：`GET/PUT /agent/feature-bindings`——Record<functionKey, {model_entry_id, params:{max_timeout,max_parallel,max_tokens,temperature,context_window,retries}}>；功能点 key 清单见前端 `tack/models/lib/registry.ts` FUNCTION_POINTS（19 个，含每个 key 的后端调用点 source 对账路径）；
4. 各调用点改造为运行时按 functionKey 解析绑定（缺省回退能力默认 → 现有全局配置），逐点接入可分批。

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
