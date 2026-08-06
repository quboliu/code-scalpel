# 05 交付总结与闭环

## 文档信息

- Task ID: 202606211425-hf-codeset-detail-shell
- 需求标题: CodeSet 详情 Shell HF 化重构
- 日期: 2026-06-21
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 将 codeset detail `layout.tsx` 改为 HF model-detail 式实体头：面包屑/返回、代码集名称、语言 `Tag`、可见性、source、更新时间、短 ID、右侧 Graph/Files 快捷操作。
- 将 layout tab nav 改为 HF active pill：active `bg-black text-white`，inactive 中性灰 + hover 背景；所有 tab href 和 active 逻辑保留。
- 将 overview `page.tsx` 改为紧凑 HF 白底卡片：分析/上传操作区、统计卡、产物状态、项目画像、时间线空状态和 job 标签。
- 将 `_components.tsx` 的共享卡片、tab button、timeline/run/artifact/evidence/feedback/top nav/quick link 视觉收敛为白底、中性边框、黑 active pill；导出和 props 签名不变。

### 2. 为什么这么改

- 满足用户“借皮不借骨”的 HF 化要求，只改 shell presentation，不改业务逻辑。
- 与已 HF 化的 codesets 列表页和 `docs/hf-design-system.md` 保持一致。
- 去除 amber/yellow 主题倾向，保留红/绿/蓝状态语义。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` | 修改 | HF 实体头、tab nav、内容容器样式 |
| `web/app/src/app/(dashboard)/codesets/[id]/page.tsx` | 修改 | overview HF 化、`Tag`/`EmptyState` 复用、双语补齐 |
| `web/app/src/app/(dashboard)/codesets/[id]/_components.tsx` | 修改 | 共享展示组件视觉统一，导出兼容 |
| `agentic/tasks/202606211425-hf-codeset-detail-shell/*` | 新增 | 仓库纪律要求的任务文档和命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 未修改配置文件。

#### 4.2 接口变更

- 是否有: 无。
- 详情: 未修改 API 请求、响应或 query key 契约。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 未修改数据库、存储或数据结构。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案，因为 layout shell 包裹所有 codeset 子页。

#### 5.2 回滚方式

- 回退本任务对三个 shell 文件的修改即可恢复旧视觉；无数据迁移或配置回滚。

### 6. 已知限制

- 未运行 build/npm/docker，真实编译和浏览器截图需 reviewer 后续执行。
- 未修改 tab 内容页；若某些内容页本身视觉不 HF，本任务不处理。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| layout HF model-detail frame | 是 | 实体头 + 黑色 active pill tab nav 已实现 |
| page overview HF 化 | 是 | 操作区、统计、产物、画像、时间线收敛到 HF 白底密排 |
| `_components.tsx` 兼容 harmonize | 是 | 导出清单不变，仅视觉 class 调整 |
| 保留所有 tab/link/functionality | 是 | 静态检查确认 href、active 特殊路由、query/mutation/UploadDialog 均保留 |
| 不跑 docker/build/npm、不 commit | 是 | 未执行相关命令，未提交 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 是 | `layout.tsx` 已有实体头、语言 Tag、可见性、key meta、右侧操作、HF tab nav |
| AC-2 | 是 | `rg` 确认 8 个 tab href 和 graph/agent 子路由 active 逻辑保留 |
| AC-3 | 是 | overview 查询、mutation、分析选项、上传弹窗、产物重跑、画像和时间线代码保留 |
| AC-4 | 是 | 新增展示文本使用 locale 分支；原 i18n key 继续使用 |
| AC-5 | 是 | `_components.tsx` export 清单静态检查与改动前一致 |

### 9. 验证证据汇总

- `git diff --check`: 通过。
- `git diff --name-only`: 应用代码只包含三个指定 shell 文件。
- `rg "amber|yellow|variant=\"warning\"|getStatusColor"`: 三个目标文件无匹配。
- `_components.tsx` 导出清单: 名称保持不变。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 未做真实构建和截图 | 可能遗漏 TSX/响应式/滚动问题 | 是，上线前需要补 | reviewer 按用户计划 build/deploy/screenshot detail 页和多个 tab |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 静态层面可进入 reviewer 构建和视觉验收；构建与截图通过后再发布。
- 发布条件: build 通过、console error 0、detail/graph/files/space/overview 多视口截图无明显遮挡或滚动异常。
- 灰度建议: 前端 shell 变更，可先在测试环境验证中英文和长名称 codeset。
- 监控观察点: route 切换、graph/files/space 滚动、upload dialog、analysis mutation、artifact rerun toast。

### 12. 后续待办

- reviewer 执行 build/deploy/screenshot。
- 如截图发现满屏 tab 高度问题，只回调 layout content padding/overflow，不触碰 tab 内容页。

### 13. 最终结论

- 本次任务是否闭环: 在用户禁跑 build/npm/docker 的约束内已完成实现和静态闭环。
- 如未闭环，阻塞点: 无实现阻塞；真实构建和症状级验证由 reviewer 后续完成。
