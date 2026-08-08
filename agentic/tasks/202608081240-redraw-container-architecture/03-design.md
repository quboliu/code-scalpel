# 精绘图设计

> task-id: `202608081240-redraw-container-architecture`

## 画布

- 16:9 横向技术白皮书信息图；
- 明亮白底，浅灰蓝分层容器；
- 蓝色主请求链、紫色分析/生成链、橙色辅助链、青绿色观测旁路；
- 扁平矢量感、轻微阴影、细线图标、充足留白，不使用暗色背景。

## 视觉结构

1. 顶部：用户浏览器进入 Caddy Edge；
2. 第一层“接入层”：Next.js、Gin API、Yjs/Hocuspocus；
3. 第二层“计算层”：多语言 Analysis Workers 集群、Generation Worker、Renderers、Decompiler；
4. 第三层“数据层”：PostgreSQL、Neo4j、Redis、MinIO/S3；
5. 右侧独立“观测旁路”：Prometheus → Grafana；
6. 用线型和简短箭头标签区分 HTTP/BFF、WebSocket、Queue、IR/Graph、Object、Metrics。

## 文字纪律

- 中文仅用于标题、层名和极少量关系词；
- 技术组件保留正式英文拼写；多语言容器统一标为 `Analysis Workers`，不虚构中央 worker → runtime 网络调用；
- 端口只标 `:8000`、`:3000`、`:8080`、`:1234`、`:8090`；
- 不出现 QPS、HA、微服务、Kubernetes 等当前图无法证明的能力词；
- 不增加 Logo、品牌水印、装饰性代码或伪造监控数据。

## 失败与迭代

Image Gen 若出现文字拼错、节点重复、箭头逻辑错误或装饰压过信息层级，单次只修一个主要问题并重新检查。最终只采用经人工核验的一版。

第一版因把 Analysis Worker、Generation Worker、Language Runtimes 错画成串联关系而淘汰。用户追加“源码为唯一事实依据”后，后续版本不再继承第一版拓扑，改按逐箭头源码账本重新生成。

第三次 edit 证明 Image Gen 无法稳定把六条跨层 Worker—Data 连线落到指定存储卡片。最终设计采用“少画但不画错”：Worker—Data 关系以卡片内方向化短语表达，不绘制跨层紫线；仅保留模型已能稳定表达且可逐条核验的接入、API、辅助工具和 metrics 连线。
