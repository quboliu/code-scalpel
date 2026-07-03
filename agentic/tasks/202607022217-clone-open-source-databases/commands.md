# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd` | 确认当前工作目录 | 成功，当前目录为 `seed-assets` |
| 2 | `git rev-parse --show-toplevel` | 确认仓库根目录 | 成功，仓库根目录为 `code-scalpel` |
| 3 | `date +%Y%m%d%H%M` | 生成任务目录时间前缀 | 成功，得到 `202607022217` |
| 4 | `find . -maxdepth 1 -mindepth 1 -printf '%f\n' \| sort \| head -80` | 查看 `seed-assets` 顶层现状 | 成功，未发现目标数据库 clone 目录 |
| 5 | `git status --short` | 查看当前工作区状态 | 成功，发现前序问答任务文档未提交 |
| 6 | `find agentic/tasks/202603100322-_template ...` 与 `sed -n ...` | 查阅任务模板 | 成功 |
| 7 | `git ls-remote --heads <url>` 批量探测 | 校准 27 个远端仓库 URL 可达性 | 成功，27 个 URL 均可达 |
| 8 | `mkdir -p agentic/tasks/202607022217-clone-open-source-databases` | 创建任务文档目录 | 成功 |
| 9 | `apply_patch` | 写入需求、现状、设计与命令记录 | 成功 |
| 10 | `apply_patch` | 根据用户补充，将方案从“必须 Git clone”调整为“优先浅克隆，失败可用官方源码包或官方路径” | 成功 |
| 11 | `apply_patch` | 写入 `seed-assets/open-source-databases.md` 清单 | 成功 |
| 12 | `git clone --depth 1 --single-branch ...` 批量执行 | 开始逐项浅克隆；PostgreSQL 成功，MySQL 进行中时被用户要求调整目标目录 | 中断，退出码 130 |
| 13 | `find ...` | 检查 `seed-assets` 根目录和 `codesets` 中的临时产物 | 成功，发现 `postgresql` 已在根目录，`mysql` 未留下目录 |
| 14 | `mv postgresql codesets/postgresql` | 将已完成的 PostgreSQL 移入用户指定源码目录 | 成功 |
| 15 | `apply_patch` | 将任务文档目标目录统一调整为 `seed-assets/codesets/` | 成功 |
| 16 | `git clone --depth 1 --single-branch ...` | 在 `codesets/` 重新开始批量获取 | 中断，MySQL Git 浅克隆长时间无进展 |
| 17 | `git ls-remote --symref https://github.com/mysql/mysql-server.git HEAD` | 确认 MySQL 默认分支 | 成功，默认分支为 `trunk` |
| 18 | `curl ... mysql-server/archive/refs/heads/trunk.tar.gz` | 改用 GitHub 官方源码归档下载 MySQL | 中断，因用户要求大项目后置 |
| 19 | `mkdir -p .downloads ... mv ... rmdir mysql` | 保留 MySQL 部分归档并清理空目录 | 成功，保留 `.downloads/mysql-trunk.tar.gz.part` |
| 20 | `apply_patch` | 记录小项目优先、大项目后置策略 | 成功 |
| 21 | `git clone --depth 1 --single-branch ...` | 执行小到中型项目批量克隆 | 成功，15 个项目完成，0 失败 |
| 22 | `git ls-remote --heads ...` | 校准 TiDB 生态核心组件仓库 URL | 成功，TiKV、PD、TiFlash、TiFlow、TiDB Operator 均可达 |
| 23 | `apply_patch` | 将 TiDB 生态核心组件补充进 Markdown 清单与任务文档 | 成功 |
| 24 | `git clone --depth 1 --single-branch ...` | 下载 TiDB 生态小中型组件 | 成功，PD、TiDB Operator、TiFlow 均完成 |
| 25 | `df -h .` / `du -sh .` / `find ...` | 检查磁盘余量和已完成目录数量 | 成功，剩余空间充足 |
| 26 | `git clone --depth 1 --single-branch ...` | 下载中大型项目批次 | 成功 7 项，openGauss Git 克隆失败 |
| 27 | `git -c http.version=HTTP/1.1 clone ... openGauss` | 重试 openGauss Git 克隆 | 失败，Gitee TLS 连接中断 |
| 28 | `curl ... openGauss-server/repository/archive/master.tar.gz` | 通过 Gitee 官方归档补齐 openGauss | 成功 |
| 29 | `git ls-remote --symref ...` | 确认 TiFlash、ClickHouse、MongoDB、openEuler 默认分支 | 成功 |
| 30 | `curl ... tiflash/archive/refs/heads/master.tar.gz` | 通过官方归档下载 TiFlash | 成功 |
| 31 | `curl ... ClickHouse/archive/refs/heads/master.tar.gz` | 通过官方归档下载 ClickHouse | 成功 |
| 32 | `curl ... mongo/archive/refs/heads/master.tar.gz` | 通过官方归档下载 MongoDB | 成功 |
| 33 | `curl ... openeuler/kernel/repository/archive/OLK-6.6.tar.gz` | 通过 Gitee 官方归档下载 openEuler kernel | 成功 |
| 34 | `curl -C - ... mysql-server/archive/refs/heads/trunk.tar.gz` | 尝试续传 MySQL GitHub trunk 归档 | 失败，GitHub codeload 不支持 byte range 续传 |
| 35 | `curl -I -L ... mysql-8.4.10.tar.gz` | 探测 MySQL 官方发布源码包 | 成功，源码包约 456 MB |
| 36 | `curl ... mysql-8.4.10.tar.gz` | 下载 MySQL 官方发布源码包 | 成功 |
| 37 | `git ls-remote --heads/symref https://github.com/timescale/timescaledb.git` | 校准 TimescaleDB 官方仓库 | 成功，默认分支为 `main` |
| 38 | `apply_patch` | 将 TimescaleDB 加入 Markdown 清单和任务文档 | 成功 |
| 39 | `git clone --depth 1 --single-branch https://github.com/timescale/timescaledb.git timescaledb` | 下载 TimescaleDB | 成功 |
| 40 | `apply_patch` | 将清单中的获取方式更新为真实结果 | 成功 |
| 41 | `逐项校验脚本` | 校验 33 个源码目录完整性 | 成功，`present=33`，`git=27`，`src=6`，`missing=0` |
| 42 | `find .downloads ...` | 检查临时下载缓存 | 成功，仅剩 openGauss 已解压归档 |
| 43 | `rm -f .downloads/opengauss-master.tar.gz && rmdir .downloads` | 清理临时下载缓存 | 成功 |
| 44 | `du -sh .` | 统计 `codesets/` 磁盘占用 | 成功，约 11G |
| 45 | `apply_patch` | 新增 `seed-assets/codesets/.gitignore` 防止误提交外部源码目录 | 成功 |
| 46 | `git status --short` | 检查父仓库状态 | 成功，仅显示任务文档、清单和 `.gitignore` |
| 47 | `apply_patch` | 写入验证记录与交付总结 | 成功 |
| 48 | `git status --short` / `find ...` / `wc -l open-source-databases.md` | 最终状态检查 | 成功，源码目录数 33，清单 48 行 |
| 49 | `git add ... && git commit ...` | 提交任务文档、清单和忽略规则 | 成功，后续通过 amend 补充命令记录 |
| 50 | `git status -sb` / `git log --oneline -5` | 检查分支与提交状态 | 成功，当前分支仅领先 1 个本次提交 |
| 51 | `git push origin feat/studio-nodes` | 推送本次提交 | 成功，推送到 `origin/feat/studio-nodes` |
| 52 | `git add ... && git commit --amend --no-edit && git push --force-with-lease origin feat/studio-nodes` | 将补充后的命令记录合入同一提交并推送 | 成功 |
| 53 | `git status -sb` / `find ... | wc -l` / `du -sh .` | 最终复核工作区、源码目录数量和磁盘占用 | 成功，工作区干净，源码目录 33 个，约 11G |
