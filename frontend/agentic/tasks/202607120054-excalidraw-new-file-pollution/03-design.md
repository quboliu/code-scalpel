# 03 方案设计

## 根本解（双缺陷都修，一处共享层 + 一处引擎层）
1. **共享层不变量（修缺陷 B，惠及全编辑器）**：StudioShell 加载 effect 在 leafId 变化的**同步时刻**先 `commit('','external')` 清空，再异步加载真实内容——新编辑器实例永远以空内容挂载，装载完成后经 external 更新填充。external 不触发持久化（commit 的 external 分支直接 return），零误存风险。
2. **excalidraw 空场景语义（修缺陷 A）**：`sceneForExcalidrawUpdate` 对空白内容返回显式空场景 `{elements:[],appState:{}}`（清画布指令）；非空但解析失败的坏内容仍返回 undefined（不误清用户画布）——与 DrawioBoard 的 EMPTY_DRAWIO_XML 语义对齐。

## 否决的替代
- 只修 A 不修 B：装载窗口内画布仍会闪现旧图（且窗口内 onChange 仍可污染）。
- 只修 B 不修 A：任何后续路径给空内容（AI 清空、协同等）仍会静默跳过——守门缺陷必须堵死。

## 验证方案
- 单测：excalidrawScene.test.ts 四条（空串/空白/坏内容不误清/合法通过）。
- ST：D-7 先红（复现证据已留）后绿；D 组 + N 组全量回归（动了共享加载路径）；smoke。
- 存量处置：「测试」「GPM图」source 备份至任务目录后重置为空（用户明确其本应为空白新图；两文件创建至污染仅 24~27s，无真实创作内容）。

## 回滚
git revert 单 commit；无 schema 变更。
