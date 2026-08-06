# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，输出 `202606232255` |
| 2 | `find docs/面试专区/assets -maxdepth 1 -type f \| sort` | 盘点图片资产 | 成功，确认 33 张 PNG |
| 3 | `git status --short` | 检查任务开始前工作区状态 | 成功，工作区无未提交变更 |
| 4 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f \| sort` | 查看任务文档模板 | 成功 |
| 5 | `file docs/面试专区/assets/*.png` | 确认图片格式和尺寸 | 成功，全部为 PNG |
| 6 | `which magick \|\| which identify \|\| true` | 确认本地图片检查工具 | 成功，存在 `/usr/bin/magick` |
| 7 | `mkdir -p agentic/tasks/202606232255-image-assets-zh-localization` | 创建任务目录 | 成功 |
| 8 | `apply_patch` | 新增 01/02/03 和 commands 任务文档 | 成功 |
| 9 | `rg -n "00-prep-map\|01-three-weapons\|21-star-l-skeleton\|assets/" docs agentic -g '*.md'` | 查找图片引用和历史任务上下文 | 成功，确认 33 张图均在面试专区 Markdown 中被引用 |
| 10 | `git log --oneline --stat -- docs/面试专区/assets` | 查看图片资产历史来源 | 成功，确认当前 PNG 来自 gpt-image-gen 配图批次 |
| 11 | `magick montage docs/面试专区/assets/*.png ... source-contact-sheet.png` | 生成原图联系表辅助整体视觉盘点 | 成功 |
| 12 | `view_image source-contact-sheet.png` | 查看原图联系表 | 成功 |
| 13 | `view_image docs/面试专区/assets/<name>.png` | 逐张加载本地原图作为 imagegen 编辑目标 | 成功 |
| 14 | `image_gen`（text-localization，逐图执行） | 将 33 张原图中的普通英文翻译为中文，专业术语保留英文 | 成功生成 33 张中文版；03/13/15 等少数图片有重试 |
| 15 | `cp ~/.codex/generated_images/... docs/面试专区/assets/<name>-zh.png` | 将每张生成图复制到项目资产目录 | 成功，新增 33 张 `*-zh.png` |
| 16 | `find docs/面试专区/assets -maxdepth 1 -type f -name '*.png' ! -name '*-zh.png' \| wc -l` / `find ... -name '*-zh.png' \| wc -l` | 校验源图和中文版数量 | 成功，源图 33 张、中文版 33 张 |
| 17 | `comm -3 <(源图映射 *-zh.png) <(实际 *-zh.png)` | 校验命名一一对应 | 成功，无差异输出 |
| 18 | `for f in docs/面试专区/assets/*.png; do ... magick identify ...; done` | 校验原图与中文版尺寸差异 | 成功发现 12 张尺寸轻微漂移，其中 `13-defense-in-depth-layers-zh.png` 为横竖方向差异 |
| 19 | `view_image docs/面试专区/assets/13-defense-in-depth-layers-zh.png` | 检查方向漂移较大的图片 | 成功，确认该图为横版重排 |
| 20 | `image_gen`（重试 `13-defense-in-depth-layers.png`） | 尝试强约束保持竖版重生成 13 号安全图 | 失败，输出偏离原图主题；未保存到项目 |
| 21 | `git status --short` | 检查待提交内容 | 成功，待提交内容均为本轮任务文档与中文版图片 |
| 22 | `apply_patch` | 新增 04/05 交付文档并补充 commands | 成功 |
| 23 | `git add agentic/tasks/202606232255-image-assets-zh-localization && git commit ...` | 第一批提交任务文档、验证记录和联系表 | 成功，提交 `f602b7bd` |
| 24 | `git add docs/面试专区/assets/*-zh.png && git commit ...` | 第二批提交 33 张中文版图片资产 | 成功，提交 `273e336b` |
| 25 | `git status --short --branch` | 检查提交后工作区与分支状态 | 成功，工作区无未提交改动，`main` ahead `origin/main` |
| 26 | `git log --oneline -2` | 查看最新两次提交 | 成功，最新提交为 `273e336b` 与 `f602b7bd` |
