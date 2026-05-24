# 需求分析

## 需求背景

用户要求将当前未跟踪目录 `.antigravitycli/` 加入 Git，并提交推送到远端。

## 目标

- 检查 `.antigravitycli/` 内容，确认没有密钥、token 等敏感信息。
- 将 `.antigravitycli/` 按当前形态加入 Git。
- 提交并推送到远端 `origin/main`。

## 非目标

- 不修改 Antigravity/Gemini CLI 的实际配置内容。
- 不清理或调整其他本地工具目录。
- 不改变应用代码、部署配置或数据库结构。

## 输入输出

- 输入：当前未跟踪目录 `.antigravitycli/`。
- 输出：Git 中新增 `.antigravitycli/b1d44770-115d-4d37-a1cb-a19a30efe019.json` 符号链接，以及本任务交付文档。

## 影响范围

- Git 仓库新增一个 `.antigravitycli` 下的符号链接。
- 文档目录新增本任务记录。

## 约束条件

- 入库前必须检查内容是否包含敏感信息。
- 当前 `.antigravitycli` 文件是符号链接，Git 会记录符号链接目标路径，而不是目标 JSON 文件内容。

## 风险点

- 符号链接目标是本机绝对路径：`/home/quboliu/.gemini/config/projects/b1d44770-115d-4d37-a1cb-a19a30efe019.json`，在其他机器上不一定存在。
- 目标 JSON 当前没有密钥，但包含本机项目路径。

## 验收标准

- `.antigravitycli/` 不再显示为未跟踪目录。
- Git 提交包含 `.antigravitycli/b1d44770-115d-4d37-a1cb-a19a30efe019.json`。
- 提交已推送到 `origin/main`。
