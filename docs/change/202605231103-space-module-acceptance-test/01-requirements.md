# 01 - 需求分析：Space 模块验收测试与流程固化

## 文档信息

- Task ID: 202605231103-space-module-acceptance-test
- 日期：2026-05-23
- 任务级别：A 级（多文件类型 × 多测试维度，含素材准备 + 自动化脚本 + 流程固化）
- 关联前置任务：202605221327-space-module-redesign（已合并 main，commit `4169fd4`）

## 1. 需求背景

Space 模块重设计任务（前置任务）已完成 Phase 1 / 1.5 / 2 / 3 + Round 1/2/4，合并 main 后部署在 3000 容器。下游需求：**全量验收测试 9 种 file kind × 完整 CRUD 维度**，并把测试动作沉淀为可重复执行的标准流程，便于后续回归。

## 2. 目标与非目标

### 目标

- 覆盖 9 种 file kind（markdown / csv / graphviz / drawio / excalidraw / d2 / image / svg / unknown）的核心操作
- 覆盖 8 个后端 API 端点（tree / content / upload / items 创建删除重命名 / revisions / profile-card）
- 覆盖前端 4 个编辑器（CsvEditor / DiagramEditor / ImageViewer / MarkdownEditor）
- 产出可重复执行的测试脚本（curl 串行自动化 + UI 视觉验证清单）
- 产出"标准测试流程"文档，下次回归直接照走

### 非目标

- 不测性能/压测（这是功能验收）
- 不测多用户并发（不在 Space 模块当前能力范围内）
- 不重构现有测试（已有 golden 9 + live-render 13 不动）

## 3. 测试维度

每个 file kind 走以下维度（不适用则标注 N/A）：

| 维度 | 描述 |
|---|---|
| C1 创建 | POST /items 创建 file/dir，FileKind 自动识别正确 |
| C2 上传 | POST /upload 上传文件，内容/MIME/大小正确入库 |
| R1 列表 | GET /tree 出现新建项目，树形结构正确 |
| R2 读取 | GET /content 拿到内容，文本类内容一致、二进制类 MIME 正确 |
| R3 渲染 | UI 在对应 editor 中正确显示（视觉验证） |
| U1 编辑保存 | PUT /content 更新内容 + expectedRevisionId 乐观锁 |
| U2 重命名 | POST /items/rename 改名（含子树） |
| U3 跨模式 | md 三模式（split/live/read）一致；csv 双模式（text/grid）一致 |
| D1 删除 | DELETE /items 软删除，子树级联（B1 修复项验证） |
| D2 历史 | GET /items/:id/revisions 列出所有 revision |
| E1 错误处理 | 无效 path / 不存在的 itemId / 失效 expectedRevisionId 都正确报错 |

## 4. 测试素材清单（每种 2-3 个边界样例）

| Kind | 样例编号 | 设计意图 |
|---|---|---|
| markdown | md-1 / md-2 / md-3 | 标准 Gin 文档 / GFM 表格+删除线+嵌入 mermaid / 长文档（>200 行） |
| csv | csv-1 / csv-2 / csv-3 | gin callgraph 现成 / 中英文混合 / 大行数（>500，触发截断） |
| graphviz | gv-1 / gv-2 | DOT 图 / 含中文标签 |
| drawio | drawio-1 / drawio-2 | 空文件（验证 defaultSource）/ Gin 架构图 |
| excalidraw | exc-1 / exc-2 | 空文件 / 手绘 Gin 请求生命周期 |
| d2 | d2-1 / d2-2 / d2-3 | 复用 templates/d2/ 三种风格 |
| image png | png-1 / png-2 | 小图标 / Gin logo |
| image jpg | jpg-1 | 真实照片 |
| svg | svg-1 / svg-2 | 复用 skill-covers / 含动画 |

总计约 20 个样例文件。

## 5. 影响范围

- 测试动作仅写入 main 后端的某个测试 codeset，**不影响生产数据**
- 产出文件全部在 `docs/change/202605231103-space-module-acceptance-test/` 目录下
- 可能临时新建一个测试 codeset（用完保留作为回归基线）

## 6. 约束条件

- 不修改生产代码（除非验收发现 bug）
- 凭证不落盘（按 [[feedback_llm_creds_handling]]）
- 测试脚本必须 idempotent —— 重跑不污染既有数据
- 文档新加坡中文

## 7. 风险点

| 风险 | 处置 |
|---|---|
| 测试中发现 P 级 bug | 立即停止、记录、转给前置任务 follow-up |
| drawio / excalidraw 真实素材造不出来 | 用空文件 + defaultSource 兜底覆盖最少场景 |
| UI 视觉验证需要用户配合 | 把 R3 项整成清单一次性请用户走完 |
| 自动化 curl 脚本因 token 过期失败 | 脚本头部统一 login 取 token，全程复用 |

## 8. 验收标准

- 9 种 file kind × C1/R1/R2/U1/D1 后端 API 至少跑通（自动化）
- 4 个 editor × R3/U3 UI 视觉验证至少走过一遍（用户配合）
- 产出 `runbook.md`（独立可执行的测试流程）
- 产出 `04-verification.md` 记录本次执行结果
- 产出 `05-delivery.md` 闭环
