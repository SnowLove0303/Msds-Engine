# Change: Upgrade L2 Static Lint & Universal Mechanical Audit

## Why
1. **L2 静态架构门禁盲区**：当前 `web/scripts/lint_code_invariants.mjs` 仅将 10–11 个模块纳入 `PURE_MODULES` / `PURIFIED_L2_CORE`，遗漏了核心通用编辑模块 `template-editor.js`；且缺少对通用层固定章节号分支（`secNum === N`）、排版几何魔数兜底（`9781`/`9579`/`3519`/`6262` 等）以及硬编码字体/业务词正则的静态阻断，导致此前 `npm run lint` 绿灯通过但 `/ortho-audit` 仍检出 9 处硬编码（`H-01` ~ `H-09`）。
2. **产线产物机械审计短板**：当前 `web/src/universal-mechanical-audit.js` 的 `auditContentClassificationConformance` 仅对前置分类器已标注的节点核验参数，若前置分类漏标/错标则会漏检；同时缺少对无效固定行高膨胀、窄列长串撑破风险、标题行跨页撕裂风险的物理结构健康度巡检。

## What Changes
1. **代码端 L2 静态审计升级**（`web/scripts/lint_code_invariants.mjs`、`web/scripts/lint_blocklist.json`）：
   - 将 `template-editor.js` 纳入 `PURE_MODULES` 与 `PURIFIED_L2_CORE`。
   - 新增通用层禁止固定章节号分支（`LINT-L2-NO-SECTION-HARDCODE` 扩展至 `secNum` 别名及 `!== N` 判定）。
   - 新增 `LINT-L2-NO-MAGIC-LAYOUT`：拦截通用层排版/折行逻辑中的无模板度量魔数兜底（如 `9781`、`9579`、`3519`、`6262`、`1.33` 硬编码缩放）。
   - 新增 `LINT-L2-NO-HARDCODED-LOCALE`：拦截通用层硬编码字体回退字面量（`'Arial'` / `'宋体'` / `'Times New Roman'`）及业务词正则。
2. **产线产物端通用机械审计升级**（`web/src/universal-mechanical-audit.js`）：
   - 新增纯结构兜底巡检（Structure-First Sanity Checks）：不依赖前置分类器标签，直接基于 `row.cellsCount`、`styleProto.paragraphsCount`、文本结尾冒号与 XML 缩进/加粗/对齐状态交叉核验，检出 `STRUCT_ORPHAN_SUBLABEL_UNSTYLED` 与 `STRUCT_GRID_ALIGN_DRIFT`。
   - 新增视觉健康度与版面风险预警：检出 `LAYOUT_EXCESSIVE_ROW_HEIGHT`（单行短文本残留过高固定行高）、`LAYOUT_WRAP_RISK`（窄列超长无断行串撑破风险）、`LAYOUT_HEADER_SPLIT_RISK`（章节标题行缺防拆行/同页约束）。
3. **验证与单测补齐**（`web/tests/test_universal_mechanical_audit.mjs`）：
   - 新增结构兜底巡检与版面风险预警的正反例单测，以及 `npm run lint` 0 违规回归验证。
