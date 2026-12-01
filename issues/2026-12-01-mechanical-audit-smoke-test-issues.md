# 通用机械审计冒烟测试问题清单 (`PA-4902` 实测)

> **测试日期**：2026-12-01  
> **测试对象**：`PA-4902_ZH_冠志.docx`（对比母版识别拓扑 + L1 `user_config.db` 策略 + 合流 `EffectiveTopology`）  
> **状态**：已立案待确认（未修改源码）

---

## 一、冒烟测试总览

| 审计子模块 | `ok` | 检查项数 | Findings 数 | 主要结论 |
| :--- | :---: | :---: | :---: | :--- |
| `auditTopologyParameterConformance` | `true` | `669` | `77` (`WARNING`) | 全局字体/字号/行高/内边距一致；存在列宽、边框、角色原型假告警 |
| `auditContentClassificationConformance` | `false` | `1627` | `117` (`32 ERROR` + `85 WARNING`) | 识别器角色错标与 `TABLE_HEADER` 对齐基准偏差导致大量假 `ERROR`/`WARNING` |
| `auditStructureAndLayoutHealth` | `true` | `16` | `0` | 结构健康度（单行最小行高、内边距、防拆行、无误缩进）全部正常 |

---

## 二、详细问题清单（`[ISSUE-01]` ~ `[ISSUE-05]`）

### `[ISSUE-01]` 识别器对多段大纲与无空格编号标签角色错标（`32 ERROR` + `48 WARNING`）
- **现象**：
  - `S2 r1` 中 `"2.2标签要素：无"`、`"2.3危险性说明"`、`"2.4防范说明"` 被识别为 `SUB_LABEL` / `VALUE_LINE`（而非 `SEQUENCED_LABEL`），导致 `auditContentClassificationConformance` 按 `SUB_LABEL (900 dxa)` 报错 `CLASSIFICATION_INDENT_MISMATCH`、`CLASSIFICATION_HANGING_MISMATCH`、`CLASSIFICATION_BOLD_MISMATCH`（共 `32` 条 `ERROR`）。
  - `S1 r1`（`1.1 产品名称：`）等带序号行被识别为 `SUB_LABEL`（期望 `hanging=0`），实际应为 `SEQUENCED_LABEL`（`hanging=420`），触发 `48` 条 `CLASSIFICATION_HANGING_MISMATCH` `WARNING`。
- **根因**：`template-topology-recognizer.js` 在解析单元格/段落 `role` 时未统一将 `^\d+\.\d+`（含无空格中文连接）识别为 `SEQUENCED_LABEL`，且部分多段大纲行角色回退不准。
- **拟议方案**：修正 `template-topology-recognizer.js` 的序号识别规则，将所有 `^\d+\.\d+` 标签行统一归类为 `SEQUENCED_LABEL`。

### `[ISSUE-02]` `geometryProfile` 缺失 `standardTableWidthDxa` 与 `standardTwoColGridDxa`（`12 WARNING`）
- **现象**：`recognizeTemplateTopology` 输出的 `geometryProfile` 仅包含 `standardRowHeightDxa`、`rowHeightRule`、`standardCellMargins`，缺失全篇众数表宽 `standardTableWidthDxa` 与 2 列众数列宽 `standardTwoColGridDxa`（目前仅在 `template-editor.js` 内局部计算）。
- **后果**：`auditTopologyParameterConformance` 退化为拿母版 `S1~S8` 的历史脏列宽 `3519/6262` 去比对产物统一后的 `3504/6277`，误报 `12` 条 `TOPO_PARAM_COL_WIDTH_DRIFT`。
- **拟议方案**：在 `template-topology-recognizer.js` 的 `geometryProfile` 中正式选举并输出 `standardTableWidthDxa` 与 `standardTwoColGridDxa`，供上游构建、编辑器与机械审计统一引用。

### `[ISSUE-03]` `TABLE_HEADER` 对齐基准与通用编辑器相反（`15 WARNING`）
- **现象**：`EffectiveTopology` 中 `roleMappings.TABLE_HEADER.align` 默认是 `left`，而编辑器对多列网格表头（如 `S3` 成分表头）强制居中 `center`，触发 `15` 条 `CLASSIFICATION_ALIGN_MISMATCH`。
- **根因**：`topology-classification-schema.js` 中 `TABLE_HEADER` 未按 `multi_col` 网格语义对齐 `center`。
- **拟议方案**：在 `resolveUnifiedRoleParam` 中明确 `TABLE_HEADER` 在 `multi_col` 网格下期望对齐为 `center`。

### `[ISSUE-04]` `S13` 合法顶格 `0 dxa` 被母版历史脏缩进 `34 dxa` 误报（`1 WARNING`）
- **现象**：`Section 13 大纲缩进 0 dxa 未落在合流拓扑阶梯 [34, 420, 480, 900, 960, 1380] 内`。
- **根因**：母版 `S13` 存在 `34 dxa` 历史脏数据，产物已正确清零为 `0 dxa`，但 `allowedIndents` 未默认包含 `0`。
- **拟议方案**：`TOPO_PARAM_OUTLINE_INDENT_DRIFT` 的 `allowedIndents` 默认纳入 `0 dxa` 顶格基准。

### `[ISSUE-05]` 边框策略与增强型 `cantSplit` 原型噪点（`34 + 26 WARNING`）
- **现象**：
  - `TOPO_PARAM_BORDER_MISMATCH`（`34` 条）：母版 `S1~S7` 内框为 `single`，产物统一投影为 `dotted`。
  - `TOPO_PARAM_ROLE_STYLE_MISMATCH`（`26` 条）：如 `SECTION_HEADER.cantSplit (true != false)`（产物刻意增强了 `cantSplit` 防跨页撕裂）。
- **拟议方案**：明确全篇统一内框策略（沿用母版各节框线或统一为全局众数框线），并将 `cantSplit: true` 增强从降级告警中豁免。
