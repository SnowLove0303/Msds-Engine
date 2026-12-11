# Design: PU-8112 通用层与治理层闭环设计（三元分账 + Axiom 85 论证）

## 一、 三元分账（Engine Primitives / Pluggable Schema / Sample Fixtures）与 Class A–D 判定

| 问题编号 | 归属层级 | Class 分类 | 原因与边界定位 |
| :--- | :--- | :--- | :--- |
| `[ISSUE-01]` | Engine Primitives (`L2`) | **Class D** | `full-width-renderer.js` 绘图段落硬设 `SUB_LABEL` L1 且 `hasMetaRole` 仅认 `outlineRole` 忽略 `roleParamsKey` |
| `[ISSUE-02]` | Engine Primitives (`L2`) | **Class D** | `typography-projector.js` 2 列标签格仅替换 `both/distribute`，漏覆写模板残留 `center` |
| `[ISSUE-03]` | Sample/Context 2 (`L1`) | **Class A** | `PU-8112` Context 2 补齐 `3.2 成分：` 引导行，不动源码 |
| `[ISSUE-04]` | Engine + Context 2 (`L2`/`L1`) | **Class D/A** | `editor-pipeline.js` `prune` 需按邻接/显式空子标签规则避免保护无值孤立模板残留行；Context 2 确保不引入空标签 |
| `[ISSUE-05]` | Engine Primitives (`L2`) | **Class D** | `computeSafeSeqTabStopDxa` 对 4 字符序号（含 3 数字+1 点）未计入加粗余量与 CJK 字体宽，致 `420 dxa` 跳格 |
| `[ISSUE-06]` | Engine Primitives (`L2`) | **Class D** | `typography-projector.js` S13 受 `[ISSUE-02]` 居中残留；S15 `clearParagraphIndent` 仅删 `<w:ind>` 未显式 `left=0, firstLine=0` |
| `[ISSUE-07]` | Engine + L1 Schema (`L2`/`L1`) | **Class D/B** | `docx-header-footer.js` 日期正则/槽位及页脚实体匹配未覆盖含脏前缀 `P` 与中文日期格式 `YYYY年MM月DD日`，且缺页脚型号审计拦截 |
| `[ISSUE-08]` | 体系治理与测试 (`L2`/`L1`) | **Class D** | 增加单元/回归测试锁死上述 L2 不变量，防止再次退化 |
| `[ISSUE-09]` | Context 2 (`L1`) | **Class A** | 完善 `PU-8112` Context 2 与黄金案例结构对齐 |
| `[ISSUE-10]` | Engine Primitives (`L2`) | **Class D** | `typography-projector.js` 空值单元格 `setParagraphMarkStyleNodes` 未显式传入 `bold: false` 清除模板 `<w:b/>` |
| `[ISSUE-11]` | Engine Audit (`L2`) | **Class D** | `stage-audit-runner.js` / `audit-report-writer.js` 对跨预设交付物未豁免已被 S1 预设替换的原厂公司联系数字 |

## 二、 拟变范围清单 vs 保持现状承诺清单（双清单）

### 拟变范围清单（因果角色）
1. `web/src/editor/typography-projector.js`（**L2 核心投影**）：修复 2 列标签格 `center` 覆写、单列正文显式 `left=0, firstLine=0`、空值段落标记显式 `bold: false`。
2. `web/src/editor/full-width-renderer.js`（**L2 通栏渲染**）：绘图段落绑定为下级值 `VALUE_LINE`（L2 缩进）；`hasMetaRole` 兼容 `roleParamsKey` / `outlineRole`。
3. `web/src/topology-classification-schema.js`（**L2 序号制表位原语**）：修正 `computeSafeSeqTabStopDxa` 加粗/字符数安全包络，防止 4 字符序号（`9.12`/`10.3`）碰撞 `420 dxa`。
4. `web/src/ooxml/docx-header-footer.js`（**L2 页眉页脚原语**）：修复页脚中文日期 `YYYY年MM月DD日` 与脏前缀识别，确保页脚型号与修订日期 100% 覆写。
5. `web/src/editor/editor-pipeline.js`（**L2 剪枝/锁排协同**）：修剪空值孤立子标签（如 S8 模板残留无值 `建议：` 行）。
6. `web/src/orchestrator/stage-audit-runner.js` & `web/src/audit/audit-report-writer.js` & `web/src/audit/layout-health-audit.js`（**L2 审计**）：跨预设 S1 替换字段指纹豁免 + 页脚旧型号/脏前缀审计拦截。
7. `output/PU-8112/*`（**L1 Context 2 治理产物**）：补齐 `3.2 成分：` 并重新执行阶段 B 与三任务审计。
8. `web/test/*`（**L2 回归测试**）：补充上述不变量单测。

### 保持现状承诺清单
- **不改** L1 `user_config.db` 既有黄金案例与已验收 62 型号数据；
- **不改** `MSDS_Studio_Agent_Test_Kit` 既有三任务审计脚本协议；
- **不改** 无关的 S11 毒理、S14 运输或 PDF 导出基础引擎；
- **不引入** 任何型号名（`PU-8112`、`PEA-4139`）、具体词汇（`GHS-象形图`、`建议`、`处理方法`、`国务院令`）或具体数字硬编码。

## 三、 Axiom 85 四维通用性论证与正反例（L2 改动全量覆盖）

1. **情境剥离成立性**：删去 `PU-8112`、`PEA-4139`、`国彩` 全部样本后，以下规律在任何双语结构化文档中均成立：
   - 模板单元格不应向目标内容泄露 `center` / `firstLine` / `<w:b/>`；
   - 4 字符序号（`X.XX` / `XX.X`）加粗渲染宽度需要高于 `420 dxa` 的安全制表位；
   - 嵌入图像作为某标签的下级值应采用 `L2` 相对缩进；
   - 跨主体预设替换的槽位数字不应再用原主体数字作指纹拦截。
2. **不可外部化理由**：上述缺陷均为 OOXML DOM 写入属性、Tab 物理宽度几何计算、页脚正则解析与审计作用域过滤的纯算法/机制缺陷，无法仅靠 L1 配置修复。
3. **通用不变量声明**：
   - `INV-NO-TPL-LEAK`：任何写入/投影段落均显式声明对齐、缩进与空段加粗状态；
   - `INV-TAB-ENVELOPE`：任意 `seqText`（含加粗态）制表位满足 `tabPos >= renderedSeqWidth + minGap`；
   - `INV-SCOPE-FP`：指纹校验集合严格等于“全量事实集合 minus 预设合法覆写槽位集合”。
4. **$\ge 2$ 正交场景与双向反例（FP/FN）**：
   - **正例**：`PU-8112`（EN 源稿 -> CN/EN 冠志+国彩）、`PA-4821A`（CN 源稿含 4 字符 `11.10`）、任意带中文日期 `2026年08月05日` 的模板页脚。
   - **异构例**：页脚为 `ISO 2026-08-05` 英文格式、或 S2 无象形图（纯文本 `None`）、或单主体生产（不替换 S1）。
   - **反例（FP/FN 防护）**：
     - FP 防护：`verifyFactFingerprints` 仅豁免预设实际覆写的 S1 槽位原数字，绝不豁免 S2–S16 化学事实数字（如 `591`、`30-40`、`121-44-8`）；
     - FN 防护：`computeSafeSeqTabStopDxa` 对 2 位短序号（`1.1`）仍保持紧凑 `tierA`（`420 dxa`），仅当字符宽度+加粗余量超过 `tierA` 时平滑升档。
