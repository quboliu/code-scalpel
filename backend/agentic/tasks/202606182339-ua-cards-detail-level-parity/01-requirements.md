# 需求分析

## 背景

Understand Anything 原生有 detail level 控制：文件视图用于架构级依赖，类/函数视图用于更细代码结构。Cards 当前 Header 中显示 `Detail: Medium`，但点击只执行 fit view，并没有改变图谱粒度。这是一个明显的伪功能，也不符合 UA 对标目标。

## 目标

- 将 Cards 的 Detail 控制升级为真实可见粒度预设。
- 预设映射到现有节点类型事实源，不新增第二套可见性逻辑。
- 支持 UA 式两档：
  - File：文件级架构视图，看 package / file，不直接铺开符号。
  - Symbol：代码结构视图，看 package / file / symbol，并在 package 详情内展开可渲染符号。
- 保留现有节点类型 filter，可与 detail level 共同使用；当用户手动形成非预设组合时显示 custom 状态。
- 桌面 Header 和移动 Drawer 都能使用同一套 detail level 控制。

## 非目标

- 不照搬 UA 的 class/function 类型，因为 Cards 的图谱事实源是 package/file/symbol。
- 不改后端图谱生成。
- 不改变 package drill、zoom expand 和已有节点类型 filter 的底层逻辑。

## 用户故事

- 作为读图用户，我希望能一键切换粗粒度和细粒度，而不是逐个开关节点类型。
- 作为性能敏感用户，我希望在大图上可以先看 package/file，必要时再打开 symbol。
- 作为移动端用户，我希望 drawer 中也能切换同样的细节层级。

## 输入输出

- 输入：detail level 按钮点击。
- 输出：`filters.nodeKinds` 被设置为对应预设，进而影响当前可见节点和边。

## 影响范围

- Cards filter hook。
- Cards Header。
- Cards Mobile Controls。
- Cards locale。
- Cards detail level 纯函数和测试。
- 真实前端验证。

## 约束

- 继续复用 `filters.nodeKinds`，避免第二套 detail 可见性。
- 用户手动 toggles 仍然可用。
- Detail 控制只改变 node kind 预设，不修改 layer / complexity / edge category。

## 风险

- Detail 预设与现有节点类型 filter 并存，可能产生 custom 状态。
- 如果替换原按钮时丢掉 fit view 入口，会影响已有操作习惯。

## 验收

- Header 不再显示假的 `Detail: Medium`。
- Header 显示 File / Symbol 两段 detail 控制。
- 点击 File 后 file 节点显示、symbol 节点隐藏。
- 点击 Symbol 后，在 package 详情内显示可渲染符号节点，边也按同一有效可见集计算。
- 移动 drawer 中也能看到同一组 detail 控制。
- 原 fit view 入口仍存在。
- 单元测试、类型检查、lint、构建通过。
- 3000 部署后真实页面验证 console error 为 0。
