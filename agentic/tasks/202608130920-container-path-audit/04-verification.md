# 验证记录

task-id：`202608130920-container-path-audit`

## 静态与单元验证

| 验证项 | 结果 |
| --- | --- |
| 修改过的 Shell 脚本执行 `bash -n` | 通过 |
| `git diff --check` | 通过 |
| `go test ./internal/config`，Go cache、module cache 与 tmp 全部显式指向项目 BUILD | 通过 |
| `make -n docker-up docker-up-all docker-down docker-logs docker-build` | 五个目标全部经仓库根 `scripts/compose.sh` |
| 正式 README、frontend README、HA 与 production 操作文档入口扫描 | 不再提供会绕过 wrapper 的创建/构建命令 |

## 部署路径验证

- `scripts/test-deployment-paths.sh` 通过。负向用例确认会拒绝：错误 BUILD 根、其它项目 BUILD
  根、Aranya 可写 bind、非 allowlist 的 Aranya 只读 secret bind、Docker named volume、BUILD 外
  绝对路径、指回 Aranya 的 `CS_API_KEY_FILE`、软链接逃逸，以及缺失 seed 的静默目录创建。
- 受控目录创建探针仅在
  `/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/runtime/.deployment-path-test/` 生成八类临时目录，
  断言后全部清理；Aranya 未产生探针实体或软链接。
- `scripts/check-deployment-paths.sh` 覆盖 main、cody-verify、csui、doctmpl-verify、drawv3-smoke、
  perf、studio-verify、test-deps、test-full、ha、prod、frontend-cache、spike、edge、frontend 共
  15 组有效拓扑，15/15 通过，每组 `volumes=0`。
- 四套验证 Compose 的五处 `.api_key` bind 均默认展开为
  `/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/secrets/.api_key`，并保持容器内只读。

## 宿主机现状验证

- 项目 BUILD 的 `secrets/` 目录存在，权限为 `0700`，owner 为 `muxunting:muxunting`；真实
  `.api_key` 文件当前不存在，整改没有创建或读取凭证。
- Code Scalpel 仓库内没有 `backend/.api_key`、运行数据目录或指向 BUILD 的软链接。
- Docker inspect 与标签检查未发现 Code Scalpel 容器或项目 named volume。
- 删除前逐个确认 10 个 `code-scalpel-*` 镜像均无容器引用；随后按精确 image ID 删除。删除后
  Code Scalpel 容器、`code-scalpel-*` 镜像 tag 与项目 named volume 均为零。
- 没有启动、重建或重启任何容器，没有修改 BUILD 中 PostgreSQL、Neo4j、MinIO、Redis、
  Prometheus、Grafana、fixture 或备份内容。

## 运行时后验

本轮刻意不启动容器，因此没有伪称完成 live mount 验证。下次实际部署必须先跑静态矩阵，再通过
wrapper 启动，最后执行 `scripts/check-deployment-paths.sh --live`；该命令会从 Docker inspect
检查真实 bind 的读写属性、精确 allowlist 和 volume 数量。

## 工作台级检查

`/home/muxunting/WorkSpace/Aranya/tools/workspace-doctor.sh` 中所有 Code Scalpel 项目项均通过，
包括 fixture 边界、Aranya→BUILD 软链接与容器可写 bind 检查。doctor 整体仍返回 1，因为任务
范围外的 mindcache 实体目录
`20-职业/40-笔试算法手撕/05-场景题专题_题集/interview-rust/target/` 约占 1.6 GiB，并有
10,125 个当前 Git 跟踪条目。该项不是 Code Scalpel 容器路径缺口，本轮仅只读取证，没有删除、
移动或改写 mindcache 历史。
