# 方案设计

task-id：`202608130851-source-runtime-boundary`

## 最终边界

- 权威开发源码：Aranya 中的正式 Code Scalpel 仓库。
- 测试仓库语料：`/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/fixtures/seed-assets/`。
- 其他构建与运行状态：`/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/`。
- Compose 只读挂载测试语料；所有可写 bind 同样只能解析到项目 BUILD 根。

## 实施切片

1. 撤销把仓库型测试 fixture 等同开发源码的规则和配置。
2. 确认无目标容器、同文件系统和 BUILD 目标不存在后，原子移回完整 seed 目录。
3. 核验容量、文件数、37 个 Git 根、Aranya 原路径消失和 BUILD 目标存在。
4. 恢复路径单一事实源、Compose 默认值、示例和负向测试为 BUILD 直连。
5. 全局规则明确：开发源码不得进入 BUILD；明确归类的只读仓库型测试 fixture 可以进入 BUILD。

## 回滚、灰度与监控

- 回滚：本任务最终状态就是用户指定的原 BUILD 布局；若数据校验失败，停止使用并从迁移前记录
  定位，不能把测试仓库长期留在 Aranya。
- 灰度：不启动服务；先覆盖 Compose `config` 审计，后续首次部署再观察 bootstrap 日志。
- 监控：重点观察 `/app/seed-assets` 可读、宿主源只读、没有 Aranya 可写 bind，并确保这 37 个
  仓库只作为测试输入使用。
