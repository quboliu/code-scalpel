# 05 交付总结与闭环

## 变更说明

全站品牌 logo 替换为新设计稿（金色书法标「刀锋字首 + 图谱脉络」），并放弃中文名。

### 资产（`web/app/public/`）

- `brand-icon.png`（1024² 白磁贴 app icon，navbar 标）
- `apple-touch-icon.png`（180²）
- `favicon.ico`（16/32 多尺寸）
- `brand-icon-512.png`（PWA 备用）
- `brand-wordmark.png`（横向透明金标，登录页/大图备用，本轮未接线）
- 删除旧 `favicon.svg`

资产由设计稿米底位图重建：抠净金标 → 合成到程序生成的白色圆角磁贴，白磁贴盖住封闭区
米色残留与投影光晕，规避 fuzzy 抠图瑕疵。

### 接线

- `logo.tsx`：内联渐变刀片 SVG → `<img src="/brand-icon.png" alt="Code Scalpel">`，保留 className 入参，navbar 仍 32px。
- `layout.tsx`：`metadata.icons` → `{ icon: '/favicon.ico', apple: '/apple-touch-icon.png' }`。

### 中文名

放弃。仓库本就无「码脉」，故零文本改动；品牌保持英文「Code Scalpel」全部不变。

## 闭环验收

- 已完成：全站 logo 替换、旧 favicon.svg 清除（404）、新资产 HTTP 200、`next build` 通过、
  容器热替换、3000 落地页截图确认 navbar 新 logo 生效。
- 已部署到 192.168.67.3:3000（commit 落地后）。

## 已完成项 / 未完成项

- ✅ navbar 标、favicon、apple-touch-icon 全部替换
- ✅ 放弃中文名（保持英文）
- ⏳（可选，待用户反馈）若嫌小尺寸偏淡：navbar 标调大 / 为 favicon 做「针尖特写」加粗版
- ⏳（可选）拿到原始透明/矢量件后同名替换资产无损升级；`brand-wordmark.png` 可接入登录页大 logo

## 备注

小尺寸偏淡是所选书法标的固有特性，非缺陷；已在 04 记录。

## 追加迭代（用户反馈「太淡」+ 要登录页大 logo）

- navbar 徽章增强：白磁贴加可见暖灰边框（`#E2DDD0`）+ 柔和投影，使其在白底「浮」出为
  独立 app 徽章；尺寸 32→40px（`top-navbar.tsx` h-8→h-10）。favicon/apple-touch/512
  同步重做（favicon 用带边框磁贴；apple-touch 改满幅白底方形供 iOS 自圆角）。
- 登录页大 logo：`login/page.tsx` 原 48px `<Logo>` 改为横向大金标
  `<img src="/brand-wordmark.png" className="mx-auto w-44">`（176px 宽），并移除未用的 Logo import。
- 验证：重建 3000，无头截图确认 navbar 徽章醒目、登录页大金标清晰无光晕。

## 再次迭代（用户仍反馈「太淡」→ 加粗加大线条与点）

- 试过直接形态学 Dilate 膨胀：小尺寸变粗，但大尺寸会把金标高光一并外扩 → 发糊洗白，不可用。
- 改用 **B6 加粗法**：对金标 alpha 做 `Dilate Disk:6` 得胖轮廓 → 填浓金 `#D98A00` →
  原图叠顶保留 3D 高光。结果浓郁实金、笔触粗壮、圆点更显，且**大小尺寸都干净**。
- 全套资产（brand-icon / brand-wordmark / favicon.ico / apple-touch / 512）统一用 B6 重做；
  代码无改动（logo.tsx / login 已指向同名资产）。
- 验证：重建 3000，无头截图确认 navbar 金标浓郁清晰、登录大金标加粗优雅。

## 灰标 favicon（用户要求浏览器标签页图标用单色版 + 完整灰 + 更2D + 更粗）

- 源：灰色单色版标。处理：灰度阈值 88% 抠笔触轮廓（避开 3D 高光与投影）→ 填均匀炭灰
  `#3F4247`（彻底去 3D 渐变，纯 2D）→ Dilate Disk:20 加粗 → 透明底 favicon.ico（16/32/48）。
- 仅替换浏览器标签页 favicon；navbar 金徽章、登录大金标、apple-touch（金标白底）保持不变。
- 新增 `public/brand-mark-gray.png` 留存灰标资产。
- 验证：线上 `/favicon.ico` 200、含 16/32/48；渲染确认 32px 粗壮清晰、扁平炭灰 2D。

## favicon 改回 3D 质感单色版（用户反馈扁平版太糊、无质感）

- 扁平 2D 灰标在 16px 糊成噪点且无质感，弃用（删 brand-mark-gray.png）。
- 改用 **3D 单色版**：仅四角 floodfill 抠米底→透明，**保留金属明暗 3D 质感**（不阈值压平）；
  Lanczos 降采样 + 轻 unsharp 提锐，做 favicon.ico（16/32/48），新增 `brand-mark-mono.png` 留存。
- 取舍：3D 版 32px 质感好；16px 因细节挤进小像素偏噪点，属该标固有限制，用户接受（现代浏览器多用 32px+）。
- 仅换 favicon；navbar 金徽章、登录大金标、apple-touch 不变。验证线上 /favicon.ico 200 含 16/32/48。

## favicon 最终：针特写简化版（用户反馈整标 16px 太细看不清）

- 整标因太宽，16px 下每笔变细看不清。改用「针 + 起笔」局部特写：从 3D 单色标精确裁出
  手术针（刃+针眼），排除下方游离珠，居中放方形（留 ~18% 边），保留 3D 质感。
- Lanczos 降采样 + 轻 unsharp 做 favicon.ico（16/32/48），新增 `brand-favicon-needle.png` 留存。
- 效果：32px 清晰可辨是带针眼的手术针、16px 认得出对角针形，清爽有质感。
- 仅换 favicon；其余资产不变。验证线上 /favicon.ico 200 含 16/32/48。

## 最终统一：采用加粗简化新 app 图标（用户提供「更大更合理」版）

- 用户提供一枚加粗、简化、占比更大的新 app 图标（白圆角磁贴 + 金色 C+针+三珠），
  小尺寸友好。决定统一替换**所有方形图标槽位**，消除多版本不一致：
  - 抠出纯金标（`-fuzz 18% -transparent white`）→ 合成到干净白圆角磁贴
  - `brand-icon.png`（navbar 徽章，+边框+投影）、`favicon.ico`（16/32/48）、
    `apple-touch-icon.png`（满幅白底 180）、`brand-icon-512.png` 全部用新标
  - 新增源 `brand-mark-gold-bold.png`；删除被取代的 `brand-favicon-needle.png`、`brand-mark-mono.png`
- 登录页横向大金标 `brand-wordmark.png` 保持不变。
- 验证：重建 3000，navbar 截图 + favicon 渲染确认 navbar 徽章醒目、favicon 32/16px 均清晰可辨。
