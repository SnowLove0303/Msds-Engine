# OpenSpec Change: 2026-12-07-ssot-final-tab-and-role-sync

## 1. 需求追溯 (RTM)
彻底根治跨型号复发的缩进 `dxa` 分裂、拆段后角色回退 `EXPLANATION`、以及 2 列表格写入端与审计端角色冲突问题：
1. **`[PA-01]` 编译期与终局缩进 SSOT 统一**：`topology-matcher.js` 编译期不再扫描未剪枝模板 `tplSections` 计算 `docSeqTabStopDxa`，改为仅扫描实际待写入内容 `workingCtx2.sections`（同时增强 `resolveDocumentMultiColTabStopDxa` 识别 `cellsCn[0]` / `textCn` / `labelCn` 中的序号）；`applyTopologyTypographyLock` 在全篇剪枝完成后对全篇（含通栏大纲首行制表位/缩进）执行终局同源投影。
2. **`[PA-02]` 拆段值半段审计反查同源**：`universal-mechanical-audit.js` 在 `FULL_WIDTH` 段落反查中，支持按冒号/`hasSplitParts` 拆分后的值半段（`valuePart`）匹配回原节点并解析为 `VALUE_LINE`（`hierarchyLevel + 1`），消除 `H412...` 等自动拆段后回退 `EXPLANATION (0 dxa)` 的假报错。
3. **`[PA-03]` 2 列表格显式 `EXPLANATION` 角色一致性**：`applyTopologyTypographyLock` 在 2 列表格第 0 列尊重 `session.context2` 已明确标注的 `EXPLANATION` 角色（保持 `0 dxa`、非加粗），与 Stage 06 审计保持同一角色口径。

## 2. Axiom 85 & OrthoAudit 四维通用性论证
- **去先验独立**：不依赖任何产品型号（`PA-4821A` / `PU-218A`）或章节编号（`S2` / `S11`），完全基于文档实际待写内容、容器角色与节点元数据。
- **机制与策略正交**：L2 仅执行“只读有效内容序号”、“按原节点角色/拆分值半段对齐”的通用机制，不新增任何业务字面量或长度魔数阈值。
- **$\ge 2$ 正交场景**：同时覆盖无 4 位序号文档（`PA-4821A`，全篇 `420/422 dxa`）与含 4 位序号文档（`PU-218A`，全篇 `500 dxa`）。
