# 03 执行单：Profile Card 合一

设计决策见 01 与 ADR 0020 增补节（实施中补写）。三个切片：
P1 后端更名+管线收敛：track 枚举/job_type/handler/文件名全改 profile；DB 数据迁移（artifact_runs.track、jobs.job_type、scripts recipe 参数白名单）；profilecard 模块改读最新 profile 产物（状态透传）；旧 agent 生成链删除；RerunTrack 暴露 POST /projects/:id/artifacts/tracks/:track/rerun（owner 鉴权）。
P2 前端：概览页 Profile 视图渲染产物 Markdown + 按钮接新 API；产物状态条（lexicon 页/相关位置）每轨重跑按钮。
P3 对等验证与文档：前后对照、ADR 0020 增补、04/05。
执行者：Opus subagent（用户指定），worktree feat/profile-card-unification；Claude 审 diff/commit/部署/live 验收。
