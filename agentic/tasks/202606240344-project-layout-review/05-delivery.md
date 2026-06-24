# 05 交付总结

本轮从计算机与软件工程领域专家视角审视了 Code Scalpel 当前目录与布局，属于纯分析任务，未改产品代码。结论是：项目领域雄心和文档纪律很强，但目录治理已经明显失衡；`agentic/tasks` 文件量压过产品代码，`.env` 被 Git 跟踪，根目录混有 dev-time agent 私有目录、参考项目、本地状态和运行产物，削弱了新人、维护者与 agent 的导航效率。后端存在若干胖 Module，尤其 `pkg/api/graph`、`pkg/api/agent/tools` 和 App Router 下的 graph 页面族，Interface 过宽、locality 不足；前端把业务实现深埋在路由目录，legacy/v2/cards 并存导致 graph 领域缺少稳定 seam。建议优先处理：敏感文件与生成物治理、`agentic/tasks` 归档/瘦身、graph 领域从 API/UI 路由层抽出深 Module、agent tools registry 分组、前端按领域搬出路由目录，并建立顶层“代码地图”文档。
