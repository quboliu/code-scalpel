I will execute `pwd` to find out the current working directory.
I will run a command to find the `_design-brief.md` file in the workspace to locate where the project files are.
I will run `ls -la /home/quboliu/.gemini/antigravity-cli/scratch` to see what folders exist in the scratch directory.
I will run a command to list the contents of the home directory `/home/quboliu` to see where the project files might be located.
I will run a command to find the `_design-brief.md` file inside the `/home/quboliu/WorkSpace` directory.
I will read the design brief file to understand the requirements and deliverables.
I will read the existing `CsvEditor.tsx` to understand the current frontend implementation.
I will read the existing `csv.ts` to see how the CSV serialization/parsing is implemented.
I will view the `use-space-file.ts` file to understand the autosave and revision/locking mechanisms.
I will search for `use-space-file.ts` using the find command.
I will read `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts` to inspect the hook.
I will find `service.go` in the repository to view its constants segment.
I will view the beginning of `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/pkg/api/space/service.go` to examine the constants.
### 1. 虚拟化选型与取舍坐标

在 Space 1MB 上限约束下，典型 CSV 规模在万行级（N×M ≤ 10k×20），四种架构的取舍坐标如下：
*   **自研 windowing**：0 依赖但面临动态行列宽高的 DOM 计算“泥潭”，边缘情况极易引起视口跳动，**拒绝**。
*   **glide-data-grid**：基于 Canvas 渲染，性能无上限，但 bundle 庞大、不支持 SSR，且完全脱离 DOM，无法应用系统的 CSS 变量与微动画，属于过度设计，**拒绝**。
*   **react-virtuoso**：对动态行高支持极佳，但对横向（列）虚拟化支持繁琐，在宽表场景下存在瓶颈，**拒绝**。
*   **推荐选型：`@tanstack/react-virtual`**。其 headless 设计仅计算偏移，完美支持行列双轴虚拟化；体积极小（~3KB），可无缝与原生 `<table>` 结合，确保极致视觉呈现与极低系统侵入性。

---

### 2. 数据模型

摒弃 O(N×M) 的全表克隆，采用**稀疏状态存储**：
*   内存核心状态定义为：`Map<number, Record<number, string>>` (即 `Map<rowIdx, { [colIdx]: value }>`)。
*   单元格编辑时仅针对局部 Path 进行 O(1) 级别的按需更新，彻底切断“单键按入触发全表克隆”的性能损耗链条。

---

### 3. 序列化与持久化策略

*   **编辑时机**：单元格 `onChange` 仅更新组件内部临时输入 State，不触发 parse；`blur` 或回车/Tab 确认时，更新稀疏模型并写入 `dirty-cell` 集合。
*   **延迟持久化**：将 `stringifyCsvContent` 的 O(全表) 串行化推迟到 `useSpaceFile` 的 1.5s 自动保存时执行，保证打字流畅度为 **O(1)**。
*   **行 ID 模型**：维持基于 index 的虚拟坐标以兼容无损 text 切换，不上报 PATCH 协议，保障乐观锁与后端整文件覆盖的逻辑闭环。

---

### 4. 交互模型

*   **编辑触发**：单击选中（亮色边框，激活键盘监听），双击或按 `F2` 进入 Live 编辑。
*   **Excel 键位**：支持方向键移动焦点，`Tab`/`Shift+Tab` 左右切换，`Enter` 确认并向下移动，`Esc` 放弃变更。
*   **视觉与高级**：通过 CSS `sticky` 固定首行与首列；表头边缘 Hover 激活列宽拖拽；集成 Clipboard API 截获粘贴事件，用本地 parser 解析后执行批量 O(1) 数据填充。

---

### 5. 性能边界与降级策略

*   **1k 行 (秒开)**：内存与渲染无感，提供完美的 Live 交互。
*   **10k 行 (极限体验)**：行列虚拟化消除 DOM 卡顿，1.5s 自动保存时的 stringify 移入 Web Worker 防止主线程卡顿。
*   **100k 行或体积 > 1MB (硬降级)**：直接拦截 Grid 模式，界面弹出清晰横幅，**强制回滚至 Monaco 纯文本模式**，阻止因内存溢出导致浏览器崩溃。

---

### 6. 变更面（前端）

*   `CsvEditor.tsx`：重构渲染层，引入 `@tanstack/react-virtual` 进行行列双重虚拟化，挂载键盘管理器。
*   `_lib/csv.ts`：新增 `sparseMapToCsvRows` 与反向转换辅助函数。
*   `_hooks/use-space-file.ts`：适配支持分段写入及防抖触发序列化。

---

### 7. 风险与回滚

1.  **首屏测量闪烁**：虚拟化初期高度未就绪导致短暂跳动。
2.  **大表复制粘贴拥堵**：大块数据 parse 导致短暂挂起。
3.  **Monaco 切换数据断层**：未持久化的局部 sparse 状态在硬切换时丢失。
*   **一句话回滚**：新版 CsvEditor 暴露相同 Props，出问题可一键切换为原双击 Table 渲染器。
