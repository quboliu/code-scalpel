# 部署与验证：M7 地图级确定性布局（P3 验收）

## 性能预算实测（ADR 0021 §六，live 最大项目 redis：1,147,139 节点 / 2,099,455 边）

- 全量布局耗时 **226s**（预算 ≤300s ✅）；可视层落坐标节点 565,223、社区 12
- server 进程内存峰值观测 **824MiB**（预算 ≤4GB ✅，采样周期 20s）

## 确定性实证（核心承诺）

- 同项目两次独立全量重建，5000 节点 (id, x, y) 排序采样 md5 **逐字节一致**（dd550ea96b92c2a33f480004a258c334）

## 版本对齐与显式降级（高可用故事全链路）

- dogfood 项目实测：布局版本落后 → 前端「Layout pending / 布局生成中」显式降级提示（按设计不假装稳定）→ 调用 rebuild 端点 → graph_version == layout_version 对齐 → 提示消失、预计算路径接管
- 布局重建端点 POST /projects/:id/graph/layout/rebuild（202 异步 + advisory lock 防并发）已合入并实战使用

## 前端门禁

- /codesets/:id/graph puppeteer 验证 console error 0；L1 视口适配修复后 289 社区全景铺满画布（修复前近乎空白的缺陷由 live 截图发现并闭环）；截图 /tmp/m7-graph-l1-*.png

## 未尽项（登记不阻塞闭环）

- 帧率闸门精测（L1≥50fps 等）未做仪器化测量——视觉流畅性人工核可，仪器化随 perf 套件扩展（ADR 0018）补做；当前停留第一档（React Flow）无晋级信号
- 增量局部重排的 live 实测（需真实增量分析场景）；社区剧变阈值调参
