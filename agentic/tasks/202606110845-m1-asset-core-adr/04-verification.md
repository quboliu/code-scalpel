# 部署与验证：M1 统一资产内核

## 构建与单测（合并前，worktree）

- 每切片：build + 包级测试门禁通过后独立 commit（S1–S7 共 9 个 commit，含波 2 粘合与两次迁移修复）
- 合并前：`go build ./...` + `go test ./...` 全量 49 包 ok 零失败；前端 `tsc --noEmit` 零错误 + `next build` 成功

## 部署（按用户决策：不备份，带 seed 数据原地迁移）

首次部署被 fail-closed 安全网两次正确拦截（server 拒绝启动、事务回滚、数据无损）：

1. **step03 对等断言命中**：AutoMigrate 先于 assetcore 按模型 default 预填新建 visibility 列为 'private'，回填的 `WHERE visibility IS NULL` 防重条件空转，已发布文档被留在 private。根因修复：删除 step03/04 多余防重条件（幂等由 registry 保证），并把"预填即炸停"的测试改写为"预填被治愈"断言（commit `00c6f933`）。
2. **step05 收敛断言命中**：同根因第三变体——`HasColumn` 早退把"列存在"误判为"已迁移"，跳过回填。修复：删除早退守卫，回填无条件执行（commit `5fc49bdf`）。其余 HasColumn 用途逐一核查均为合法存在性判断。

第三次部署：server healthy，七步迁移全部落账。

## 迁移结果核验（live SQL）

- `assetcore_migrations` 六步全部 applied
- 不变式全部成立：doc 公开但无发布帧 = 0；doc owner NULL = 0；四表 owner NULL = 0；范式 public 无指针 = 0
- 曾被断言拦截的文档 `a45189de` 已治愈为 public（公开集合对等恢复）

## live 冒烟（症状级）

| 检查项 | 结果 |
| --- | --- |
| Market 计数 | diagram 30 / skill 29 / doc 1 / codeset 0 / 图范式 0（后两者库内确无公开项，合法） |
| fork 实操 | 第一次成功（血缘 + "(fork)" 副本）；**第二次精确报 `fork already exists: existing fork <id>`**——幂等约束 live 验证；冒烟产物已删（204） |
| 范式状态 | 唯一图范式 private 无指针，与 Market 缺席一致 |
| 前端门禁（puppeteer，登录态） | /market、/diagram-sets、/doc-collections 三页 console error 0；Market 截图渲染正常（171 资产、tab/筛选/亮色基调完好） |

## 结论

ADR 0019 全部语义铁律在 live 环境成立；两次拦截恰好证明对等断言体系按设计工作——错误数据从未落库，修复后自愈通过。
