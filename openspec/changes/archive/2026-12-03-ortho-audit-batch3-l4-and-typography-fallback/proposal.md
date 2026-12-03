# Change: OrthoAudit Batch 3 — L4 门面配置化与默认字阶兜底降级

## Why
1. `mcp-server.js`、`msds-api-controller.js` 与 `main.js` 中仍存在 `1..16` 固定章节循环、`if (s === 11)` 毒理关键词硬编码、固定 4 模板文件名、二元企业主体推断、硬编码 `PEA-4139` 示例与 `16 章节` UI 文案。
2. `universal-editor-primitives.js` 的 `DEFAULT_TYPOGRAPHY_TOKENS` 注释含“全局 16 章节恒定”误导描述，且兜底链未显式优先同模板 `docDefaults`。

## What Changes
- **`[ISSUE-08A]` `mcp-server.js`**：章节遍历改用源/输出实际章节集合；数值与定性事实校验改读 L1 自描述 `factualFidelityRules[]`。
- **`[ISSUE-08B]` `msds-api-controller.js` + `web/public/templates/templates.manifest.json`**：新增模板清单，移除硬编码文件名与二元企业推断；明细表渲染改由数据结构驱动。
- **`[ISSUE-08C]` `main.js`**：模板、企业选项与章节数文案改由动态清单/实时状态驱动，移除 `PEA-4139` 示例与硬编码企业名。
- **`[ISSUE-08D]` `universal-editor-primitives.js`**：清理误导注释，兜底链优先同模板 `docDefaults` 继承。
- **回归测试**：新增 `web/tests/test_l4_config_and_typography_fallback.mjs` 并跑通全量验证。
