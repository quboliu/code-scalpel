---
name: a7-relativize-covers-nodes-and-edges
description: Go analyzer 沙箱路径相对化必须同时覆盖节点 file 与边 position，否则下游泄漏 /tmp/job
metadata:
  type: project
---

Go analyzer 经 go/packages 拿绝对路径（沙箱 `/tmp/job-<uuid>/source/<rel>`）。A7（`relativizeNodeFilePaths`，task 202606220657）只相对化了**节点 `Location.FilePath`**，**漏了 CALLS 边 `Properties["position"]`**（来自 `token.Position.String()`，形如 `<沙箱>/pkg/x.go:175:13`）。任何下游一旦渲染 edge position（如 profile 关键流程图的 file:line 调用点注解）就会泄漏沙箱路径。

**Why**：节点 file 与边 position 同源（都从沙箱绝对路径来），但分别写入，A7 初版只处理了节点。codex 只读沙箱看不到 live 数据，靠 Neo4j 实测才发现（in-repo position 覆盖 99.3% 但全带沙箱前缀）。

**How to apply**：相对化要在 **analyzer 边界一次根治**（`relativizeEdgePositions`/`relativizePosition` in ir_converter.go，task 202606221050 已补），覆盖节点 file + 边 position；**绝不**在查询/渲染层二次相对化（那是切片2 normalizeSandboxSourcePath 已删的 patch-on-patch 回潮）。改 position 写入逻辑需 **force re-analyze**（`POST /projects/:id/analyze {force:true}`，源未变需 force）才生效，profile rerun 不够。验证靠 live：`MATCH ()-[r:CALLS]->() WHERE r.position STARTS WITH "/tmp/job"` 应为 0。关联 [[profile-cards-zread-codewiki-direction]]。
