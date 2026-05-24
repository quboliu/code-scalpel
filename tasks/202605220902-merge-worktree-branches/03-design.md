# 03 方案设计：合并所有 Worktree 分支并部署验证

## 文档信息

- Task ID: 202605220902-merge-worktree-branches
- 日期: 2026-05-22
- 负责人: Codex

## 1. 候选方案对比

| 方案 | 做法 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 一次性 octopus merge 4 个分支 | 操作少 | 冲突复杂，难以定位来源 | 不采用 |
| B | 逐分支 merge 到 `main`，每次解决冲突 | 来源清晰，可逐步验证 | 操作较多 | 采用 |
| C | cherry-pick 每个独有提交 | 可控性高 | 会丢失分支合并语义，6 个提交较繁琐 | 备选 |
| D | 手工复制 patch | 可绕过历史冲突 | 容易遗漏，审计困难 | 不采用 |

## 2. 最终方案

采用方案 B：以当前 `main` 为基底，按以下顺序逐分支合并：

1. `worktree-agent-aef96f72a320ef12f`：Draw Markmap engine，依赖相对独立。
2. `worktree-agent-ada25866cd1958aa6`：Doc Markdown diagram rendering，需要与现有 `MarkdownView` 融合。
3. `worktree-agent-aff3cef65056f2b6c`：Codeset 上传弹窗，与 Space 分支都改 Codeset 页面，先合入便于后续 Space 页面整合。
4. `feat/overview-enhancement`：Space API 和页面，影响面最大，最后合入。

如实际冲突证明顺序不合适，可以在不扩大需求范围的前提下调整，但必须记录原因。

## 3. 冲突解决原则

- 当前 `main` 的近期功能和文档必须保留。
- Worktree 分支新增功能必须补入，不直接用旧分支文件整体覆盖当前主线。
- 对 `MarkdownView`：
  - 保留 Things 默认主题、compact 模式、Obsidian 高亮、wiki link、tag、扩展任务状态。
  - 补入 diagram fenced block 渲染能力。
- 对 `package-lock.json`：
  - 以最终 `package.json` 为事实源。
  - 必要时运行 `npm install --package-lock-only` 或 `npm install` 修复锁文件。
- 对 add/add 文档冲突：
  - 保留双方有效内容，优先不丢弃已有验证记录。

## 4. 变更点清单

- 合并 4 个 worktree 分支的独有提交内容。
- 解决前端依赖、Markdown、Doc Collection、Draw、Codeset、Space API 相关冲突。
- 新增本任务交付文档。
- 部署本地服务供用户浏览器验收。

## 5. 接口 / 数据结构 / 配置变更

- 接口：合入 `feat/overview-enhancement` 后新增 Space 相关 API。
- 数据结构：新增 `internal/models/project_space.go` 中的项目空间模型。
- 配置：预期不主动修改部署脚本；如合并引入配置差异，需在冲突解决和验证中确认。

## 6. 兼容性影响

- 现有 Markdown 主题必须继续默认 Things。
- 现有 Draw engine、diagram set、Codeset 页面和上传入口必须保留。
- 新 Space 页面应作为新增能力，不应破坏已有 Codeset 子页面导航。

## 7. 回滚方案

- 合并前基线：`3c1a0d4`。
- 若合并未提交前失败：使用 `git merge --abort` 回到合并前状态。
- 若提交后部署失败：创建回滚提交或将 `main` 重置到 `3c1a0d4` 后重新部署；远端已推送时优先使用 revert，避免改写共享历史。
- 用户验收前保留所有 worktree 分支和目录，便于追溯与重新拆分。

## 8. 灰度与监控建议

- 本地先完成构建和容器部署。
- 浏览器重点验证：
  - `/codesets/:id` 概览与上传弹窗。
  - `/codesets/:id/space` Space 页面。
  - `/draw` 中 markmap engine。
  - `/doc-collections/:documentId` Markdown diagram fenced block 与 Things 主题。
- 观察项：
  - Docker 容器是否健康。
  - 后端日志是否有 panic 或 5xx。
  - 浏览器 Console 是否有运行时错误。
  - Network 面板中 Space API 和页面数据请求是否正常。

## 9. 验证方案

1. 合并后运行 `git status`，确认无冲突。
2. 运行 Go 测试：优先 `go test ./...`，如环境限制失败需记录失败原因。
3. 运行前端构建：`npm run build`。
4. 使用 Docker Compose 重新构建并启动相关服务。
5. 使用 `curl` 验证首页和关键 API。
6. 使用浏览器自动化或 Puppeteer 进行关键页面冒烟验证。
7. 交付给用户做最终浏览器验收。

## 10. 结论

方案可执行。下一步开始逐分支合并并解决冲突，用户确认前不删除任何 worktree 或分支。
