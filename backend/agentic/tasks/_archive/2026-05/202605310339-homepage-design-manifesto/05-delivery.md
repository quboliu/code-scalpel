# 05 交付总结与闭环

## 文档信息

- Task ID: 202605310339-homepage-design-manifesto
- 需求标题: 首页新增「The Problem → The Fix」设计宣言版块
- 日期: 2026-05-31
- 状态: 已闭环

## 1. 变更说明

在首页 hero `</section>` 与「模块入口」版块之间，新增一段设计宣言 band：

- **结构**：居中 eyebrow「OUR THESIS / 我们的主张」+ 三栏布局（问题卡 ─ 连接箭头 ─ 解法卡）
- **The Problem 卡**：rose 配色（border-rose-100 / bg-rose-50/40）+ AlertTriangle 图标
- **The Fix 卡**：teal 配色（border-teal-100 / bg-teal-50/50）+ Sparkles 图标，正文 font-medium 略加强调
- **连接箭头**：白色圆形 + ArrowRight；窄屏旋转 90° 变上下指向，宽屏水平指向
- **响应式**：`lg:grid-cols-[1fr_auto_1fr]`，移动端竖排

### 涉及文件

- `web/app/src/app/page.tsx`：新增 manifesto `<section>`；lucide 导入补 `AlertTriangle`
- `web/app/src/lib/i18n.tsx`：新增 6 个 key（en + zh 各一套）
  - `home.manifesto.eyebrow / problemLabel / problemBody / fixLabel / fixBody`

## 2. 验证结果

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| AC-1 版块呈现 | ✅ | headless 截图：hero 下方出现双卡 + eyebrow |
| AC-2 视觉协调 | ✅ | 截图复用 rose/teal，与站点配色一致 |
| AC-3 双语 | ✅ | en/zh 两套 key 落地；curl 默认 locale 命中英文文案 |
| AC-4 不回归 | ✅ | `npx tsc --noEmit` exit 0；既有版块未改动 |

部署：`ops/rebuild.sh frontend`（仅热替换 frontend，不碰 DB）；
`curl http://192.168.67.3:3000/` 返回 200，页面含 The Problem / The Fix / caring about the design / Our thesis。

## 3. 闭环结论

需求已完整实现并部署，浏览器截图症状级验证通过。无遗留项。
