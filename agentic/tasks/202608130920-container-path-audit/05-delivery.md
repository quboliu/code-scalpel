# Code Scalpel 容器路径整改交付

task-id：`202608130920-container-path-audit`

## 需求分析摘要

目标不是只把当前数据搬到 BUILD，而是把所有正式入口、默认值和后续 Agent 规则收口为同一条
硬边界：Aranya 只保存权威源码、Compose 与版本化配置；容器 secret、数据库、监控数据、缓存、
测试语料和其它可变状态只进入 `/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/`。

## 现状分析摘要

整改前，主要持久数据已经在 BUILD，但五处验证栈 secret bind 仍默认指向 `backend/.api_key`；
Makefile、perf 脚本与数份操作文档还能绕过路径 wrapper；wrapper 没有拒绝 named volume，也没有
限制 Aranya 只读 bind 的精确用途；统一检查还会误报正确的绝对 BUILD 路径。Docker 中没有项目
容器或 named volume，但残留 10 个无容器引用的旧 `code-scalpel-*` 镜像。

## 设计方案摘要

- 以 `scripts/deployment-paths.sh` 作为路径单一事实源，固定 Code Scalpel BUILD 根。
- 以 `scripts/compose.sh` 作为所有 Compose 操作的唯一正式入口，解析最终 JSON 后 fail-closed。
- BUILD bind 可按用途读写；Aranya 只允许精确列出的版本化源码/config 且必须只读；Docker
  named volume 一律拒绝，一次性状态使用 tmpfs。
- secret 只允许位于项目 BUILD 的 `secrets/`；不为缺失凭证创建空文件。
- 规则写入项目 `AGENTS.md` 与工程文档，并用静态矩阵和负向 fixture 防止后续回归。

## 实施内容

1. 五处 API key bind 的默认宿主路径改为项目 BUILD `secrets/.api_key`，容器统一显式读取
   `/app/.api_key`；Go 配置移除隐式仓库 `.api_key` 默认值并增加单元测试。
2. wrapper 新增 Aranya read-only 精确 allowlist、named-volume 零容忍、bind
   `create_host_path: false`、路径越界与软链接逃逸检查。
3. backend Makefile、perf 脚本、正式 README、frontend README、HA 与 production 操作文档统一
   改走 `scripts/compose.sh`；静态检查会阻止这些入口重新出现直接创建/构建命令。
4. 修复统一路径检查对固定 BUILD 绝对路径的误报，并扩充 secret、named volume、只读伪装、
   软链接和缺失 fixture 的负向回归。
5. 创建 BUILD `secrets/` 边界目录，权限 `0700`；没有创建真实 `.api_key`。
6. 确认无容器引用后，按精确 ID 删除 10 个过时 `code-scalpel-*` 镜像；没有执行全局 prune。

## 验证结果

- Shell 语法、`git diff --check`、Go config 单元测试全部通过。
- 路径负向与受控创建测试通过；15/15 Compose 拓扑静态硬门通过，全部 `volumes=0`。
- Makefile dry-run 的五个 Docker 目标全部调用 wrapper。
- Aranya 内没有 Code Scalpel 运行数据、`backend/.api_key` 或 Aranya→BUILD 软链接。
- 当前 Docker 中 Code Scalpel 容器、项目 named volume 与 `code-scalpel-*` 镜像 tag 都为零。
- 本轮没有启动容器，也没有改动 BUILD 中的持久数据或 fixture。
- 工作台 doctor 的 Code Scalpel 检查全部通过；doctor 整体仍因范围外的 mindcache
  `interview-rust/target/` 实体目录返回 1，该项未被本任务改动。

## 交付总结与闭环结论

Code Scalpel 的容器路径整改已经闭环：配置默认值、正式入口、Agent 长期规则、静态门禁与负向
测试现在共同保证“源码/config 在 Aranya，可变状态在 BUILD”。合法的 Aranya 绑定只剩版本化源码
或配置，并且全部只读；PG、Prometheus、Grafana、Neo4j、MinIO、Redis、memories、secret 与测试
fixture 都不能回落到 Aranya。下次真正部署时必须先运行静态矩阵，经 wrapper 启动，再用
`scripts/check-deployment-paths.sh --live` 对实际容器 mount 做后验验收。
