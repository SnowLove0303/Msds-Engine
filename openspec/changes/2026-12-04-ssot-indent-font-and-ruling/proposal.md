# OpenSpec Change: 2026-12-04-ssot-indent-font-and-ruling

## 1. 背景与 1:1 需求追溯矩阵 (RTM)

`PU-218A` 阶段 B 在 Stage 06 机械审计中断，暴露出三项系统性通用缺陷。经纯只读溯源与用户业务裁定，纳入本轮 Ps-openspec 修复：

| 需求/问题编号 | 来源 | 根因定位 | 目标状态 |
| :--- | :--- | :--- | :--- |
| `[ISSUE-01]` | `POLICY_TOPOLOGY_CONFLICT_REQUIRES_RULING`（EN `宋体/24` vs L1 `Arial/19`） | 1) L1 `ugp_lang_en_standard` 未固化用户对 `fontFamily`/`fontSize` 的业务裁定；2) `production-orchestrator.js` Stage 06 未按目标文档分别注入语种级 `userPolicy` 与 `conflictResolutions` | L1 显式声明 `conflictResolutions: { fontFamily: 'user_policy', fontSize: 'user_policy' }`；Stage 06 按目标文档读取对应语种策略与裁定 |
| `[ISSUE-02]` | `TOPO_PARAM_FONT_MISMATCH`（`EN_Guocai.docx` 仍残留 `宋体`） | `applyTopologyTypographyLock` 未将 `activeTypo.fontFamily` 统一刷入非大纲区单元格与 `w:docDefaults`，导致母版残留 `宋体` 泄漏 | 当 `activeTypo.fontFamily` 存在时，全篇表格所有运行节点及 `w:docDefaults` 统一落盘为目标字体 |
| `[ISSUE-03]` | `CLASSIFICATION_INDENT_MISMATCH` / `CLASSIFICATION_HANGING_MISMATCH`（ZH `500 vs 460`；EN `494/854/1214 vs 447/732/1017`） | 写入端（`template-editor.js` / `writeFullWidthSection`）与审计端（`universal-mechanical-audit.js`）未共用同一 `effectiveTopology`（写入端读取了未合并的 `session.templateProfile` 与旧步长 `360`，审计端按语种策略重算 `285` 与 `tierA`） | 写入端与审计端严格以单文档 `effectiveTopology` 为唯一事实来源（SSOT）计算 `tierA` 与 `indentStepDxa` |

## 2. Axiom 85 四维通用性论证

1. **情境剥离**：不涉及任何具体产品型号（如 `PU-218A`）或特定企业名称，纯属“L1 策略裁定透传 + L2 字体/缩进单一事实来源”的通用编排问题。
2. **不可外部化**：写入端读取未合流 `session.templateProfile` 与审计端未按文档维度取 `userPolicy` 属于 L2 引擎与编排契约缺陷，无法仅靠 L1 数据修正。
3. **通用不变量**：任何受控模板 + 任意 L1 语种策略组合，其写入端的字体、字号、`tierA` 基准与 `indentStepDxa` 阶梯必须与 Stage 06 审计端保持数学同源（SSOT）。
4. **$\ge 2$ 正交场景**：同时覆盖 中文（`宋体 / 21-24 / step=360`）与 英文（`Arial / 19 / step=285`）等多语种、多母版正交场景。

## 3. L0–L4 三元分账（双清单）

- **L1（策略与裁定数据）**：`web/src/user-config-db.js` — 为 `ugp_lang_en_standard` 补齐 `conflictResolutions`。
- **L2（通用引擎与编排）**：
  - `web/src/production-orchestrator.js` — 按文档维度传递 `userPolicy` 与 `conflictResolutions` 至 Stage 06。
  - `web/src/template-editor.js` — `applyTopologyTypographyLock` 与 `writeFullWidthSection` 优先使用已合流 `session.topology`（而非原始 `session.templateProfile`），并全篇统一目标字体。
  - `web/src/universal-mechanical-audit.js` — `auditContentClassificationConformance` 直接使用已合流的 `effectiveTopology`，不重复用全局策略覆盖。
- **保持现状（Fixture / 产线脚本）**：`Kit` 脚本、`Context 2` 数据、核心算法不硬编码任何型号或企业字面量。
