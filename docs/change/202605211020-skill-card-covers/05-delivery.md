# 05 交付总结与闭环

## 文档信息

- Task ID: 202605211020-skill-card-covers
- 需求标题: 为 `/skills` 页面技能卡片添加封面图
- 日期: 2026-05-21
- 负责人: Codex

## 1. 变更说明

### 1.1 改了什么

- 为 `/skills` 技能卡片新增封面图展示。
- 新增 8 个本地 SVG 封面素材。
- 新增封面工具模块，负责封面清单、`config.cover` 解析、非法值回退和确定性默认分配。
- 在技能编辑器表单视图新增封面选择控件。
- 技能复制时保留 `TargetType` 与 `Config`，避免复制后丢失封面配置和其他扩展配置。

### 1.2 为什么这么改

采用 `config.cover` 而不是新增数据库列，可以满足自定义封面需求，同时避免数据库结构变更和 P 级发布风险。素材使用本任务原创 SVG 并打包进仓库，避免外部热链和第三方许可证不确定性。默认封面通过 `category + slug/id` 的确定性哈希分配，保证同一技能每次渲染稳定。

### 1.3 改动文件

- `web/app/src/lib/skill-covers.ts`
- `web/app/src/app/(dashboard)/skills/page.tsx`
- `web/app/src/components/skills/skill-editor.tsx`
- `pkg/agent/session.go`
- `web/app/public/skill-covers/LICENSE.md`
- `web/app/public/skill-covers/artifact-forge.svg`
- `web/app/public/skill-covers/call-graph.svg`
- `web/app/public/skill-covers/data-flow.svg`
- `web/app/public/skill-covers/diff-layers.svg`
- `web/app/public/skill-covers/doc-slice.svg`
- `web/app/public/skill-covers/matrix-scan.svg`
- `web/app/public/skill-covers/security-weave.svg`
- `web/app/public/skill-covers/terminal-grid.svg`
- `docs/change/202605211020-skill-card-covers/01-requirements.md`
- `docs/change/202605211020-skill-card-covers/02-current-state.md`
- `docs/change/202605211020-skill-card-covers/03-design.md`
- `docs/change/202605211020-skill-card-covers/04-verification.md`
- `docs/change/202605211020-skill-card-covers/05-delivery.md`
- `docs/change/202605211020-skill-card-covers/commands.md`

### 1.4 素材来源与许可证

素材来源为本任务原创生成的 SVG 几何封面，没有使用第三方图像、图库或外部 CDN。素材目录包含 `LICENSE.md`，声明为 CC0-1.0 公有领域贡献。

### 1.5 配置 / 接口 / 数据变更

- 配置变更: 无运行时配置变更。
- 接口变更: 无新增接口，无路径变更。
- 数据变更: 不新增数据库表或列；仅约定非 system 技能可在既有 `skills.config` jsonb 中保存可选 `cover` 字段。

### 1.6 是否需要回滚预案

需要。若浏览器验证发现布局或保存行为异常，可回滚本任务代码与素材文件。已写入数据库的 `config.cover` 是无害扩展字段，旧代码不会读取。

### 1.7 已知限制

- 本轮未实现图片上传或任意 URL 输入，自定义封面限定为仓库内置封面集合。
- 当前环境没有 Go 工具链，无法执行 `go build` 或 `gofmt`。
- 当前前端 `tsc` 被既有 graph 测试引用缺失阻断，无法取得全量通过结果。
- 本轮未启动浏览器进行症状级验证。

## 2. 闭环验收

| 验收项 | 状态 | 证据 |
| --- | --- | --- |
| 每个技能卡片有封面 | 代码完成，待浏览器确认 | `SkillCard` 使用 `getSkillCover(skill)` 和本地 SVG 背景 |
| 默认封面有限且稳定 | 代码完成，待浏览器确认 | `SKILL_COVERS` 固定 8 个，`getDefaultSkillCover()` 使用确定性哈希 |
| 非 system 技能可设置封面 | 代码完成，待浏览器确认 | `SkillEditor` 表单新增封面选择，保存到 `config.cover` |
| system 技能只读 | 代码完成，待浏览器确认 | 编辑器沿用 `readOnly`，封面按钮 disabled；后端仍拒绝 system 更新 |
| 素材入仓且不热链 | 已完成 | 8 个 SVG 位于 `web/app/public/skill-covers/`，引用路径为 `/skill-covers/*.svg` |
| 深色模式适配 | 代码完成，待视觉确认 | SVG 采用深色底色，卡片叠加深色遮罩 |
| 不破坏三视图编辑器 | 代码完成，待交互确认 | JSON 投影仍保留完整 `config`，SKILL.md 视图未改动 |

## 3. 验证证据

- `git diff --check` 通过。
- SVG 素材文件存在且轻量。
- `rg` 检查显示封面引用均为本地 `/skill-covers/*.svg`。
- `npx tsc --noEmit` 复跑后没有本任务新增类型错误，剩余失败为既有 graph 测试引用缺失。

## 4. 遗留问题

- 审核方需在具备 Go 工具链的环境执行 `gofmt`、`go build ./...`。
- 审核方需处理或确认前端既有 graph 测试引用缺失后复跑 `npx tsc --noEmit`。
- 审核方需进行浏览器症状级验证，尤其是保存封面后的 `config.cover` 和 Network 本地资源请求。

## 5. 上线建议 / 是否可发布

当前不建议直接标记为可发布。建议审核方完成以下验证后再发布：

1. `gofmt` 与 `go build ./...` 通过。
2. 前端类型检查或等价 CI 检查通过。
3. 浏览器中验证 `/skills` 默认封面、自定义封面、内置只读和深色模式。

## 6. 后续待办

- 如未来需要上传自定义图片，应另起任务设计上传、存储、尺寸压缩、权限和清理策略。
- 如后续添加更多技能分类，可扩展 `SKILL_COVERS` 或按分类配置默认封面权重。

## 7. 闭环结论

本任务的代码实现、素材入仓和交付文档已完成；受当前环境限制，编译和症状级验证未完全闭环。当前状态为「代码已就绪，等待审核方补充验证」。

---

## 8. 审核结论（Claude，2026-05-21）

本任务委派 codex 实现、Claude 审核。审核方已补完 codex 因环境受限未做的
验证（详见 04-verification.md 第 9 节）：

- 代码审核：`session.go`（CopySkill 补全 Config/TargetType）、`page.tsx`
  （卡片 header 改封面图 + 渐变蒙版）、`skill-editor.tsx`（封面选择器、
  `readOnly` 正确禁用）、`skill-covers.ts`（确定性哈希分配、cover id 校验）
  —— 实现与 03-design.md 一致，代码干净。
- `go build` / `go vet` / `tsc` / 镜像构建 / 部署 / 8 个封面素材服务 /
  `/skills` 页面 —— 全部通过。
- 素材 8 个 SVG 无外部引用、CC0 原创许可、轻量、暗色科技风协调。

**审核结论：通过，可发布。** server / frontend 已部署。剩余仅用户浏览器
目测（卡片封面显示、自定义封面保存、内置只读、深色模式），属 headless
环境固有无法覆盖项。
