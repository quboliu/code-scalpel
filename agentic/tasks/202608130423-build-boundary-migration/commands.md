# 命令与工具记录

task-id：`202608130423-build-boundary-migration`

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | 读取 Aranya、projs、codestudy、Code Scalpel 与 backend 的 AGENTS/CONTEXT/README | 确认工作台、Git、隐私、部署和命令审计边界 | 成功 |
| 2 | `git status --short --branch`（Aranya 根、Code Scalpel 及候选项目） | 识别并保护用户既有修改和未跟踪任务目录 | 成功；未覆盖现有改动 |
| 3 | 定向 `rg`、`find`、`du`、`readlink` 与 `realpath` | 盘点 projs/codestudy 生成物、大小、软链接和真实边界 | 成功；未跟随 shared 外部边界 |
| 4 | `docker compose ls`、`docker ps/inspect/images/network/volume` 的只读查询 | 建立 Code Scalpel 容器、镜像、网络与 bind mount 清单 | 成功；确认 24 个目标容器、无项目 named volume |
| 5 | `ps`、`ss` 与 PID 定向核验 | 确认 codestudy PostgreSQL runtime 没有活进程 | 成功；旧 pid file 不对应活进程 |
| 6 | 读取部署路径脚本、Compose、运维脚本、ignore 与现行部署文档 | 定位所有仍写入 Aranya 的默认路径 | 成功 |
| 7 | `apply_patch`（Aranya/BUILD 治理文件） | 新增 BUILD README/AGENTS 并更新全局、根、projs、codestudy 路由 | 成功 |
| 8 | `date`、任务路径检查与 Code Scalpel `git status` | 固定 task-id 并再次确认写入边界 | 成功 |
| 9 | `apply_patch`（本任务文档） | 落盘需求、现状、设计、风险、回滚与命令记录 | 成功 |
| 10 | `apply_patch`（路径库、Compose、运维脚本、示例与现行文档） | 将可变状态默认值迁到固定 BUILD 项目根，并把源码 bind 限定为只读 | 成功 |
| 11 | `docker compose ... down`（project `code-scalpel`、`frontend`、`dev`，未使用 `-v`） | 精确停止并删除 24 个 Code Scalpel 容器及当前栈网络 | 成功；其他项目容器未受影响 |
| 12 | 普通用户 `mv` root-owned runtime | 迁移正式数据 | 失败且未产生部分迁移；权限核验后改用精确临时容器 |
| 13 | `docker run --rm` 挂载 `/home/muxunting/WorkSpace` 并执行单一路径 `mv` | 在保留 owner/mode 的前提下原子迁移 root-owned 正式数据 | 成功；临时容器已自动删除 |
| 14 | 同盘 `mv`、`mkdir`、`ln -s` | 迁移 seed assets、依赖、构建、缓存、备份和测试结果，建立兼容入口 | 成功 |
| 15 | 迁移前后 `du`、文件数、owner/mode、`readlink -f` 核验 | 检查数据完整性和链接边界 | 通过；正式数据 2,798 个文件，seed assets 505,610 个文件 |
| 16 | `scripts/test-deployment-paths.sh` | 验证固定 BUILD 根、项目隔离、可写 workspace bind、越界与软链接逃逸均会被拒绝 | 通过 |
| 17 | `bash -n`、`git diff --check` | 检查 Shell 语法和补丁空白错误 | 通过 |
| 18 | 多组 `docker compose config` 与宿主机路径审计 | 覆盖主栈 profiles、HA、前端、测试、性能、模板、Studio、Cody、spike 等配置 | 通过 |
| 19 | 单独解析 `test-stack`、无 profile 解析 HA | 识别 Compose overlay/profile 前提 | 按预期失败；改用真实调用组合后通过 |
| 20 | HA 审计后的 `apply_patch` | 将 CLI 源码 bind 补为只读，消除最后一个可写 Aranya mount | 成功；复审通过 |
| 21 | `docker image rm`（5 个精确 tag）与 `docker network rm`（2 个精确旧网络） | 清理确认过时且未引用的 Code Scalpel 资源 | 成功；未运行全局 prune，未删除 volume |
| 22 | `docker ps -a`、network/image 精确筛选、容器 mount 审计 | 验证最终 Docker 状态 | 通过；Code Scalpel 容器/网络/过时 tag 均为 0，保留 12 个当前镜像 |
| 23 | CodeJym Compose 重建与 `/healthz` | 验证同机其他项目未被误伤且数据 bind 已外置 | 通过；5 个非 Code Scalpel 容器运行正常 |
| 24 | `./tools/workspace-doctor.sh` | 检查全工作台 BUILD 路由、35 个重点映射、61 个兼容链接及 Docker bind | 本任务相关检查均通过；仅报告既有练习区改名不一致 |

说明：未在日志中记录 `.env` 内容、凭证或敏感数据；生产 Compose 解析只使用临时占位值。
