# Proposal: Context 2 通用序号保留与补齐、标签/值分离及 S3/S11 清洗治理

## 背景与问题摘要
在 `PU-1004` 单盲测试审阅中，发现 `Context 2` 生成与渲染链路存在 7 项通用性缺陷（`ISSUE-01` ~ `ISSUE-07`）：
1. **序号丢失与未补齐（ISSUE-01）**：`parseSeqLabel()` 剥离 `seq` 后，部分交付流程丢弃 `seq` 列或未对重号/断层（如 S9 `9.20` 重号、S2 断层）进行通用补齐/顺延。
2. **标签/值/分类未分离（ISSUE-02）**：部分 Context 2 Markdown 将序号、标签、值与多列表格合并进单列 `textCn`，破坏了标签（`labelCn`）、值（`valueCn`）、角色（`role`）的正交分离。
3. **S3 误分类（ISSUE-03）**：`context-governor.js` 对 `cells.length >= 3` 的行无条件判定为 `COMPONENT_ROW`（`DATA_ROW`），导致 `3.2成分 | |` 小节标题与全空行被误入成分数据行。
4. **S11 非规范占位符 `—`（ISSUE-04）**：源表 `&nbsp;` 间隔行与缺失标签字段被硬写入 `'—'` 占位符。
5. **S11 重复“无数据”说明行（ISSUE-05）**：HTML `rowspan` 展开后的单列 `"无数据资料。"` 续行被 `isSingle` 误判为独立 `EXPLANATION` 行。
6. **层级归属不准（ISSUE-06）**：S1 从属字段（`中文名称`/`化学品分类`/`供应商名称`等）扁平为 `L0`，S2 `GB 12268` 法规说明误挂到 `L1 环境危险` 下成为 `L2`。
7. **归一化译文匹配与多列表格回填（ISSUE-07）**：`resolveTranslationWithPriority` 仅做精确字符串匹配，文本清洗（补空格/改号）后失配；多列表格 `cellsEn` 未逐格输出。

## 通用性目标（L2 零硬编码）
所有修复均以**通用结构规则与 L1 策略驱动**落地于 `context-governor.js`、`context-universal-governor.js` 及 Context 2 序列化链路，严禁绑定任何特定型号或品牌字面量。
