
## 模型页（/tack/models）后端接入需求（202607050155 追加轮，前端蓝图已上线）

前端已按「模型池 + 能力标签 + 按能力默认 + 功能点绑定」做好配置蓝图（暂存 localStorage），需要后端：
1. **模型池 CRUD**：`GET/POST/PUT/DELETE /agent/model-pool`——条目字段 provider/model/base_url/api_key/caps[]（能力枚举：chat/embedding/vision/image-gen/stt/tts/tool-use/structured）；
2. **按能力默认**：`PUT /agent/model-pool/defaults`——Record<capability, entryId>；
3. **功能点绑定**：`GET/PUT /agent/feature-bindings`——Record<functionKey, {model_entry_id, params:{max_timeout,max_parallel,max_tokens,temperature,context_window,retries}}>；功能点 key 清单见前端 `tack/models/lib/registry.ts` FUNCTION_POINTS（19 个，含每个 key 的后端调用点 source 对账路径）；
4. 各调用点改造为运行时按 functionKey 解析绑定（缺省回退能力默认 → 现有全局配置），逐点接入可分批。

## Space×Studio 统一（202607050629）追加
- doc-creation / draw-agent 需要 space 文件入口（现硬绑 document/diagram_set id），
  让 Studio 在项目空间 scope 下也能走 AI 创作链路。
