# Design: OrthoAudit Batch 3 — L4 Configuration & Typography Fallback

## 1. 三元分账与 Class A–D 边界
- **`[Pluggable Schema]` (L1)**：`web/public/templates/templates.manifest.json`、`web/src/packs/msds-chemical-domain-pack.json`（新增 `factualFidelityRules[]`）。
- **`[Interface]` (L4)**：`mcp-server.js`、`msds-api-controller.js`、`main.js` 消费清单与 L1 规则，消除固定文件名、二元企业推断、`1..16` 与 `PEA-4139` 字面量。
- **`[Engine Core]` (L2)**：`universal-editor-primitives.js` 清理误导注释，优先同模板 `docDefaults` 继承。

## 2. 双清单（拟变范围 vs 保持现状承诺）
- **拟变范围清单**：
  1. `web/public/templates/templates.manifest.json`（新增模板清单）
  2. `web/src/packs/msds-chemical-domain-pack.json`（新增 `factualFidelityRules[]`）
  3. `web/src/mcp-server.js`（动态章节集合 + L1 `factualFidelityRules[]`）
  4. `web/src/msds-api-controller.js`（读取 manifest 与动态明细渲染）
  5. `web/src/main.js`（动态模板/企业选项、动态章节数、移除 `PEA-4139`）
  6. `web/src/universal-editor-primitives.js`（清理注释 + `docDefaults` 优先继承）
  7. `web/tests/test_l4_config_and_typography_fallback.mjs`（Batch 3 Parity + 异构验证）
- **保持现状承诺清单**：
  - 不改动 Batch 1/2 已净化的 L2/L3 核心模块及 `web/public/templates/*.docx` 母版。
