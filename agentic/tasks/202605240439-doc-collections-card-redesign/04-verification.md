# 04 - 验证与部署记录（PR1）

- Task ID: 202605240439-doc-collections-card-redesign
- 日期：2026-05-24
- 范围：PR1（纯前端零 schema）

## 一、改动文件清单

| 文件 | 类型 | 改动 |
|---|---|---|
| `web/app/src/lib/tag-color.ts` | 新增 | `tagColor(name)` / `coverGradient(seed)` / `extractFirstParagraph(md, max)` / `firstEmoji(s)` — FNV-1a hash + HSL 10 色板 + 摘要抽取 + emoji 识别 |
| `web/app/src/__tests__/doc-collections/tag-color.test.ts` | 新增 | 17 个 test：hash 稳定、case-insensitive、非碰撞、摘要 H1 跳过、code fence 跳过、blockquote/list 跳过、inline markdown 标记去除、link label 保留、长度截断、emoji 抽取 |
| `web/app/src/app/(dashboard)/doc-collections/page.tsx` | 重写 | DocCard Hero 卡（88px 渐变 + 40px emoji + 标题/framework/摘要/带色标签/lucide icon meta）+ TagPill 顶部多选 OR + 折叠 + 卡片标签可点击 + sticky header + Tooltip hover preview |

## 二、自动验证

### 2.1 单测

```bash
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app
npx vitest run
```
结果：✅ **14 文件 / 100 case 全过**（原 81 + 新增 17 + 上次合并 task-services 的 2 = 100）

### 2.2 TypeScript

```bash
npx tsc --noEmit
```
结果：✅ exit=0（services-i18n.test.tsx 有 2 个 type warning 是上次合并 feat-task-services-en 引入的债，与本任务无关；不阻塞编译）

### 2.3 部署

```bash
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/deployments
docker compose up -d --build frontend
```
结果：✅ frontend Started

### 2.4 路由可达

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/doc-collections
```
结果：✅ `200`

## 三、未做的自动验证（说明原因）

- **DocCard 渲染断言**：UI 视觉无法用代码断言；交由用户浏览器实测
- **Tooltip hover preview**：依赖鼠标交互，自动化复杂；交由用户实测
- **多选 OR 过滤实际效果**：依赖真实文档数据，本地 mock 不充分；交由用户实测

## 四、用户浏览器症状级验证清单

在 `http://192.168.67.3:3000/doc-collections`：

| 优先级 | 项 | 期望 |
|---|---|---|
| **P0** | 卡片封面 | 顶部 88px HSL 渐变色块 + 40px Emoji 居中（无 icon 用 title 首字符）；不同 doc 渐变颜色不同 |
| **P0** | 标签 pill 配色 | 卡片上和顶部 tag bar 同 tag 颜色一致；不同 tag 颜色不同 |
| **P0** | 多选 OR 过滤 | 点击多个 tag pill 都高亮；列表显示「至少含一个选中 tag」的 doc；底部出现「已选 N 个 · 清空」按钮 |
| **P0** | 卡片标签点击 | 卡片上 #tag 点击 → 该 tag 加入顶部 filter 高亮态 + 平滑滚到页面顶部 |
| **P0** | 顶部 sticky | 滚动列表时 header（标题+搜索+tag bar）始终吸顶，背景磨砂玻璃 |
| **P1** | 标签折叠 | tag 数 >12 时尾部出现「+N」按钮，点击展开全部；展开后变「收起」 |
| **P1** | hover preview tooltip | 鼠标停在卡片 ≥500ms → 弹出 markdown 前 600 字预览 |
| **P1** | 摘要首段 | 卡片标题下显示 framework + markdown 第一段（≤80 字），去掉 H1/列表/代码块 |
| **P1** | 元数据 icon | 日期 / 字数 / 模块数前各有 Calendar / FileText / Layers 小图标，替代原 `·` |
| **P2** | dark mode | 切深色后渐变 + 标签色仍和谐（HSL 已为 light/dark 各预置一组亮度） |
| **P2** | 卡片 hover 抬起 | `hover:-translate-y-1` 微动 + 投影加深 |
| **P3** | 文档详情页（不动） | 点卡片跳详情页正常；详情页 TagInput 编辑功能不回归 |

## 五、回滚

单 commit `git revert <hash>` 即可。无后端 / DB / 配置耦合。
