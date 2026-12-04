# OpenSpec Change: 2026-12-04-fix-seq-tab-envelope

## 1. 需求追溯 (RTM)
- 修复 `computeSafeSeqTabStopDxa` 对 4 位数及以上加粗序号（如 `11.10`）物理宽度低估及反向压缩 `baseStop` 导致的 `<w:tab/>` 溢出跳步与对齐错位。

## 2. L0–L4 分账
- **L2**：`web/src/topology-classification-schema.js` — `computeSafeSeqTabStopDxa` 按加粗数字物理宽度（`0.56 em/位`、`0.28 em/点`、`0.5 em` 安全留白）向上取整计算 `minEnvelopeDxa`，并始终取 `Math.max(baseStop, minEnvelopeDxa)`。
