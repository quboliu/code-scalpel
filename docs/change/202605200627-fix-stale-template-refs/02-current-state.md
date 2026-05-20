# 02 现状分析 — templates 迁移残留排查

## 文档信息

- Task ID: 202605200627-fix-stale-template-refs
- 日期: 2026-05-20

## 取证过程（靠证据不靠猜测）

两个症状均先打真实 HTTP + 服务端日志，再定位。

### 症状 1：可观测快照失败

- `GET /observability/overview` → HTTP 500 `{"error":"Failed to build observability snapshot"}`
- 错误经 `fmt.Errorf` 包装，handler 吞成通用消息，日志未打根因
- 读 `GetOverview` → 错误来自 `collectGenerationData`
- **根因**：`pkg/api/observability/service.go:412` `.Preload("Template")`。
  `GenerationRun` 模型在任务 202605191058 已把 `Template` 关系改名 `DiagramSet`，
  GORM Preload 不存在的关系直接报错。191058 改了同文件第 577 行
  `TemplateName: run.DiagramSet.Name`，却漏改第 412 行的 Preload。
- 全库 grep 确认：`.Preload("Template")` 仅此一处残留。

### 症状 2：加载仓库目录失败

- `GET /projects/:id/files/tree` → HTTP 500 `{"error":"Failed to fetch files"}`
- `handleError` 把未映射错误吞成 default 500，日志无根因 → **加结构化日志**后取得：
  `failed to open source archive: zip: not a valid zip file`
- 查 MinIO 对象 `projects/d90cc154.../source.zip` → 内容是文本 `host-access-test`
- **根因**：非代码缺陷。任务 202605200029 验证「跨机预签名上传」时，对该 gin
  项目的 upload-url 做了 PUT 测试，而 upload-url 指向的正是该项目的 `source.zip`，
  17 字节测试文本覆盖了真实 gin zip。代码分析早于覆盖完成，故图数据完好。

### 预防性排查发现的潜伏 Bug

- `pkg/agent/tools/generation.go` `GenerateWithTemplateTool`：`Execute()` 已迁移读
  `diagram_set_id`，但 `Parameters()` / `Validate()` 仍声明/要求 `template_id` /
  `template_version_id` —— 自相矛盾，工具一旦被 agent 调用即校验失败。
  191058 在该文件只迁了 `Execute`，漏了 `Parameters` 与 `Validate`。
- 该工具经 `RegisterGenerationTools`（router.go:756）注册，是活工具。

## 已知问题

- `pkg/agent/tools/drawtools/borrow_style.go` 的 `template_id` 是 Draw 工具的参数命名，
  查的是 diagram_sets，非 templates 表残留，不在本次范围。
