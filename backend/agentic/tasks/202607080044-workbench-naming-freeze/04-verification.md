# 04 验证：Workbench 命名冻结门禁

## 验证命令

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 脚本语法 | `bash -n scripts/check-workbench-naming.sh` | 通过 |
| 当前基线通过 | `bash scripts/check-workbench-naming.sh` | 通过，输出 `Workbench naming freeze passed.` |
| fail-closed | `printf 'new Workbench endpoint\n' > .tmp/workbench-naming-probe.txt && bash scripts/check-workbench-naming.sh .tmp/workbench-naming-probe.txt` | 预期失败，报告 `.tmp/workbench-naming-probe.txt` 未登记 |
| 临时文件清理 | `rm -f .tmp/workbench-naming-probe.txt && test ! -e .tmp/workbench-naming-probe.txt` | 通过 |
| diff whitespace | `git diff --check` | 通过 |
| TODO-002 遗留矛盾复核 | `rg -n '不得出现 \`Studio\`|不得出现 Studio|新前端不得出现 \`Studio\`' docs/design/hf-frontend-rebuild-v1.md` | 无命中 |

## 发现与修正

- 首次运行脚本失败：新增 CI 行中的脚本路径 `scripts/check-workbench-naming.sh` 自身包含旧词，但 allowlist 未登记。修正为 CI step 文案不含 Workbench，并在 allowlist 登记 CI 文件 1 条命中。
- fail-closed probe 初版使用 stdin / 单文件 `rg -c` 时输出没有文件名，诊断不清楚。脚本已改为对 extra probe 文件自行加路径前缀。
- 一次 `rg` 复核命令因为 shell 反引号命令替换产生噪声，已用单引号重跑，结果无命中。

## 未跑项

- 未跑 Go 单测：本任务没有 Go runtime 行为变更。
- 未跑浏览器验证：`/studio` 和 `/workbench` legacy alias 的真实浏览器验证属于 TODO-004。
