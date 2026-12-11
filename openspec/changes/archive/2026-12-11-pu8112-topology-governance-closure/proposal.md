# Proposal: PU-8112 暴露的 L2 通用排版投影、页脚覆写、剪枝与跨预设指纹审计闭环

## 背景与问题根源
在完成 `PU-8112`（英文非标源稿）阶段 B 生产后，经用户实物审阅与后台 XML 拆包、`STAGE-06` 审计复核，共定位 11 项问题（`[ISSUE-01]..[ISSUE-11]`），完整记录见 `问题研究报告/PU-8112_问题清单与系统排查报告.md`。核心矛盾如下：
1. **通用排版投影层（L2）存在模板残余漏覆写**：
   - `typography-projector.js` 对 2 列标签格仅在 `curJcLbl === 'both' || curJcLbl === 'distribute'` 时改写为 `left`，放行了模板单元格自带的 `<w:jc w:val="center"/>`（导致 S3 `3.1 产品类型：` 与 S13 `处理方法：` 居中）；
   - `typography-projector.js` 对单列正文调用 `clearParagraphIndent(pPr)` 删除 `<w:ind>` 而未显式归零 `firstLine`/`left`，导致 S15 法规条目继承样式首行缩进（`[ISSUE-06]`）；
   - `typography-projector.js` 对空值右侧格调用 `setParagraphMarkStyleNodes` 未传入 `bold: false`，残留模板 `<w:pPr><w:rPr><w:b/>` 触发 `CLASSIFICATION_BOLD_MISMATCH`（`[ISSUE-10]`）；
   - `full-width-renderer.js` 将内嵌绘图段落硬绑定为 `SUB_LABEL`（`hierarchyLevel: 1`）而非子值 `VALUE_LINE`（`hierarchyLevel: 2`），且当行标签匹配缺失 `outlineRole` 时 `"GHS-象形图："` 被退化写入为 L2 值缩进且非加粗（`[ISSUE-01]`）；
   - `computeSafeSeqTabStopDxa` 对 4 字符序号（如 `9.12`、`10.3`、`14.4`）按未加粗窄系数算出 `<w:tab w:pos="420"/>`，在宋体/加粗实测宽度下发生制表位越界跳格，产生 S9（`9.10+`）及 S10–S14 序号与标签间距过大（`[ISSUE-05]`）。
2. **页眉页脚覆写与日期识别漏配（L2 + L1 Schema）**：
   - `docx-header-footer.js` 在识别页脚日期与型号单元格时，因模板页脚含旧型号 `PEA-4139-MSDS` 与脏前缀日期 `P修订日期：2026年08月05日` 未命中匹配分支而未覆写（`[ISSUE-07]`）。
3. **跨公司预设指纹校验口径冲突（L2 审计）**：
   - `stage-audit-runner.js` / `audit-report-writer.js` 在审计 `preset_guocai_*` 时将含原厂冠志 S1 信息的 `context2` 直接送入 `verifyFactFingerprints`，导致国彩预设替换 S1 后误报冠志地址/电话/传真数字丢失（`[ISSUE-11]`）。
4. **Context 2 治理与空父标签剪枝（L1/Context 2）**：
   - 补齐 `PU-8112` Context 2 S3 `3.2 成分：` 引导行，并剪枝 S8 无值 `建议：` 模板残留行（`[ISSUE-03]`, `[ISSUE-04]`, `[ISSUE-09]`）。

## 目标
以 **Class D 通用原语修复 + L1 Schema/Context 2 治理** 彻底闭合 `[ISSUE-01]..[ISSUE-11]`，零业务硬编码、零模板残余继承，并通过独立 `/ortho-audit` 复审、`PU-8112` 阶段 B 零 ERROR 绿灯及三阶段 Agent 审计交付。
