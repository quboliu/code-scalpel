# agentic references

本目录用于放 dev-time agent 的本地参考资料入口。

当前约定：

- `understand-anything` 是本机软链接，指向 `/home/quboliu/WorkSpace/Test/Understand-Anything`
- 该链接只用于实时参考和验证 UA 源码，不提交到 Git
- 更新 UA 参考源码时，到 symlink 指向的真实仓库执行 `git fetch` / `git pull --ff-only`

当前已知 UA 最新参考 commit：

```text
f6a4fa36ccaf5b7edbc50d2006ee07beaf488c5e
```
