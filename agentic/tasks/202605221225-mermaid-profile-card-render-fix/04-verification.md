# 部署与验证

## 构建与测试

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| GraphRenderer 组件回归测试 | `npm run test -- --run src/__tests__/components/graph-renderer.test.tsx` | ✅ 通过，3 个测试通过 |
| 前端生产构建 | `npm run build` | ✅ 通过 |
| Docker 部署 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | ✅ 前端镜像重建并启动成功；compose 同时重建/重启了 server 与 frontend |

## 症状级验证

### 用户截图确认

已查看用户提供的截图：

```text
/home/quboliu/WorkSpace/DataVolume/tmp-to-test/PixPin_2026-05-23_00-25-43.png
```

截图确认错误出现在目标 codeset 详情页的 Profile Card 内层滚动容器底部，错误文字为：

```text
Syntax error in text
mermaid version 11.13.0
```

### 当前真实目标页验证

使用 Chromium 打开：

```text
http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0
```

设置 `localStorage.locale=zh`，等待 Profile Card 内容加载，并把页面与 Profile Card 内层滚动容器都滚到底。

结果：

```json
{
  "hasRawSyntax": false,
  "hasRawVersion": false,
  "hasProfile": true,
  "hasModuleMap": true
}
```

说明真实目标页当前不再出现 Mermaid 原始错误文本。

### 非法 Mermaid 注入回归验证

为了覆盖用户截图对应的“非法 Mermaid fence”场景，使用 Chromium 拦截目标页的 Profile Card API，把 `profile-card.md` 临时替换为一个确定非法的 Mermaid fenced block：

~~~markdown
# Mermaid regression probe

```mermaid
graph TD
  A[broken
```
~~~

页面级验证结果：

```json
{
  "responded": 2,
  "hasProbe": true,
  "hasRawSyntax": false,
  "hasRawVersion": false,
  "hasSummary": true,
  "context": "Mermaid regression probe\n\nBefore diagram.\n\nDiagram preview unavailable.\n\nAfter diagram.\n\n分析任务时间线..."
}
```

这证明在用户可见页面层，非法 Mermaid 不再显示 `Syntax error in text` 或 `mermaid version 11.13.0`，而是降级为简洁提示。

## 验证截图

- `/tmp/profile-card-mermaid-fixed-intercept.png`：注入非法 Mermaid 后的目标页验证截图。
- `/tmp/profile-card-target-after-fix.png`：真实目标页修复后的验证截图。

## 未执行项与风险

- 未重新生成 Profile Card 内容，因为本次修复点在前端渲染边界，重新生成会扩大影响面。
- 当前真实 API 返回的中文 Profile Card 已与用户截图中的旧内容不完全一致，因此用 API 拦截注入非法 Mermaid 作为稳定回归场景。
