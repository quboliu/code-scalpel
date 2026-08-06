# 05 交付总结与闭环

## 变更说明
- `src/components/studio/StudioShell.tsx`：切文件加载 effect 首行同步 `commit('','external')`——共享层不变量「新编辑器实例绝不带上一文件内容挂载」，全编辑器统一受益（缺陷 B 根治）。
- `src/components/studio/editors/excalidrawScene.ts`：`sceneForExcalidrawUpdate` 空白内容返回显式空场景（清画布指令），非空坏内容仍不误清——与 DrawioBoard 的 EMPTY_DRAWIO_XML 语义对齐（缺陷 A 根治）。
- 新增 excalidrawScene.test.ts 单测 4 条；ST D-7 红钉→修复→转绿留回归；COVERAGE 登记闭环。

## 起源与教训（用户点名的「为什么会出现」）
- 双缺陷自 2026-07-01 v2 Studio 迁入即存在，非近期回归；11 天未被发现是因为污染内容一直是小图（低于感知阈值），07-11 出现 37KB 大图后症状才显形——**上线以来新建 excalidraw 一直在被污染**。
- 工程归因：①「空值=无操作」静默降级反模式（mount 与 update 两条装载路语义不一致）；② 共享层不变量缺位，drawio 作者局部防过空值但未上升为共享规则（散点打补丁反面案例）；③ 测试盲区——D 组钉了流污染没钉内容残留，canvas 渲染让冒烟截图失明。

## 闭环验收
红钉复现 → 双根治 → 单测 4/4 + check 649/649 → 部署 → D+N 组 6/6 → smoke → 存量备份重置。**已闭环**。

## 全类型排查结论（用户点名）
drawio（显式空 XML 映射）/ markdown CM6（无条件整文替换）/ dsl textarea（受控）/ 预览类（无保存路径）均免疫缺陷 A；缺陷 B 的挂载竞态窗口理论上波及全编辑器，已由共享层修复统一消除。
