# Tasks: PU-8112 通用层修复与三阶段审计闭环

## 1. L2 通用排版投影与制表位修复
- [x] 1.1 修复 `web/src/editor/typography-projector.js`：2 列标签格强制左对齐（消除模板 `center` 残留）、单列正文显式 `left=0, firstLine=0`、空值段落标记显式 `bold: false`（闭合 `[ISSUE-02]`, `[ISSUE-06]`, `[ISSUE-10]`）
- [x] 1.2 修复 `web/src/editor/full-width-renderer.js`：绘图节点默认 L2 子值相对缩进（`VALUE_LINE`, `hierarchyLevel: 2`），且 `hasMetaRole` 兼容 `roleParamsKey` / `outlineRole`（闭合 `[ISSUE-01]`）
- [x] 1.3 修复 `web/src/topology-classification-schema.js`：`computeSafeSeqTabStopDxa` 计入加粗与多字符安全余量，消除 `9.10+` / `10.x–14.x` 在 `420 dxa` 的跳格碰撞（闭合 `[ISSUE-05]`）

## 2. 页脚覆写、空父标签剪枝与跨预设指纹审计
- [x] 2.1 修复 `web/src/ooxml/docx-header-footer.js`：支持中文日期 `YYYY年MM月DD日` 与脏前缀清理，确保页脚型号与修订日期 100% 覆写（闭合 `[ISSUE-07]`）
- [x] 2.2 修复 `web/src/editor/editor-pipeline.js`：空值孤立模板行（无值且非有效父组头）正确剪枝（闭合 `[ISSUE-04]`）
- [x] 2.3 修复 `web/src/orchestrator/stage-audit-runner.js`、`web/src/audit/audit-report-writer.js`、`web/src/audit/layout-health-audit.js`：跨预设 S1 替换字段指纹豁免 + 页脚型号一致性校验（闭合 `[ISSUE-07]`, `[ISSUE-11]`）

## 3. 测试、独立 `/ortho-audit` 与 PU-8112 全量三阶段审计交付
- [x] 3.1 补充回归单测并运行全量测试套件绿灯，完成独立 `/ortho-audit` 复审（闭合 `[ISSUE-08]`）
- [x] 3.2 完善 `PU-8112` Context 2（补齐 `3.2 成分：` 等），重跑阶段 B（0 ERROR）及三阶段 Agent 审计（4 份报告 + PDF 看图 + 4 DOCX 拆包核对），达标后归档并输出最终对照总结（闭合 `[ISSUE-03]`, `[ISSUE-09]`）
