# 05 交付总结：图范式 Slice 2 后端（DiagramTemplate 模型 + 蒸馏）

## 任务信息

- **任务 ID**：202606021000-diagram-paradigm-s2
- **任务级别**：P（新数据库表 + 公共接口）
- **分支**：`feat/diagram-paradigm-s2`
- **实施者**：Claude Sonnet 4.6（子代理）

---

## 变更说明

### 新增文件

| 文件 | 说明 |
|------|------|
| `internal/models/diagram_template.go` | `DiagramTemplate` + `DiagramTemplateVersion` 模型，独立于 `DocumentTemplate` |
| `pkg/api/diagramparadigm/service.go` | CRUD 服务（List/Get/Create/CreateVersion/SetDefault/Archive） |
| `pkg/api/diagramparadigm/distill.go` | 蒸馏逻辑（同引擎强校验 + LLM 调用 + stub fallback） |
| `pkg/api/diagramparadigm/dto.go` | 请求/响应 DTO + 工具函数 |
| `pkg/api/diagramparadigm/handler.go` | Gin 路由注册 + HTTP 错误映射 |
| `pkg/api/diagramparadigm/service_test.go` | 8 项单测（SQLite 内存，同引擎校验 + CRUD 生命周期） |

### 修改文件

| 文件 | 变更 |
|------|------|
| `cmd/server/main.go` | AutoMigrate 加入 `DiagramTemplate` + `DiagramTemplateVersion` |
| `pkg/api/router.go` | 注入 `diagramParadigmService`、注册路由 |
| `web/app/src/lib/api.ts` | 图范式类型定义 + `api.diagramParadigms.*` 方法 |

---

## 关键决策

1. **engine 必填**：`DiagramTemplate.Engine` 字段 `not null`，`CreateParadigmRequest.Engine` binding `required`。
2. **同引擎强校验**：`distill` 逐图对比 `d.Engine != targetEngine`，不一致立即 `ErrEngineMismatch`（400）。防止跨引擎漂移（ADR 0014 §一.2/§一.4）。
3. **独立模型**：不复用 `DocumentTemplate` 表（引擎+视觉维度与文档行文方法论正交，ADR 0014 §一.5）。
4. **stub fallback**：无 LLM 时 `distill` 产出最小合规 stub markdown，CI 测试不依赖外部 LLM。
5. **能力边界注入**：蒸馏 system prompt 从 `skills` 表读取该引擎的 engine skill prompt 作为边界依据（ADR 0014 §一.7），未 seed 时回落内置 prompt。
6. **私有范式隔离**：他人私有范式查询返回 404（信息不泄漏，与 doccreation paradigm 一致）。

---

## 范式端点

```
GET    /api/v1/diagram-paradigms
POST   /api/v1/diagram-paradigms
GET    /api/v1/diagram-paradigms/:id
GET    /api/v1/diagram-paradigms/:id/versions
POST   /api/v1/diagram-paradigms/:id/versions
POST   /api/v1/diagram-paradigms/:id/default-version
POST   /api/v1/diagram-paradigms/:id/archive
POST   /api/v1/diagram-paradigms/distill
```

---

## 验证结果

| 验证项 | 结论 |
|--------|------|
| `go build ./...` | 零错误通过 |
| `go test ./pkg/api/diagramparadigm/... -v` | 8/8 PASS |
| `npx tsc --noEmit` | 零错误通过 |

---

## TODO（留后续切片）

- `S2b`：管理 UI（图范式卡片、版本编辑器、蒸馏对话）
- `S3`：`DiagramSet.bound_diagram_template_version_id`（引擎一致性拦截）+ Draw agent 消费
- `S4`：Market + fork（跨引擎重锚）

---

## 闭环结论

已完成。三项验证全绿，engine 必填 + distill 同引擎强校验为硬约束并有单测覆盖。UI/绑定/消费留 TODO 标记。
