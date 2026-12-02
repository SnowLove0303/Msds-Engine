# Design: L1/L2 分层治理与拓扑参数锁定方案

## 1. `[ISSUE-01]` 单列伪 KV 拆解 (`context-governor.js`)
在 `governContext` / `buildStructuredContext2` 解析非纯通栏章节的 1 列行时：
- 若行内包含 `\r?\n` 且首行匹配 `/^([^：\n:]{1,24}[：:])$/`、其余行非空、且本节存在其他双列 KV 行，则拆分重构为 `role: 'KV_PAIR'`（`labelCn = firstLine`, `valueCn = restLines.join('\n')`, `boldLabel: true`, `boldValue: false`）。

## 2. `[ISSUE-06]` L1 Section 2 统一序号父级标签与 P 值换行策略
- **L1 (`user-config-db.js`)**：在 `global` / `guanzhi` 治理策略中配置 `section2OutlinePolicy`：
  - `parentSequence`: `2.1` (分类) / `2.2` (标签要素) / `2.3` (防范说明) / `2.4` (其他危险)
  - `siblingSubLabels`: `['预防措施', '事故响应', '安全储存', '废弃处置']`
  - `breakBeforeCodedStatements`: `true`
- **L2 (`context-governor.js` & `universal-editor-primitives.js`)**：消费 `userPolicy?.section2OutlinePolicy`，自动补齐缺失父级序号、将平级子标签保持 Level 1、并在子标签后紧跟 `P/H/EUH` 码时拆分为独立 Level-2 `VALUE_LINE`。

## 3. `[ISSUE-02]` & `[ISSUE-05]` 通栏渲染与拓扑样式锁参 (`template-editor.js` & `universal-mechanical-audit.js`)
- 在 `renderUniversalFullWidthRow` / `applyTopologyTypographyLock` 中：
  - 为通栏段落显式写入 `rFonts` 与 `sz`/`szCs`（从 `effectiveTopology` 继承）；
  - 为各写入/克隆单元格统一锁定目标拓扑 `vAlign`、`lineSpacing`、`lineRule`；
  - `auditContentClassificationConformance` 对通栏大纲所有行/段做角色与缩进/加粗核验，不再对多行 `S2 r1` 误按 `EXPLANATION` 报假错。

## 4. `[ISSUE-03]` 紧凑序号与按行 `tabStop` (`topology-classification-schema.js` & `template-editor.js`)
- `computeSafeSeqTabStopDxa` 收紧五字符序号包络系数（避免虚高至 `599 dxa`），并在 `applyTopologyTypographyLock` 中按每行自身 `seq` 计算 `rowTabDxa`（`11.1–11.9` 保持 `420 dxa`，`11.10` 仅自身使用紧凑 `tier4`），审计器同步按行核验。

## 5. `[ISSUE-04]` 跨语言分类对称 (`production-orchestrator.js` & `context-universal-governor.js`)
- 确保 `S15` `SUB_LABEL` 在 EN 下保留 `boldLabel: true`；`EN 11.6` 补齐冒号；`S6.1` 保留分段换行。
