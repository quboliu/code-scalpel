# 01 - 需求分析（S 级简化）

- Task ID: 202605231236-space-scroll-isolation
- 日期：2026-05-23

## 现象

用户在 3000 上用 Space（`/codesets/<id>/space`）时，**左侧文件树侧边栏和右侧编辑器没有分离**：任意位置滚动鼠标滚轮 → 整页一起滚（含左侧树）。期望是两栏各有独立 scroll container、互不影响。

## 根因

`web/app/src/components/layout/immersive-mode.tsx:56` 的 `isFullWidthPath` 只命中 `files / graph / graph-db`，**漏 `space`**。Space 路由因此走默认 `<main>` 分支：

```
mx-auto w-full max-w-[1440px] flex-1 min-h-0 overflow-auto px-5 py-6
```

整个 `<main>` 一个 `overflow-auto` 容器 + 居中 + 内边距，所有内部子元素的 `h-full / flex-1 / min-h-0` 全部被这个外层 overflow 接管。结果：page 级单一滚动条 → 滚轮事件作用在整页。

L55 注释甚至已经显式说明这个 bug pattern：「导致 `<main>` 不是 flex 容器、子布局 flex-1 失效、编辑器高度塌缩。」—— 但当时没把 space 加进去。

## 修法

`isFullWidthPath` 加 `segments.includes('space')`。一行改动 + 4 行解释注释。

修复后 Space 走 immersive 分支的 `<main>`：

```
flex flex-1 flex-col overflow-hidden px-2 pb-2
```

flex 容器 + overflow-hidden → SpaceShell `h-full min-h-0 flex` 链路接通，左侧 aside / 右侧 section / 内部 editor 各自的 `overflow-auto / overflow-hidden` 才生效，得到独立滚动。

## 验收标准

1. tsc 通过
2. frontend 容器重 build + 部署成功
3. 浏览器里：
   - 左侧文件树长时只树滚，编辑器内容不动
   - 右侧编辑器内容长时只编辑器滚，文件树不动
   - 页面级（外层）**没有**滚动条

## 任务级别

S 级（单一文件单行改动 + 注释；S 级文档要求：01 + 05）。
