# 执行单：M1 统一资产内核实施（方案见 ADR 0019，本文不重复）

worktree：`../code-scalpel-m1`，分支 `refactor/m1-unified-asset-core`；每切片独立 commit；worktree 内不起任何 compose。

## 迁移工程约定（S1 建框架，后续切片各自挂步骤）

`internal/bootstrap/assetcore/` 包：`registry.go`（有序步骤注册表 + 事务执行器 + 对等断言助手），每个迁移步骤独立文件经 init() 注册（避免共享文件冲突）；server 启动迁移链尾部调用，断言失败即中止启动（fail-closed）。

## 切片与波次

| 波 | 切片 | 内容 | 主要文件足迹 | 模型 |
| --- | --- | --- | --- | --- |
| 1 | S1 | 平台账户 + owner NOT NULL 收敛 + 迁移框架与断言助手 | bootstrap/assetcore、models 四表 OwnerID 去指针、受影响编译点行为保持翻译 | opus |
| 2 | S2 | Document owner/visibility 直挂，collection 降级纯组织层 | models/document*、doccollection、doccreation、迁移步骤 | sonnet |
| 2 | S3 | DiagramSet 可见性重建：增 visibility、published_version_no→_id(uuid)、source_kind 退位 | models/diagram_set*、diagramset、market（diagram 谓词）、迁移步骤 | sonnet |
| 3 | S4 | 范式快照发布：两 template 表增 published_version_id、发布流程改快照 | models、doccreation/diagramparadigm 发布路径、迁移步骤 | sonnet |
| 3 | S5 | fork 统一：字段更名、幂等约束、CopySkill 记血缘、Routine fork 接通 | market fork 函数、agent/session.go、routine、models、迁移步骤 | sonnet |
| 4 | S6 | pkg/assets 内核（Scope/Publish/Fork）+ 全部查询谓词收敛 + 删旧谓词（含 access.VisibleScope 并入） | 新 pkg/assets + market/diagramset/doccollection/doccreation/diagramparadigm | opus |
| 4b | S7 | 前端适配：source_kind 判定移除、document visibility 直读、发布/fork 按钮字段 | web/app | sonnet |

波内并行依据 = 文件足迹不相交（S3 独占 market，S5 仅动 market fork 函数且在 S3 之后的波）。

## 验证门禁

- 每切片：`go build ./...` + 相关包测试；迁移步骤须自带幂等测试（跑两遍结果一致）。
- 合并前：全量 `go test ./...` + 前端 tsc/build。
- 部署前：`pg_dump` 备份主库（命令落 commands.md）。
- 部署后症状级：启动日志迁移断言全过；Market 各 tab 计数与迁移前一致；资产模块列表/发布/fork 实操；Cody/@ 引用候选正常；frontend-verify 门禁。
