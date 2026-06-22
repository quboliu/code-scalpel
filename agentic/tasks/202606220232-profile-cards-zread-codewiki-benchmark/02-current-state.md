# 02 现状分析 —— profile-card 当前生成链路与三武器接入情况

> 方法：三路只读探查（前端渲染 / 后端生成链路 / 三类武器能力），结论交叉印证。

## 一、profile-card 当前是什么

- **本质**：一份 `project-profile.md` **单个 markdown 文档**（不是"一组卡片"）。
- **生成方式**：`ArtifactRun(track="profile")` 后台任务，**单轮 LLM completion**（非 agent 多轮）。
- **落地**：`project_space_revisions`（内容）+ `project_space_items`（profile_role=project_profile），路径 `artifacts/{analysisVersion}/profile/project-profile.md`，发布到项目 Space。

### 关键链路（file_path:line）

| 环节 | 位置 |
| --- | --- |
| 生成入口 `Handle()` | `pkg/artifact/handlers.go:303-415` |
| System prompt（硬编码）| `pkg/artifact/handlers.go:362`「你是 Code Scalpel 的项目画像写作代理…」|
| User prompt 构建 `buildProfilePrompt()` | `pkg/artifact/handlers.go:435-460` |
| 写作范式 `defaultProfileParadigm` | `pkg/artifact/prompt.go:14-32`（可从 DB 加载 `loadProfileParadigm`）|
| 证据加载 `LoadProjectEvidence()` | `pkg/artifact/neo4j.go:67-224` |
| 证据格式化进 prompt | `pkg/artifact/prompt.go:155-350` |
| Worker 入口 | `cmd/worker/main.go:259-330` |
| 触发 API（rerun?track=profile）| `pkg/api/artifact/rerun.go:67-107` |

### 前端呈现（file_path:line）

| 环节 | 位置 |
| --- | --- |
| 详情页展示 + 触发 | `web/app/src/app/(dashboard)/codesets/[id]/page.tsx:563-840` |
| `ProfileCardReader`（md 渲染 + 大纲树）| `page.tsx:317-530` |
| Markdown 渲染引擎 | `components/doc-collection/MarkdownView.tsx` |
| 内容 API | `GET /projects/{id}/space/profile-card`（`api.ts:2717`）|

- 前端 `MarkdownView` **已支持** mermaid / d2 / graphviz(dot) / markmap / plantuml fenced block 渲染。
- 但呈现的丰富度**完全取决于后端生成的 markdown 里写了什么**——当前以纯文本 + 代码块为主，几乎不含图。

## 二、三武器接入情况（核心发现）

| 武器 | 已有实现 | 接入 profile 生成 | 说明 |
| --- | --- | --- | --- |
| **A. 知识图谱** | ✅ 齐全（`pkg/graph/neo4j/client.go`：ListPackages / GetProjectInsights / GetPackageGraph / GetCouplingReport / GetComplexityReport + 30+ HTTP 端点）| ✅ **接了**，但**浅** | 只用了**预聚合统计**注入 prompt，没用深层任意查询（具体调用链、某符号关系）|
| **B. 代码文本检索** | ✅ 完整（`pkg/rag/retriever.go`：向量 + 全文 + 图邻居，RRF 融合）| ❌ **没接** | 只服务 Agent QA 的 `hybrid_retrieve` tool（`router.go:1017`）。**profile 写作没读过一行真实源码** |
| **C. 绘图/渲染** | ✅ 完整（mermaid:3000 / d2:3002 / plantuml:8080 / graphviz WASM，封装在 `pkg/diagramsets/thumbnail.go`，代理 `router.go:1029-1139`）| ❌ **没接** | 只有独立的 DiagramHandler（`handlers.go:500-612`，ArtifactTrackDiagram）用。**profile 自己不主动出图** |

## 三、一句话现状

> profile-card 现状 = **拿着知识图谱的几个聚合统计、闭着眼睛（没读源码）、一锅烩单轮写完**的一份纯文字 markdown。
> 能碾压标杆的两样弹药（**读真实代码** B、**主动出图** C）已造好，却**没装上膛**；图谱这一样也只用了皮毛。

## 四、相关历史（说明该 feature 已被反复打磨过细节，但未做战略升级）

`agentic/tasks/` 下已有 ~10+ 个 profile-card 任务（design / 生成诊断 / 卡死恢复 / mermaid 渲染修复 / outline 树对齐 / 输出清理等）——**都是局部修补与渲染细节**，未触及"读代码 + 出图 + 分章节 agentic"的生成质量根因。本任务面向战略升级。
