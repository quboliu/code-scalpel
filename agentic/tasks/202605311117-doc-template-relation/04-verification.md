# 04 部署与验证

Task ID: 202605311117-doc-template-relation

> 按切片 S-1..S-9 增量记录。每片含：实施者、改动、构建/测试、组长 review 结论。

## S-1 DB + 模型加列（写作范式存储 + 绑定字段）

- **实施**: codex（fast + gpt-5.5 + xhigh）；**review**: Claude（组长）。
- **改动**（实际 git diff 核对）：
  - `internal/models/doc_creation.go` · `DocumentTemplateVersion`：新增 `SchemaVersion int`（`gorm:"not null;default:0"`，旧行落 0 = 兼容哨兵）、`ParadigmJSON string`（`gorm:"type:jsonb;not null;default:'{}'"`）。
  - `internal/models/document.go` · `Document`：新增 `BoundTemplateVersionID *uuid.UUID`（`gorm:"type:uuid;index"`，可空 0..1）。
  - `cmd/server/main.go`：确认 `Document`/`DocumentTemplate`/`DocumentTemplateVersion` 均在 AutoMigrate 列表（line 141-143），GORM 自动加列，无需手写 migration。
- **构建验证**：
  - codex 沙盒内 `GOCACHE=/tmp/codex-gocache go build ./...` exit 0。
  - **组长独立复验**：`PATH=/usr/local/go/bin:$PATH go build ./...` → `BUILD_EXIT=0`（未盲信 codex）。
- **组长 review 结论**：
  - 字段/tag/default/json 名全部符合 03-design §6.2；两对易混字段（`schema_version`≠`version_no`、`bound`≠`revision` 历史）注释清晰。
  - 纠正：codex 擅自另起 task 目录 `202605311129-...-s1`，违反 task-id 一致性——已删除，S-1 归入本任务切片。
  - **PASS**。未做 API/前端/seed/校验器（属 S-2+），符合切片边界。
- **遗留**：DB 真实迁移（AutoMigrate 加列）与 endpoint 冒烟待后续切片在 deployed 环境验证（遵守"真实数据非模拟"纪律）。

## S-2 ParadigmDoc typed struct + 校验 + 归一化器

- **实施**: codex（fast + gpt-5.5 + xhigh）；**review**: Claude。
- **改动**：新建 `pkg/paradigm/`（types.go / json.go / normalize.go / validate.go / paradigm_test.go，约 1100 行）。
  - `ParadigmDoc` 及各子结构按 03-design §6.2 schema_version=1 形状；每层带 `Extensions ExtensionFields(map[string]json.RawMessage)` 做**未知字段保留**；私有 `*Set` 标志区分"字段缺失"vs"显式零值"。
  - `Normalize(schemaVersion, paradigmJSON, bodyMarkdown)`：v0→markdown ATX 标题投影为 outline；v1→解析+填默认；**未知版本 fail-closed 报错**。
  - `Validate`：错误含字段路径。
  - 自定义 Marshal/Unmarshal（`type alias` 防递归；known 字段覆盖、unknown 保留）。
- **构建/测试**：
  - 组长**独立复验**：`go test ./pkg/paradigm/... -v` → 5/5 PASS；`go vet` 干净；`go build ./...` exit 0。
- **组长 review 结论**（读 types.go/json.go/normalize.go 核对，非仅看测试绿）：
  - 未知字段 round-trip 逻辑正确（decode 收集 known set 外的 key；marshal 先铺 extensions 再 known 覆盖）。
  - 未来 schema 版本 fail-closed 是对 agent 契约更安全的选择。
  - markdown 标题解析正确跳过代码围栏、处理 ATX 边界。
  - **PASS**。未接 API/前端（属 S-3+），符合切片边界；codex 本次未乱建 task 目录。
- **遗留**：归一化器尚未被 API 调用（S-3 接入）。
