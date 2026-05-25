# 交付总结（S 级摘要）

## 任务信息

- Task ID: 202605250514-remove-antigravitycli
- 日期: 2026-05-25
- 任务级别: S

## 改了什么

`git rm -r .antigravitycli/`，移除 Gemini CLI 时代留下的项目配置 dotdir。

### 改动的文件

| 文件 | 操作 |
| --- | --- |
| `.antigravitycli/b1d44770-115d-4d37-a1cb-a19a30efe019.json` | 删除（git-tracked 软链） |

### 为什么

- Gemini CLI 2026-06-18 停服
- 新版 Antigravity CLI/IDE 改读 `.agents/skills/`，**不再读** `.antigravitycli/`
- 软链指向 `~/.gemini/config/projects/<uuid>.json`（家目录文件，不在仓库内）
- 留在仓库会误导新协作者

### 验收

| VC | 结果 |
| --- | --- |
| VC1: `.antigravitycli/` 不存在 | ✅ |
| VC2: 路由漂移 0 mismatch | ✅ |
| VC3: 活文档无引用 | ✅（仅历史 task 文档提及，按 codex 规则保留） |

## 已知遗留

无。家目录 `~/.gemini/config/projects/b1d44770-.../...json` 与本任务无关（不动）。
