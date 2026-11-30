# Design: 因果拓扑与根因定位

## 1. 根因溯源（Origin Producer）
1. **REQ-1.1 / REQ-1.3**：`web/src/context-governor.js` 中 `healEnSpacing` 与 `normalizeEnText` 已负责英文文本的 `℃ -> °C`、`： -> :`、`（ -> (`、`） -> )` 归一化，但遗漏了全角逗号 `，` 与 `>=`/`<=` 转换。在源头统一补齐即可一次性根治所有章节（含 S9.22、S8）。
2. **REQ-1.2**：`web/src/context-governor.js` L1503-1512 在生成 S11 `SEQ_LABEL` 时仅当 `normLbl.endsWith('：')` 才加 `:`，且未对 `resolveEn` 返回值做 KV 冒号兜底。统一为 `seqNum` 节点确保 `labelEn` 以 `:` 结尾。
3. **REQ-1.4**：在 `PU-202C` 翻译映射/字典中，S11/S12 R2 被简化为 `N,N-Dimethylacetamide (DMAC)`；在 `context-governor.js` 中针对“以下是……毒理学/生态毒理学数据：”引导句提供标准英文完整译法。
4. **REQ-1.5**：`context-governor.js` L941 已定义 `STANDARD_SECTION_TITLE_EN`，但 `template-editor.js` `applyTopologyTypographyLock`（L1717-1742，`@ANTIGRAVITY_INVARIANT_LOCK_END` 之后）仅检查序号与点号空格，未覆盖模板原有的直译英文大标题（S6/S7/S11/S13/S14）。在 `template-editor.js` 该处对 `isEnglish` 且命中这 5 个非标准母版标题时，原地替换 `rows[0]` 文本并保留 `w:rPr` 样式。

## 2. 爆炸半径控制
- 仅修改 `web/src/context-governor.js`、`web/src/template-editor.js` 与 `PU-202C` 翻译缓存/配置（若涉及），不修改任何测试或审计脚本。
- TDS 仅输出 1 份只读检查清单 `.md` 文件，不修改 TDS 任何代码或交付物。
