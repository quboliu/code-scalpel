# 02 现状分析

## 接手时 worktree 已有改动（上一轮 agent）

上一轮已建立设计系统骨架（保留并扩展，不推倒）：

- `tailwind.config.js`：新增 `brand-50..900` 靛蓝色阶；`font-sans` 改 `Inter`；`boxShadow` 改 Linear 克制阴影（`hf` / `hf-hover` / `hf-lg` 重写 + 新增 `linear-sm/md/pop`）。
- `globals.css`：`:root` light token 全面 Linear 化（`--primary` 靛蓝 `231 56% 60%`、冷灰阶、`--accent` 浅靛蓝染、`--border #e4e7ec`、`--radius 0.5rem`）；新增 Inter 字体导入；新增 `@layer components` 的 `.kbd-light` / `.nav-item` / `.linear-card` / `.linear-row`。
- `ui/button.tsx`：primary 改靛蓝 + inset 高光 + `hover:bg-brand-600`；outline/secondary/ghost/link 改用语义 token。
- `ui/card.tsx`：圆角 `rounded-xl` → `rounded-[10px]`，边框实色。
- `i18n.tsx`：新增命令面板 `cmd.*` + `sidebar.menu` 文案（中英）。
- 新增 `components/layout/command-palette.tsx`：完整 ⌘K 命令面板（context provider + 浮层 + 分组 + 键盘导航），但**尚未接入外壳**。

## 关键发现

1. **页面已大量使用语义 token**：现有页面（HF 阶段已打磨）普遍使用 `border-border` / `bg-card` / `text-muted-foreground` / `bg-primary` 等 shadcn 语义类。这意味着上一轮的 token 替换已让**绝大多数页面自动继承** Linear 调色板——剩余手工工作量远小于「60 页从零重做」。

2. **外壳是横向顶栏**：`ImmersiveLayout` 渲染 `TopNavbar`（HF 风横向导航）。命令面板已写好但未 wire。

3. **Cody 吉祥物几何耦合**：`components/cody/Cody.tsx` 的虎皮鹦鹉以 fixed 浮层栖息在 navbar 左区，常量 `PERCH = { left: 210, top: 12 }`，依赖「主导航右对齐、左区留空」的布局前提。

4. **暖色泄漏分布**：`grep amber/yellow/orange` 命中 74 文件，但多数是**语义状态色**（warning 黄、diff 黄、error 红、success 绿）应保留；真正需清除的是**装饰/品牌性暖色基调**：
   - `login/register`：`bg-gradient-to-b from-amber-50/40`、prefill hint `amber`、链接 `text-amber-600`。
   - `top-navbar`：用户头像 `bg-gradient-to-br from-yellow-400 to-amber-500`。
   - `page.tsx`（landing）：tack 模块图标块 `amber`、品牌分隔渐变 `amber`、descriptor 蓝渐变、能力胶囊 `blue`。
   - 各核心页零星 amber 装饰（draft 徽章、热点图标等）。

5. **部署环境就绪**：docker 网络实际名 `csui_csui`（非 BRIEF 字面 `csui`）；`plantuml-server` 是该网络上的有效 alias；`csui-server` 在 `:8085`，返回真实数据（1 个 Go 项目 prometheus）；`:3011` 空闲；`Dockerfile` 多阶段 standalone，build 时 `NEXT_PUBLIC_API_URL` 内联。

6. **构建特性**：`tsconfig` include 含 `__tests__`，但 `next build` 不对未进入构建图的测试文件做致命 typecheck —— 实测 `next build` 在测试文件存在 TS 错误下仍 exit 0。

## 竞品 / 方向参考（Linear / Height / Raycast 亮色）

- Linear 品牌靛蓝 `#5E6AD2`（CTA）、accent violet `#7170FF`（链接/active）；亮色背景 `#f7f8f8`、surface `#f3f4f5`、卡面纯白 `#ffffff`、亮色分隔 `#d0d6e0` / `#e6e6e6`。强调「increased contrast + neutral appearance」，限制 chrome（强调色）在界面中的用量。
- 共性可落地模式：1px 边框承担分隔（阴影极轻）、键盘优先 + 命令面板（⌘K）、紧凑行高高密度列表、单一冷强调色、微妙 hover（浅染底）、focus 靛蓝 ring。
- 参考：linear.app/now/how-we-redesigned-the-linear-ui、mobbin.com/colors/brand/linear、design.hagicode.com/previews/linear.app/light。
