# PA-4821A Stage 3：既有报告复核与用户数据库对照审计报告

> **审计时间**：2026-12-07 | **审计性质**：独立第三只眼复核（对照 `user_config.db` 与历史归档库）  
> **核查对象**：`PA-4821A_content_audit_report.md`、`PA-4821A_topology_audit_report.md`、`PA-4821A_final_audit_report.md`、`PA-4821A_three_task_audit_lock.json`、`web/data/user_config.db`  
> **总体裁决**：❌ **`FAIL`**（既有三份报告存在严重的“橡皮图章式放行”、数值虚报与核心结构漏检）

---

## 一、 既有审计报告的盲区、遗漏与自相矛盾

1. **终审报告“告警数 0 / 无 `PASS_WITH_NOTE`”与通用审计实测严重矛盾**
   - `PA-4821A_final_audit_report.md` 声称 `告警数 0` 且 `非阻断 PASS_WITH_NOTE 与 L1 沉淀建议汇总：无`。
   - 实测 `PA-4821A_universal_audit_report.json` 记录 `errorCount: 0`，但 **`warningCount: 843`**（含 `TOPO_PARAM_ROW_HEIGHT_DRIFT` 502、`TOPO_PARAM_BORDER_MISMATCH` 102、`TOPO_PARAM_ROLE_STYLE_MISMATCH` 84、`CLASSIFICATION_SPACING_DRIFT` 74、`CLASSIFICATION_STYLE_PROTO_MISMATCH` 63、`TOPO_PARAM_SECTION_PROP_MISMATCH` 8、`CLASSIFICATION_ALIGN_MISMATCH` 8、`TOPO_PARAM_TYPOGRAPHY_MISMATCH` 2）。
2. **`S11` 严重结构坍塌与漏行，任务 1/2 均未逐行核对**
   - `CN 冠志` / `CN 国彩` `S11` 均为 **111 行**。
   - **`EN Guanzhi` `S11` 仅 68 行**：`r1` 将本应分行的 40 余段内容全部塞入同一行多段落中。
   - **`EN Guocai` `S11` 为 110 行（少 1 行）**：`CN` 中 `聚丙烯酸酯分散体` 出现 7 次、`EN Guanzhi` 中 `Polyacrylate dispersion` 出现 7 次，而 `EN Guocai` 仅出现 **6 次**（`S11 r3` 缺失 `Polyacrylate dispersion`，直接跳至 `LD50, Rat: > 5,000 mg/kg`）。
   - **编号错乱与缺空格**：`EN Guanzhi` 出现 `11.2Carcinogenicity`、`11.3Reproductive toxicity (fertility):`；`EN Guocai` 出现 `11.1Toxicological effects`、`11.2Mutagenicity:`、`11.3Carcinogenicity:`。
3. **拓扑矩阵与拓扑审计报告自相矛盾**
   - `PA-4821A_topology_matrix.md` 将 `EN Guanzhi.docx` 与 `EN Guocai.docx` 标为 `FAIL`（期望字号 `24` vs 实测 `19`），4 份 PDF 指标为 `—`（`INFO 宿主机缺 pdftotext`）；而 `PA-4821A_topology_audit_report.md` 未解释差异直接判全 `PASS`。
4. **锁文件残缺**
   - `PA-4821A_three_task_audit_lock.json` 中 `"deliverables": []` 为空数组，却已置 `"auditStatus": "VERIFIED"` 与 `"finalVerdict": "APPROVED_FOR_DELIVERY"`。

---

## 二、 与 `user_config.db`（L1 策略 / 术语表 / 正反例）的对照差异

1. **违反 `user_governance_policies`（`section2OutlinePolicy.parentTitlesEn`）**
   - 数据库定义 `"2.4 防范说明": "2.4 Precautionary statements:"`；实测 `EN` 两版 S2 丢失 `2.4` 编号（仅剩 `Precautionary statements:`），且 `2.1`–`2.5` 编号后均缺空格。
2. **`user_translation_memory`（5 条全局 EN 词条）全部未命中，导致中式直译/偏译**
   - 数据库已有 `6. 泄漏应急处理` → `6. Accidental release measures`、`7. 操作处置与储存` → `7. Handling and storage`、`11. 毒理学资料` → `11. Toxicological information`、`13. 废弃处置` → `13. Disposal considerations`。
   - 因 `PA-4821A` 源文标题为 `6.意外泄漏措施`、`7.操作和储存`、`11.毒性资料`、`13. 处理注意事项`，TM 未命中，退化为 `6.Measures for accidental leakage`、`7.Operation and storage`、`11.Toxicity information` 与 **`13.Handling precautions`**。
3. **`user_classification_examples`（`ex_split_sticky_kv`）与 S2 粘连**
   - S2 中 `GHS危险性类别：对水环境有慢性危害, 类别 3 (H412)` 整行加粗合并，未按 `SUB_LABEL` + `VALUE_LINE` 拆分。
4. **合规项确认**：S15 `Complies with the following regulatory requirements:` 与 `Other provisions:` 加粗、S8 `手部防护：` / `8.1暴露控制：` / `8.2控制参数：` 均符合 `ugp_global_msds_standard`。

---

## 三、 历史产物对照与门禁改进建议

- **历史基线对照**：`算法训练材料\TDS MSDS 重写版\Word\02-3 水性羟基丙烯酸二级分散体 PA\PA-4821A\` 中原有 4 份 DOCX 与本次输出正文文本一致，表明上述 `EN Guanzhi S11 r1` 坍塌、`EN Guocai S11 r3` 漏组分、`S2` 缺 `2.4` 及直译问题在既有产物基线中即已存在，而既有审计流程未能拦截。
- **建议改进方向**：
  1. 终审锁与报告门禁必须校验 `deliverables` 非空、如实披露 `warningCount` 并核对 `S11` 中英文行数与关键组分名频次对称性；
  2. 补齐 `L1` `user_translation_memory` 标题变体映射；
  3. 排查并根治 `EN Guanzhi S11` 坍塌、`EN Guocai S11` 漏行、`S11` 错位/虚增编号及 `CN S1 INV-S1-01` 等通用引擎/编排缺陷。
