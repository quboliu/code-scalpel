# 04 验证

## 一、单元 + 重构回归（已完成）

- 新增 `profile_compose.go`；删 dead code（buildProfilePrompt / injectArchitectureDiagram / architectureDiagramSection + 其测试）。
- `orchestrator_test` 改为分章节断言：请求数 = `len(profileSectionSpecs())`、合并 prompt 覆盖图谱证据+默认范式+「只负责其中一节」+「全文章节大纲」、装配产物含 H1 与 canonical 章节标题、`generation.mode=sectioned`。
- 修 test fake：`fakeTextGenerationProvider.Complete` 加锁（composer 并发调用）；`fakeSpacePublisher` 捕获 lastMarkdown。
- `go test ./pkg/artifact/ -race` **通过**（验证并发安全）；`go vet` + 全仓 `go build ./...` OK。
- 重构副产：修复我在切片3 引入的「自定义 paradigm 被忽略」回归——paradigm.Body 作每节风格指引注入。

## 二、症状级 live 验证（已完成）

部署：rebuild worker → recreate worker + generation-worker。重生成 dogfood profile → 新 run **succeeded**（~40s，符合 8 节并发）。

### generation meta（本切片新增）

`{"mode":"sectioned","sections_total":8,"sections_produced":8,"failed":[],"max_concurrency":3}` —— 8 节全产出、0 失败。architecture_diagram.injected=true、code_context.retrieved=true。

### 产物结构（经 profile-card API 取 25KB 全文）

- **8 节按 canonical 顺序装配**（前端大纲树契约不破）：
  `# code-scalpel (dogfood) — 项目深度画像` → 项目定位 / 架构总览 / 主要模块 / 核心运行链路 / 重要包·函数 / 模块耦合复杂度 / 新人阅读路线 / 可继续深挖。
- **架构图（```mermaid）确定性出现在「架构总览」节内**（caption「知识图谱确定性生成」在位）—— 切片1 保证保留（非 LLM 画）。
- **12 处 file:line 引用，0 个 /tmp/job- 泄漏**（切片2 源码路由 + 沙箱路径还原生效）。
- **体量 25KB（≈单轮 13KB 的 2 倍）**—— 分章节更丰富。
- 存储：超内联阈值 → 走 blob/S3（content_text 空属正常）；经 API 读取全文验证。

### 代码块丰富度（二次迭代）

首版分章节 file:line 充足（12）但未嵌 ```代码块（弱于切片2）。收紧 deepdive/flows instruction 明确要求嵌入真实源码片段后复验：**8 节 / mermaid 1（架构节内）/ ```go 代码块 6 / file:line 13 / /tmp 泄漏 0 / 25.6KB**——代码块回归（0→6），丰富度达标。

## 三、排查记录

- profile rerun 每次新 run id + run 写 item d4f2ffba（go reseed 后的 analysisVersion）；按 project+track 取最新 run（非硬编码 id）。
- 25KB 产物存 blob（inline_data 空、走 S3 object_etag），content_text/blob 直查皆空；改用 profile-card API 读全文。
