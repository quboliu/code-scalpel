# 整改前现状

task-id：`202608130920-container-path-audit`

## 已正确的路径

- 主栈 PostgreSQL、Neo4j、MinIO、Redis、Prometheus、Grafana 与 server memories 默认写入
  `BUILD/projs/code-scalpel/runtime/main/`。
- HA 与持久化验证栈分别使用 `runtime/ha`、`runtime/cody`、`runtime/csui`、
  `runtime/doctmpl`、`runtime/drawv3`、`runtime/studio`。
- 测试语料只读绑定 `fixtures/seed-assets`；Joern cache 使用 `cache/joern`。
- test/perf 的一次性数据使用 tmpfs；当前无 Code Scalpel 容器或项目 named volume。

## 缺口

1. `cody-verify`、`csui`、`doctmpl-verify`、`studio-verify` 共五处默认从
   `backend/.api_key` 只读绑定 secret；`CS_API_KEY_FILE` 也被错误归类为 workspace 源码路径。
2. `backend/Makefile` 五个 Docker 目标和 perf 栈脚本直接调用 `docker compose`。
3. 直接 Compose 调用接受任意 `CS_DATA_DIR`。配置探针已证明其可以展开成 Aranya 内的
   PostgreSQL、Prometheus 和 Grafana bind；wrapper 对同一输入会正确拒绝。
4. wrapper 只检查 bind，没有显式拒绝 Docker named volume；对 Aranya 只读 bind 也缺少精确
   allowlist。
5. 统一检查脚本用 `/home/[^/]+/` 搜索硬编码，因而把正确的固定 BUILD 根也判错并提前退出。

## 现有数据与迁移条件

- `backend/.api_key` 当前不存在，因此本轮没有 secret 内容可迁移，也不会创建占位 secret。
- BUILD 主栈八类持久目录均已存在；本轮不改目录内容或 owner/mode。
- 工作树包含前序 BUILD 迁移及其他用户改动；整改只编辑本任务明确列出的路径，不回滚或格式化
  其他文件。
