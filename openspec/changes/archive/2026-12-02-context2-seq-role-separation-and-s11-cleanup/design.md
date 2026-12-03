# Design: Context 2 通用治理改造设计

## 1. 通用架构与边界（L1/L2 正交）
- **L2 核心引擎**：
  - `web/src/context-governor.js`：通用 S3 多列小节标题/空行识别、通用 S11 空白间隔行剔除与 `rowspan` 重复无数据续行折叠、通用重号顺延与 S1/S2 层级归属、`serializeContext2ToMarkdown` 去除非规范 `—` 占位符。
  - `web/src/context-universal-governor.js`：`resolveTranslationWithPriority` 增加去空白归一化索引回退，解决文本清洗后精确键失配。
- **双清单（拟变范围与保持现状承诺）**：
  - **拟变范围**：`web/src/context-governor.js`、`web/src/context-universal-governor.js`、新增通用回归测试、`test-outputs/pu-1004-blind/` 重生成验证。
  - **保持现状承诺**：不修改 `topology-matcher.js`、`user-config-db.js`、`pdf-converter.js` 及已通过的 `lint` 静态门禁。
