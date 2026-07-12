# 02 现状分析（根因链 + 起源考古 + 全类型排查矩阵）

## 根因链（双缺陷叠加）
1. **缺陷 B（污染入口）· 共享层竞态**：编辑器按 `key={node.id}` 重挂载（CanvasPane:518），但 `content` 是异步加载的（StudioShell 加载 effect：`store.getContent(...).then(c => commit(c,'external'))`）——新 ExcalidrawBoard 挂载瞬间 `initialValue` 仍是上一文件内容，postgresql 场景直接进了新文件画布。
2. **缺陷 A（守门缺陷）· 空值静默降级**：异步加载完成后空内容 `commit('','external')` 到达，`sceneForExcalidrawUpdate('')` 因 `JSON.parse('')` 失败返回 undefined，ExcalidrawBoard 外部更新 effect `if (!scene) return`（:87）**静默跳过**——空文件永远清不掉画布残留。
3. **落库**：用户任何画布操作 → onChange（applyingExternal 50ms 后已释放）→ 序列化旧元素 → `commit('user')` → 800ms debounce → PATCH 写入新文件。DB 证据 delta 24~27s。

## 起源考古
- 两处缺陷均自 **2026-07-01 `04f63f2 feat(studio): 迁入 v2 Studio`** 与生俱来（git show 证实当日版本已含 `if (!scene) return` 与不清空的异步加载）；`99c1967`（07-11 NaN 修复）未引入亦未触及。
- **为何 11 天无人发现**：07-01/07-04 的「新建」文件落库 110~4801 字节——大概率同样被污染，但当时画布上一文件都是小图，污染内容小到看似随手涂鸦，低于感知阈值。07-11 用户建 37KB 大图后，07-12 新建文件全部变成显眼大图，症状才显形。**bug 从 v2 上线第一天就在产线持续污染。**

## 为什么会犯（工程归因）
1. excalidraw 装载双路语义不一致：mount 走 initialData（空 → 空画布 ✅），运行时走 updateScene（空 → 静默跳过 ❌）——「空值 = 无操作」的静默降级反模式。
2. 共享层缺不变量：「新编辑器实例绝不带旧内容挂载」没人负责；DrawioBoard 作者单独防了空值（EMPTY_DRAWIO_XML），说明问题被局部感知过但未上升为共享层规则——正是「同一问题回共享组件做根本解」纪律要防的散点打补丁。
3. 测试盲区：D 组钉了「流污染」（D-1）没钉「内容残留污染」；excalidraw 是 canvas 渲染，DOM 断言不可达、冒烟截图看不出「这张图不该在这」。

## 全编辑器类型排查矩阵
| 编辑器 | key 重挂载 | 空内容外部更新 | 结论 |
|---|---|---|---|
| ExcalidrawBoard | ✅ node.id | ❌ `if (!scene) return` 跳过 | **中招（本案）** |
| DrawioBoard | ✅ node.id | ✅ 挂载(:164)与更新(:248)均显式映射 `EMPTY_DRAWIO_XML` | 免疫 |
| MarkdownEditor(CM6) | ❌ 无 key | ✅ 外部 value 变化无条件整文 dispatch 替换（:81-91，含空串） | 免疫 |
| dsl textarea | —（受控） | ✅ `value={value}` 受控 | 免疫 |
| 各预览组件 | — | 无 onChange→保存路径 | 无污染面 |
| 残留 save timer | — | 闭包捕获调度时的 leaf+content，不读 ref | 不跨文件 |

缺陷 B（挂载竞态窗口内打字/画图）理论上影响所有编辑器，修复后统一消除。
