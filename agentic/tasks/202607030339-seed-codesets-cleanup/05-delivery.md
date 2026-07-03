# 05 交付总结

本次新增候选目录共 8 个：

- `Flintmark`
- `OpenAurora`
- `codejym`
- `dist-db-gts`
- `longhorn-1.8.1-learn`
- `multi-prompt-dispatcher`
- `neon-release-proxy-8853`
- `tsdb-java-bench`

清理前这 8 个目录合计约 19G；清理后合计 4.7G。已删除的都是双方审查一致认定的运行产物、构建产物、缓存、coverage、打包输出或临时文件，包括：

- `Flintmark/node_modules`、`Flintmark/out`、`Flintmark/.vscode-test`
- `OpenAurora/src/build`
- `codejym/frontend/node_modules`、`codejym/frontend/dist`
- `dist-db-gts/topo_agent_v3/.gocache`
- `dist-db-gts/gts-ha-lite` 下的 etcd 运行数据、CMake build、日志、已编译测试二进制、`gts/bin/gts`
- `neon-release-proxy-8853/target`、`build`、`pg_install`、`.neon`、`scripts/coverage`
- `neon-release-proxy-8853/研究笔记/.../rust-grammar-examples-for-safekeeper./target`
- `tsdb-java-bench` 下的 Maven `target`、`packaging/out`、Go 编译 `bin`
- `.DS_Store`、Vim `.swp`、`__pycache__`

明确未删除：

- 任何源码目录、测试用例、文档、lockfile、配置文件
- `.git` 历史目录
- `vendor` / third-party 源码
- 研究笔记主体、实验资料、线上/压测结果日志
- `codejym/bin/codecopybook`、`dist-db-gts/topo_agent_v3/libetcd_embed.a`、`registry2.tar` 等需人工确认项

验证结果：安全删除路径已不存在；8 个候选目录当前合计 4.7G；`git status --ignored` 显示项目目录仍被 `seed-assets/codesets/.gitignore` 忽略，没有把项目内容纳入 Git。
