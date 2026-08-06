# ADR 0029：Code Annotation 作为 Codeset 一等对象

- 状态：accepted
- 日期：2026-06-28
- 范围：codeset Code view / 右栏批注 / 后端持久化

## 决策

Code Annotation 是用户对只读 Codeset 源码行区间留下的 markdown 批注。它必须作为后端一等对象实现：独立数据库表、owner-scoped 权限检查、`/projects/:id/code-annotations` CRUD API。

它不得降级为 Space hidden JSON、普通 Space markdown、Document comment、Cody message 或纯前端本地状态。Space 仍负责 codeset 内可编辑文档和 Lexicon；Cody 仍负责问答消息流。前端可以把 Code Annotation 与 Cody 放在同一个 Codeset right rail 中切换，但二者只是 sibling tabs，内容流、权限、持久化和操作都分离。

## 后果

后端新增 `code_annotations` 表，核心锚点为 `project_id + file_path + start_line + end_line`，并保存 `selected_text_hash` 以便未来检测源码快照漂移。API 第一版支持按 `file_path` 筛选、创建、修改正文/状态、删除。所有请求复用 Project/Codeset 的 owner 权限边界。
