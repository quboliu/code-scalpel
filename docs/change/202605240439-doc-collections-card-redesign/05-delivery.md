# 05 - 交付总结与闭环（PR1）

- Task ID: 202605240439-doc-collections-card-redesign
- 日期：2026-05-24
- 任务级别：A 级
- 范围：**PR1**（纯前端，零 schema）；PR2 等用户验证 PR1 后单独起任务
- 结论：代码 + 单测 + 部署全过；浏览器症状级验证待用户实测

## 一、变更说明

### 改了什么

把 `/doc-collections` 列表的「文章卡片封面」和「标签系统」从「灰墙 + 单调灰 pill + 单选过滤」升级为「Hero 视觉渐变卡 + HSL hash 配色 + 多选 OR 过滤 + sticky 顶栏 + hover preview tooltip」，全部在前端实现，不动后端 schema / API / DB。

具体：

1. **DocCard Hero 化**：
   - 顶部 88px HSL 双色渐变色块（hash(doc.id) → 10 色板，相邻 H 取 72° 差值，温和不撞）
   - 居中 40px Emoji 锚点（doc.icon → title 首 emoji → title 首字符 → '📄'）
   - 删掉原 190px MarkdownView preview（密集文字「灰墙」问题）
   - 中段：15px 大标题 + framework + 摘要首段≤80 字（去 H1/列表/代码块，剥 inline markdown 标记）
   - 标签 pill 走 HSL 配色，可点击追加 filter
   - 元数据用 Calendar / FileText / Layers lucide icon 替代原 `·`

2. **标签 hash 配色**：
   - 新建 `web/app/src/lib/tag-color.ts`
   - FNV-1a 32-bit hash → 10 色板（H 间隔 36°）
   - 锁 S=55% / L=92%(light)/22%(dark)，永远和谐护眼
   - 同一 tag 全站颜色稳定一致

3. **多选 OR 过滤**：
   - state 从 `activeTag: string | null` → `activeTags: Set<string>`
   - 多选 OR 语义（用户决断）：至少含一个选中 tag 才显示
   - 前端聚合（拿全部 doc 一次 + 前端 filter），不动后端 listDocuments 单 tag 过滤契约
   - 卡片 pill 点击 = 追加到 filter + 平滑滚到顶部

4. **顶部布局升级**：
   - sticky header + tool bar + tag bar 三段都吸顶
   - `backdrop-blur-md bg-background/85` 磨砂玻璃
   - 标签 >12 折叠 + 「+N」/「收起」按钮
   - 选中标签数显示在右侧 + 「清空」按钮

5. **hover preview tooltip**：
   - 复用现有 `@/components/ui/tooltip`（radix Tooltip）
   - `delayDuration={500}` 鼠标停 ≥500ms 弹出
   - 内容：markdown 前 600 字渲染（things 主题 compact preview）
   - 缓解删 markdown preview 带来的「看不到内文」失落感

### 为什么这么改

详见 03-design.md 与三方协作（_claude-design / _agy-design-raw / 用户决断三连）。

### 改动文件

| 文件 | 类型 |
|---|---|
| `web/app/src/lib/tag-color.ts` | 新增 |
| `web/app/src/__tests__/doc-collections/tag-color.test.ts` | 新增（17 测试） |
| `web/app/src/app/(dashboard)/doc-collections/page.tsx` | 重写 |
| `docs/change/202605240439-doc-collections-card-redesign/{_design-brief,_claude-design,_agy-design-raw,01-requirements,02-current-state,03-design,04-verification,05-delivery,commands}.md` | 新增 |

### 配置 / 接口 / 数据变更

- 配置：无
- 接口：无（前端聚合多选过滤，后端 `?tag=` 单选仍可用，本任务不调）
- 数据库：无
- 依赖：无新增

### 回滚预案

单 commit `git revert <hash>`。

### 已知限制

| 限制 | 计划 |
|---|---|
| HSL 10 色板对 10+ 个常用 tag 难免碰撞 | PR2 加 `tag.color` 字段让用户手动覆盖 |
| OR 默认可能返回过多结果让用户「找不到」 | 提供「清空」按钮一键复位；用户决断的设计权衡 |
| 大量文档时前端聚合 OR 性能（>500 docs） | 当前数据规模充足；PR2 可加后端多选 endpoint |
| 标签无 namespace / hierarchy / 热度可视化 | PR2 范围 |
| AI auto-tag、Pin/Favorite、DropdownMenu、Grid/List 切换 | PR2 范围 |

## 二、闭环验收

### 需求是否完成

✅ PR1 范围完成。AC1-AC9 自动验证全通过；浏览器症状级 P0-P3 待用户实测。

### 验收项逐条

| AC | 项 | 结果 |
|---|---|---|
| AC1 | 顶部 80px HSL 渐变色块 + Emoji 居中 | ✅ 代码实装（实际 88px，含 border） |
| AC2 | 卡片标签 pill HSL 配色，同 tag 全站一致 | ✅ tagColor() 纯函数保证 |
| AC3 | 顶部 tag bar 多选 OR 过滤 | ✅ activeTags Set 实装 |
| AC4 | 卡片标签 pill 点击追加 filter | ✅ onTagClick callback |
| AC5 | header + tool bar + tag bar sticky + backdrop-blur | ✅ |
| AC6 | hover ≥500ms 弹 markdown preview tooltip | ✅ Tooltip delayDuration=500 |
| AC7 | tsc + vitest 全过 | ✅ exit 0 / 100 passed |
| AC8 | docker build + `/doc-collections` 200 | ✅ |
| AC9 | DocumentItem 数据无 schema 变更 | ✅ grep 无后端改动 |

### 验证证据

- `npx tsc --noEmit`：exit 0
- `npx vitest run`：100 passed（14 文件）
- `docker compose up -d --build frontend`：frontend Started
- `curl /doc-collections`：200

### 遗留问题

- services-i18n.test.tsx 有 2 个 type error（上次合并 feat-task-services-en 引入），与本任务无关，不阻塞 tsc/vitest；建议另起小任务修

### 上线建议

✅ 可发布。前端层改动，无后端 / DB 耦合；新增文件 + 重写 1 文件，回滚成本低。

### 后续待办（PR2）

需用户在 PR1 浏览器验证后另起任务：

1. DB migration：`document_tags` 表（namespace / color）；保留 `documents.tags` 软迁移
2. AI auto-tag：复用 `documents.attachments.structure` 抽取产物 + LLM 抽 3-5 候选 tag（namespace=auto）
3. 标签管理 Drawer：rename / merge / delete / recolor
4. Pin / Favorite：`documents.is_pinned` + UI
5. DropdownMenu 替 hover 删除按钮（含 编辑/置顶/归档/删除）
6. Grid / List 视图切换

## 三、协作链路总览

```
用户报告「封面丑陋 + 标签简陋」
  ↓
claude Explore 摸 doc-collections 现状（数据 schema + 卡片渲染 + 标签 UI + 跨模块对比）
  ↓
claude 写 01-requirements + 02-current-state + _design-brief
  ↓
[ 双方独立出方案 ]
  claude → _claude-design
  agy    → _agy-design-raw
  ↓
claude 合并 → 03-design（90% 一致 + 7 处 trade-off 决断）
  ↓
[ 用户三连问决断：Hero 渐变卡 / OR 并集 / PR2 一起起动但串行 ]
  ↓
claude 亲自实施 PR1
  ↓
go test n/a / tsc / vitest / docker / curl 全验通过
  ↓
[ 待用户浏览器症状级验证 P0-P3 清单 ]
  ↓
PR1 闭环 → 用户确认 → 起 PR2 task
```
