# Tasks: purify-fingerprint-audit-and-seq-alignment

- [x] 1. 完成问题根因定位并创建 OpenSpec 变更提案、规格与设计文档
- [x] 2. 在 `web/src/context-universal-governor.js` 中净化 `extractNumericAndCasFingerprints` 的语义文本提取与连字符负数正则，并在 `production-orchestrator.js` 优先传入 `ctx2Structured` 进行指纹核验
- [x] 3. 清理 `web/src/translation-memory.json` 中无序号键的硬编码小节序号前缀
- [x] 4. 新增 `web/tests/fingerprint-and-seq-purity.test.mjs` 并运行全量测试、lint 与 `openspec validate --strict`
- [x] 5. 使用独立 SubAgent 重新运行 `PA-4902` 两阶段工作流，验证 Stage A 与 Stage B 均以退出码 `0` 通过且 L3 审计全绿
