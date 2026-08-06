# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `frontend-verify` skill：读取 `.agents/skills/frontend-verify/SKILL.md` | 确认真实前端验证要求 | 成功 |
| 2 | `node <<'NODE' ...` Puppeteer 验证脚本（凭证通过环境变量注入，未在文档记录明文） | 首次验证文件 label 缩放消失行为 | 失败；shell heredoc 引号处理导致 `require` 参数丢失字符串引号 |
| 3 | `CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=... node <<'NODE' ...` | 重新运行真实前端验证，读取 `building-label` layer 配置并查询 zoom 前后渲染结果 | 成功；zoom `8.8` 返回 label `c.go`，zoom `10.5` 返回 `0` 个 label |
| 4 | `view_image /tmp/graph-label-visible-mid.png` | 目视确认中等缩放截图中文件 label 可见 | 成功 |
| 5 | `view_image /tmp/graph-label-hidden-high.png` | 目视确认继续放大后文件 label 不显示 | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成任务目录时间前缀 | 成功；输出 `202606151428` |
| 7 | `rg -n "building-label|maxzoom|minLabelZoom|zLabel|zSym" web/app/src/app/\(dashboard\)/codesets/\[id\]/graph/map/_map/lib/style.ts` | 定位 label layer 的缩放配置 | 成功；确认 `maxzoom: zSym + 1.5` |
| 8 | `git status --short` | 检查工作区状态 | 成功；当时无未提交改动 |
| 9 | `mkdir -p agentic/tasks/202606151428-graph-label-visibility-verify` | 创建任务记录目录 | 成功 |
| 10 | `apply_patch` | 新增交付总结与命令记录 | 成功 |
| 11 | `sed -n '1,220p' agentic/tasks/202606151428-graph-label-visibility-verify/05-delivery.md` | 复核交付文档内容 | 成功 |
| 12 | `sed -n '1,180p' agentic/tasks/202606151428-graph-label-visibility-verify/commands.md` | 复核命令记录内容 | 成功 |
| 13 | `git status --short` | 检查提交范围 | 成功；仅本任务目录未跟踪 |
| 14 | `git add agentic/tasks/202606151428-graph-label-visibility-verify` | 暂存本任务文档 | 成功 |
| 15 | `git commit -m "docs(agentic): 记录文件标签缩放验证" -m "task: 202606151428-graph-label-visibility-verify"` | 提交验证记录 | 成功 |
| 16 | `git push` | 推送提交到远端 | 成功 |
