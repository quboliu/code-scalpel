# 01 需求分析 — LLM 调用间歇性 EOF 加重试

## 文档信息

- Task ID: 202605200450-fix-llm-eof-retry
- 任务级别: S 级（单文件 ~35 行，健壮性修复）
- 日期: 2026-05-20

## 需求背景

用户在 Draw 模块用 excalidraw 引擎对话时报错：
`Post "https://api.deepseek.com/v1/chat/completions": EOF`。
此前实现 excalidraw 改造的子代理也连撞两次 EOF、第三次才成功。

## 取证

- VM → `api.deepseek.com/v1/chat/completions` 连发 5 次均返回 401（连接成功、
  只是没带 key）—— 连通性正常，EOF 是**间歇性**的。
- `pkg/generation/openai_compatible.go` 的 `httpClient` 是裸 `http.Client`，
  三处 `httpClient.Do` 均**无任何重试**。

## 根因

典型的 Go HTTP「过期 keep-alive 连接」问题：连接池里的连接被对端（DeepSeek）
在空闲后关闭，下次复用时非幂等的 POST 立即返回 `EOF`，而 Go 标准库**不会自动
重试 POST**（非幂等）。于是间歇性地一次 LLM 调用就直接失败。

## 目标

给 `OpenAICompatibleClient` 的 chat 请求加 transient 错误重试，让 drawchat /
generation / advisor 等所有 LLM 调用对偶发 EOF 自愈。

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | chat 请求遇 transient 网络错误（EOF 等）自动重试，最多 3 次 |
| AC2 | context 取消/超时不重试 |
| AC3 | `go build` + `docker build server worker` 通过 |
| AC4 | 正常情况行为不变（首次成功即返回） |
