# 03 方案设计

## 目标

- 系统 `doc` namespace skill 被复制后，副本必须保留 `namespace = doc`。
- 系统内置 skill 继续保持 readonly，不能通过 update API/store 直接修改。
- 通过后端单元测试固定这两个治理语义，避免后续重构回退。

## 候选方案

### 方案 A：只在 API handler 层补 namespace

- 做法：在 `CopySkillHandler` 里读取 source namespace 并写入副本。
- 优点：改动看似靠近 HTTP 入口。
- 缺点：`CopySkill` 仍然存在错误默认行为，其他调用路径仍可能复制出错误 namespace。

### 方案 B：在 `SessionStore.CopySkill` 里继承 namespace

- 做法：copy 前从 source 取 `Namespace`；为空时按模型默认回退到 `code`；创建副本时显式设置 `Namespace`。
- 优点：修复落在领域行为源头，所有调用路径一致受益。
- 缺点：需要补 store 层测试。

## 最终方案

采用方案 B。

## 变更点

- `pkg/agent/session.go`
  - `CopySkill` 增加 namespace 派生逻辑。
  - 创建副本时显式写入 `Namespace`。
- `pkg/agent/session_skill_governance_test.go`
  - 新增 `TestCopySkillInheritsDocumentNamespace`：验证系统 doc skill 复制后仍是 doc namespace、private visibility、custom category，并归属复制用户。
  - 新增 `TestUpdateSkillRejectsSystemVisibility`：验证 system skill 不能直接 update，且名称与 namespace 不会被改写。

## 接口与兼容性

- HTTP API 无变更。
- 数据库结构无变更。
- 对现有 code namespace skill 行为兼容：原 namespace 为空时回退到 `code`，与模型默认一致。

## 验证方案

- 运行 `gofmt` 格式化变更文件。
- 运行 `go test ./pkg/agent`，覆盖 copy namespace 和 readonly 回归。
