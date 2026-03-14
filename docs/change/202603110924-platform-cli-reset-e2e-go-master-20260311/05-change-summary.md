# 202603110924-platform-cli-reset-e2e-go-master-20260311 修改说明

## 改了什么

- 对本地 docker compose 环境执行了彻底重置，包括容器、网络、命名卷
- 重新构建并启动了全部本地服务
- 用平台 CLI 完成了 go-master 压缩包的完整端到端验证
- 记录了 CLI 在重复分析场景下的一个能力缺口

## 为什么这么改

- 用户明确要求先清空本地环境，再基于干净基线验证平台 CLI 主路径
- 只有在完全重置后，才能确认迁移、管理员初始化、上传、分析、图谱和文件读取链路都真实可用

## 改动了哪些文件

- `docs/change/202603110924-platform-cli-reset-e2e-go-master-20260311/01-requirements.md`
- `docs/change/202603110924-platform-cli-reset-e2e-go-master-20260311/02-current-state.md`
- `docs/change/202603110924-platform-cli-reset-e2e-go-master-20260311/03-design.md`
- `docs/change/202603110924-platform-cli-reset-e2e-go-master-20260311/04-verification.md`
- `docs/change/202603110924-platform-cli-reset-e2e-go-master-20260311/05-change-summary.md`
- `docs/change/202603110924-platform-cli-reset-e2e-go-master-20260311/06-closure.md`

## 是否有配置变更/接口变更/数据变更

- 配置变更：无持久配置改动，仅使用独立 CLI 配置目录做测试
- 接口变更：无
- 数据变更：会清空本地环境数据

## 是否需要回滚预案

需要。

本次环境重置后无法恢复旧卷数据，只能重新部署并重新生成测试数据。

## 已知限制

- 本次没有补齐 CLI 的 `source_unchanged` force / confirm 能力
- 本次验证聚焦平台 CLI 主路径，没有覆盖 Web 上更靠后的 knowledge generation 交互
