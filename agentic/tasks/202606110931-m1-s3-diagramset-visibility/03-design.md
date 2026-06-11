# 03 方案设计

## 文档信息

- Task ID: 202606110931-m1-s3-diagramset-visibility
- 需求标题: M1 S3 DiagramSet 可见性重建
- 日期: 2026-06-11
- 负责人: Codex

## 1. 设计目标

- DiagramSet 公开性统一为 `visibility='public'`。
- 版本化发布统一为 `published_version_id` 指向冻结帧。
- `source_kind` 退位为来源标记，不参与公开性判定。
- 迁移过程 fail-closed，并用对等断言保证行为保持。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保留 `published_version_no`，新增字段后双写 | 迁移风险较低 | 违反「无兼容垫片」，旧语义继续残留 | 否 |
| B | 一次迁移到 `visibility` + `published_version_id`，删除旧列 | 目标形态清晰，grep 可验证旧语义清零 | 需要一次性修完所有调用点 | 是 |

## 3. 最终方案

### 3.1 方案说明

- 新增 assetcore step04，Order=4，独立文件 `init()` 注册。
- step04 在事务内执行：
  - 迁移前记录 `diagram_sets` 行数、旧公开 id 集合、旧发布号非空数量。
  - 添加 `visibility` 与 `published_version_id` 列。
  - `visibility` 回填为旧公开谓词命中则 `public`，否则 `private`。
  - `published_version_id` 通过 `diagram_set_versions` 的 `(diagram_set_id, version_no)` 回填。
  - 删除 `published_version_no`，再把 `visibility` 设为 NOT NULL。
  - 断言行数不变、旧公开集合等于新公开集合、发布指针非空数量等于迁移前发布号非空数量。
- 模型字段替换为 `Visibility string` 与 `PublishedVersionID *uuid.UUID`。
- 服务层使用 `visibility='public'` 表达公开，用 `published_version_id IS NULL/IS NOT NULL` 表达发布状态，用 uuid 查发布版本。

### 3.2 选择理由

- 符合 ADR 0019 第三章语义铁律与第四章迁移步骤 4。
- 对等断言能覆盖最关键的行为保持：公开集合不变与发布帧不丢。
- 删除旧列后，编译和 grep 能强制暴露漏改调用点。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | step04 迁移与测试 | AFK | S1 | 4 | assetcore sqlite 回填/断言测试 |
| S-2 | 模型与 DTO 收敛 | AFK | S-1 | 3 | go build + grep |
| S-3 | DiagramSet 服务谓词收敛 | AFK | S-2 | 1,2,3 | diagramset 包测试 |
| S-4 | Market diagram 谓词收敛 | AFK | S-2 | 1 | market 包测试 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 数据库 | `diagram_sets` 新增 `visibility`、`published_version_id`，删除 `published_version_no` | 启动期迁移 |
| 模型 | DiagramSet 字段替换 | source_kind 注释改为纯来源标记 |
| 服务 | 公开/发布/撤回/fork/版本/快照回填谓词替换 | 不再用 source_kind 判公开 |
| 接口 | DTO 输出新字段 | `published_version_no` 不再输出 |
| 测试 | 修复旧字段断言，新增迁移测试 | 禁止 skip / 删测试 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: DiagramSet 响应 DTO。
- 请求: 发布请求仍保留 `expected_version_no`，用于并发版本校验。
- 响应: 新增/保留 `visibility`、`published_version_id`；删除 `published_version_no`。
- 兼容性: 无用户包袱，不保留旧字段兼容。

### 6.2 数据结构变更

- `visibility varchar(16) NOT NULL`，取值 `private` / `public`。
- `published_version_id uuid NULL`，指向 `diagram_set_versions.id`。
- `source_kind` 保留为 `builtin` / `user` / `ai_generated` 来源标记。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 不兼容旧 `published_version_no`。
- 前端兼容: 前端若读旧字段需后续 S7 适配。
- 数据兼容: 迁移通过旧字段完整回填新字段后删除旧列。
- 部署兼容: 启动期迁移失败即拒绝启动。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 旧发布号找不到版本行 | 已发布图集发布指针缺失 | 指针数量断言失败即回滚 | 启动迁移错误 |
| 服务漏改旧谓词 | 可见性行为漂移 | 编译、测试、grep 双重验证 | Market / DiagramSet 返回计数 |
| builtin 只读与公开语义混淆 | 误允许编辑 builtin 或误隐藏 builtin | 只保留 source_kind 用于只读和来源过滤，不用于公开 | 写操作错误率 |

## 9. 回滚方案

### 9.1 回滚条件

- step04 迁移断言失败。
- DiagramSet / Market 公开集合验证不符合预期。
- 发布、撤回或版本读取出现数据错误。

### 9.2 回滚步骤

1. 停止新版本服务。
2. 使用上线前数据库备份恢复，或反向补回 `published_version_no` 后回退二进制。
3. 重新运行旧版本验证 Market 与 DiagramSet 列表计数。

### 9.3 回滚影响

- 若迁移已提交，直接回退二进制不可读新 schema；必须先恢复旧 schema 或数据库备份。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`

### 10.2 测试验证

- `go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramset/... ./pkg/api/market/...`

### 10.3 冒烟验证

- grep 确认 `published_version_no` / `PublishedVersionNo` 零命中。
- grep 确认 diagramset / market 内没有 `source_kind` 参与公开性谓词。

### 10.4 监控观察点

- 启动迁移日志与错误。
- Market diagram 资产数量。
- DiagramSet publish / unpublish / fork 成功率。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 严格限于用户指定足迹。
- 需补充事项: 实施完成后把改动清单、谓词对照、验证摘要与风险写入 `/tmp/m1-s3-report.md`。
