# 01 需求 —— profile 切片1：图谱确定性转 Mermaid 架构/依赖图

> 父任务（定靶子）：`202606220232-profile-cards-zread-codewiki-benchmark`
> 已定决策：profile 保持**单文档 + 章节锚点（渐进）**；首切片 = **图谱确定性转 Mermaid**（不靠 LLM 画图）。

## 目标

让 profile-card 里**有一张准确的架构/包依赖图**——由知识图谱数据**确定性生成 Mermaid**，注入 profile markdown，**绕过 LLM**（图谱即真相，杜绝幻觉）。这是对标 zread/codewiki「图是一等公民」的第一步，也是我们相对它们「图不会错」的差异化支点。

## 非目标

- 不接代码检索（切片2）、不改单轮→分章 agentic 骨架（切片3）、不做流程时序图（切片4）、不改前端导航（切片5）。
- 不改 DiagramHandler（独立 diagram track）。

## 验收

- 健康项目（有包依赖边，如 go-dogfood/go-prom）：profile 顶部出现「架构总览（基于知识图谱）」一节，含可渲染的 mermaid flowchart，节点=包、边=imports/cross-calls，确定性、有界。
- 退化项目（无依赖边，如 ts-zod / 包层坏的 c/py）：**fail-open 跳过**该节，不画误导性空图，不影响生成。
- 纯函数 builder 有单测：确定性（同输入同输出）、ID 消毒、容量截断、零证据跳过。
- `go build ./...` + `go test ./pkg/artifact/...` 通过。
