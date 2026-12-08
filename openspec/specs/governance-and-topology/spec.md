# governance-and-topology Specification

## Purpose
Establish generic single-column pseudo-KV splitting (`label:\nvalue`), L1-configurable Section 2 outline policies (`2.1`..`2.4` + independent P-code lines), outline container typography/audit locks, compact row-level tab envelopes, and bilingual role/spacing alignment.
## Requirements

### Requirement: 杂乱源文件单列伪 KV 通用拆解 (`[ISSUE-01]`)
当双列 KV/HYBRID 章节中出现仅 1 列的单元格，且文本符合“短标签（`<= 12` 中文字或 `<= 40` 英文字母）+ 冒号 + 换行 + 非空正文”（如 `其他：\r\n无数据资料。`）时，L2 治理层 MUST 将其拆解升格为标准 `KV_PAIR`（左列加粗标签、右列常规值）。

#### Scenario: S12 `其他：\r\n无数据资料。` 拆解为双列 KV
- **WHEN** 源文档 S12 存在单列 `其他：\r\n无数据资料。` 夹在 `12.1` 与 `12.2` 之间
- **THEN** Context 2 与最终 CN/EN DOCX 均输出为两列 KV（`其他：` | `无数据资料。` 与 `Other:` | `No data available.`），左列加粗、右列常规。

### Requirement: Section 2 L1 统一序号父级标签与 P 值换行策略 (`[ISSUE-06]`)
L1 用户策略 MUST 支持配置 `section2OutlinePolicy`（含标准父级序号序列 `2.1` / `2.2` / `2.3 防范说明：` / `2.4 其他危险：`、同级子标签平级及 `breakBeforeCodedStatements: true`），L2 通用层按策略自动补号/重排并将全部 P 值独立换行对齐至 Level 2。

#### Scenario: `PU-1004` Section 2 应用冠志 L1 策略
- **WHEN** `PU-1004` 源文缺失 `2.3` 且 `其他危险` 无序号、`P405`/`P501` 与标签同行或相邻
- **THEN** `2.1`/`2.2`/`2.3 防范说明：`/`2.4 其他危险：` 为 Level-0 `SEQUENCED_LABEL`（加粗），`预防措施：`/`事故响应：`/`安全储存：`/`废弃处置：` 为 Level-1 平级 `SUB_LABEL`（加粗），所有 `P2xx..P5xx` 独立成行作为 Level-2 `VALUE_LINE`（常规、不加粗）。

### Requirement: Section 2 容器一致性与全段落审计 (`[ISSUE-02]`)
系统 MUST 确保 `FULL_WIDTH_OUTLINE` 章节渲染为无错列通栏容器并显式写入字体/字号；机械审计 MUST 对通栏大纲所有段落执行缩进/加粗/角色核验并在 `ERROR > 0` 时阻断发布。

#### Scenario: 通栏大纲错列或漏加粗时机械审计阻断
- **WHEN** `FULL_WIDTH_OUTLINE` 章节出现缺失显式字体字号或 `SUB_LABEL` 加粗丢失
- **THEN** 机械审计 MUST 报出 `ERROR` 并阻断交付发布。

### Requirement: 紧凑序号制表位与按行对齐 (`[ISSUE-03]`)
系统 MUST 按行序号长度计算紧凑 `tabStopDxa` 与 `hangingDxa`，禁止因同一节存在 `11.10` 等五字符序号而将 `11.1–11.9` 拉宽至 `599 dxa`。

#### Scenario: 短序号与五字符序号共存时的独立紧凑缩进
- **WHEN** 同一表格内并存 `11.1`（4 字符）与 `11.10`（5 字符）行
- **THEN** `11.1` SHALL 保持紧凑制表位与悬挂缩进，不被 `11.10` 的包络拉宽。

### Requirement: 跨语言角色对称与拓扑样式基准锁定 (`[ISSUE-04]`, `[ISSUE-05]`)
系统 MUST 保持 CN/EN 同义节点 `SUB_LABEL` 加粗、冒号及分段对称；并在写入/克隆行时统一锁定单元格 `vAlign`、段落 `lineSpacing` 与 `lineRule` 至目标拓扑基准，消除漂移警告。

#### Scenario: CN 与 EN 同义子节点行距与加粗对称锁定
- **WHEN** 导出成对 CN 与 EN 交付物
- **THEN** 同义 `SUB_LABEL` 保持对称加粗与冒号规范，且单元格 `vAlign`/`lineSpacing`/`lineRule` 与模板基准零漂移。
