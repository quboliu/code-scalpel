# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd`、`realpath`、`readlink -f`、定向 `find AGENTS.md` | 确认 Aranya、项目、研究笔记和面试资料的真实边界 | 成功；未跟随共享目录或 BUILD 软链接 |
| 2 | `sed -n ... AGENTS.md` | 读取 Aranya、`projs`、`00-代码手术刀`、monorepo 根、backend 与 interview-review 规则 | 成功；按最具体规则执行 |
| 3 | `git rev-parse --show-toplevel`、`git status --short --branch`、`git log -1` | 确认两个 Git 根、源码 HEAD 和用户既有改动 | 成功；源码 HEAD 为 `70c35c78...`，既有脏工作树未触碰 |
| 4 | `rg --files`、`rg -n`、`sed -n`（README、CONTEXT、go.mod、cmd、api、queue、worker、analyzer、graph、cache、ratelimit、agent、metrics、migrate、deployments、frontend） | 定向还原产品、请求、分析、数据、Agent、可观测性、测试与部署链路 | 成功；未读取既有研究笔记正文 |
| 5 | `find 参考答案 知识体系 ...` 与定向 `sed -n` | 读取已脱敏参考答案和知识体系，提炼能力强弱项 | 成功；未读取原始录音、未脱敏转写或隐私表 |
| 6 | `rg ...`（复杂源码地图正则） | 一次性汇总关键源码路径 | 失败；正则括号未闭合，随后改用多个简单 `rg --files` 查询 |
| 7 | Web 检索（仅 go.dev、postgresql.org、kubernetes.io 官方资料） | 校准 Go memory model/context/diagnostics/GC/database、PG SKIP LOCKED/NOTIFY、Kubernetes workload/storage 知识 | 成功；官方链接写入附录 B |
| 8 | `apply_patch` 创建并分段更新 `Code-Scalpel-Go中高级开发完整讲解指南.md` | 编写完整指南 | 成功 |
| 9 | `sed` 只读重排内容 + `apply_patch` 全文件更新 | 修正一次章节 6～10 被插到第 0 章之前的顺序 | 成功；最终为 0～15 章顺序 |
| 10 | `image_gen`：总体架构图初稿 | 生成 16:9 中文技术信息图 | 成功，但发现 Neo4j 重复，未采用 |
| 11 | `image_gen` 编辑总体架构图（两次定向修订） | 去除重复 Neo4j，并修正 Worker 与 S3 关系 | 成功；采用最终修订版 |
| 12 | `image_gen`：源码分析流水线图 | 生成上传→S3→PG job→Worker→IR→Neo4j→PG 成功确认图 | 成功并采用 |
| 13 | `image_gen`：Agent Harness 状态机图 | 生成模型轮次、工具授权/执行、上下文压缩与终态图 | 成功并采用 |
| 14 | `mkdir -p`、`cp --no-clobber`、`file`、`sha256sum` | 将 Image Gen 成品保存到项目研究笔记资产目录并核对格式 | 成功；3 张 RGB PNG，均为 1672×941 |
| 15 | `view_image`（3 张，original detail） | 人工核对中文、构图、箭头和技术语义 | 成功；图下注明视觉简化和关键语义 |
| 16 | `apply_patch` 替换 3 个 Mermaid block | 将指南中的图统一改为 Image Gen PNG | 成功；无 Mermaid 残留 |
| 17 | `rg -c`、`wc`、本地链接 Perl/shell 检查、隐私关键词检查、ImageMagick `identify` | 校验 Markdown fence、图数、链接、隐私和图片尺寸 | 成功；1490 行、50 个配对 fence、3 图、全部本地链接可解析、无点名公司/私人绝对路径泄漏 |
| 18 | `git status --short --branch`、`git diff --stat` | 复核源码仓库既有改动和本任务范围 | 成功；未修改产品源码或用户既有文件 |
| 19 | 构建、单元、集成、E2E、部署 | 文档与图片任务无产品代码变更，且源码仓库存在用户既有改动，避免生成物或真实栈副作用 | 未运行；已在指南和交付摘要明确说明 |
| 20 | `realpath ../../研究笔记/...`（从 task 目录） | 首次校验交付摘要中的相对路径 | 失败；少计算了 task 目录层级，随后修正为 `../../../../../研究笔记/...` |
| 21 | `realpath`、最终 `rg`、`sha256sum`、资源引用检查、限定路径 `git status` | 最终校验指南、图片、隐私、任务文档和变更范围 | 成功；具体结果见交付摘要 |
