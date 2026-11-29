# Change: purify-fingerprint-audit-and-seq-alignment

## Why
1. **L3 指纹审计噪声误报阻断**：`web/src/context-universal-governor.js` 中 `extractNumericAndCasFingerprints(input)` 对对象直接执行 `JSON.stringify(input)`，将 `context2` 内部元数据、XML/样式/几何参数、长串零值（如 `00000000000000000000`）一并当作文档事实数字基线；同时正则 `/(?<![A-Za-z0-9_])[+-]?\d+(?:\.\d+)?/g` 将连字符分隔符（如 `2024-12-25`、`61-108-8`、`80000` 后缀）误切为负数 `-12`、`-25`、`-108`、`-80000`，导致拓扑与内容全绿的交付物在 Stage 6 被 `CONTENT_FINGERPRINT_LOSS` 误阻断。
2. **翻译记忆库硬编码序号导致跨文档序号错位**：`web/src/translation-memory.json` 中 21 条无序号中文标签（如 `"初沸点："`、`"闪点："`、`"pH值："`）硬编码了固定英文序号（如 `"9.5 Initial boiling point:"`），当新文档物理节序不同（如 `PA-4902` 第 9 节 `9.4 初沸点：`）时，导致英文标签序号顺延错位。

## What Changes
- **通用事实指纹提取净化**：
  - 在 `web/src/context-universal-governor.js` 中，当 `extractNumericAndCasFingerprints` 接收对象时，仅递归提取语义正文文本字段（跳过内部元数据、路径、时间戳、摘要哈希、XML/几何/排版结构字段），禁止裸 `JSON.stringify(context2)`。
  - 修正数字提取正则：连字符 `-` 仅在非数字紧邻前缀时视作负号（`(?<![A-Za-z0-9_\d])-` 等价写法），避免日期/编号/电话中的 `-12`、`-25`、`-108` 被误识别为负数；过滤纯前导零长串内部 ID/占位符（长度 >= 6 的全零串）。
  - 在 `web/src/production-orchestrator.js` 中，优先将结构化 `ctx2Structured`（若存在）用于事实指纹核验。
- **去除翻译记忆库硬编码序号**：
  - 清理 `web/src/translation-memory.json` 中所有“无序号中文键 -> 硬编码序号英文值”的条目，仅保留纯语义译文，由文档自身 `item.seq` 统一驱动中英对称序号。
- **补充回归单测**：覆盖对象元数据过滤、连字符编号不误判为负数、以及无序号键翻译不带硬编码序号。

## Impact
- **Affected specs**: `universal-fingerprint-audit`, `seq-neutral-translation-memory`
- **Affected code**:
  - `web/src/context-universal-governor.js`
  - `web/src/production-orchestrator.js`
  - `web/src/translation-memory.json`
  - `web/tests/fingerprint-and-seq-purity.test.mjs` (new)
