# 01 需求分析

## 文档信息

- Task ID: 202606040225-composer-diagram-preview-bugfix
- 需求标题: 修复 Composer `@` 浏览图集时预览破图
- 日期: 2026-06-04
- 负责人: Codex

## 1. 需求背景

用户在 Cody Composer 中通过 `@` 打开“浏览全部”并切换到 Diagram set 时，右侧预览区域出现破图图标。用户提供截图 `/home/quboliu/WorkSpace/DataVolume/pics/PixPin_2026-06-04_14-24-09.png`，截图中图集标题和源码正常，但缩略图区域显示浏览器原生破图图标与 alt 文本。

## 2. 目标与非目标

### 2.1 目标

- 修复 BrowseModal 的 Diagram set 预览破图问题。
- 用真实页面复现并采集 DOM、网络请求、console error、截图证据。
- 保持上一任务已经修好的 `@` 资源可见性和弹层白底行为。

### 2.2 非目标

- 不重构图集渲染引擎。
- 不新增图集详情接口。
- 不处理 drawchat 独立引用水合逻辑。

## 3. 用户故事

1. 作为 Cody 用户，我希望在 `@` 浏览全部里选择 Diagram set 时，右侧预览不要显示破图。
2. 作为 Cody 用户，我希望有可用缩略图时能看到缩略图；没有有效缩略图时至少能看到源码预览，不出现坏掉的图片。

## 4. 输入与输出

- 输入: Cody Composer `@` → Browse all → Diagram set → 选择某图集。
- 输出: 右侧预览区正确显示图集标题、engine、可用缩略图或源码预览。

## 5. 影响范围

- `web/app/src/components/composer/BrowseModal.tsx`
- Cody/doc registry 里 diagram set meta 的 `thumbnail`/`source` 传入
- 前端 API wrapper 与图集列表响应字段

## 6. 约束条件

- 必须遵守调试纪律，用真实证据定位；不得凭截图猜测直接改。
- 代码变更前必须完成 01/02/03。
- 验证必须包含真实页面截图和 DOM/网络证据。

## 7. 风险点

| 风险点 | 影响 | 应对 |
| --- | --- | --- |
| 错误处理只隐藏破图但真实缩略图仍不可访问 | 用户看不到可用缩略图 | 记录网络请求与 image naturalWidth，区分隐藏和修 URL |
| 误改 thumbnail URL 影响 Market/Studio | 其它预览回归 | 只改 Composer BrowseModal 或复用已有 URL 解析工具 |
| 非图片 thumbnail object key 仍被当图片渲染 | 破图继续存在 | 加回归测试和真实页面验证 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 真实复现 | 修复前能用真实页面复现破图，并记录 img src/currentSrc/naturalWidth/network |
| AC-2 | 预览不破图 | 修复后同一路径截图中不再出现破图图标 |
| AC-3 | 源码兜底 | 图集源码仍可见 |
| AC-4 | 无运行时错误 | console error 为 0 |

## 9. 结论

进入现状分析与方案设计。当前高概率方向是 thumbnail 字段不是浏览器可直接访问 URL，但需用真实 DOM/网络证据确认。
