## ADDED Requirements

### Requirement: 通用事实指纹提取净化（仅限语义正文，禁止元数据与连字符拆段误判）
`extractNumericAndCasFingerprints` MUST 仅从语义正文文本中提取 CAS 与数值指纹：
- 对结构化对象输入，MUST 跳过内部元数据、路径、哈希摘要、XML/样式/几何/排版参数字段，不得裸序列化整个对象；
- 连字符 `-` 紧跟在数字后（如日期 `2025-12-25`、电话 `86-20-82567990`、编号 `PA-4902`）MUST 作为分隔符处理，不得将后续数字误识别为负数（如 `-12`、`-25`）。

#### Scenario: 含日期与连字符编号的 Context2 对象指纹校验
- **WHEN** `verifyFactFingerprints` 校验包含 `date: "2025-12-25"`、内部 `translationsDigest` 与 `tableWidthDxa: 9781` 的 `context2` 对象与对应正文
- **THEN** 不得把 `9781`、`-12`、`-25` 或哈希中的数字列为缺失指纹，校验结果 `ok === true`。

### Requirement: 翻译记忆库序号中立性
`web/src/translation-memory.json` 中不带序号前缀的中文标签键 MUST NOT 在译文中硬编码固定小节序号（如 `9.5 `），小节序号 MUST 由文档自身 `item.seq` 动态绑定。

#### Scenario: 非标小节顺序文档翻译 Section 9 标签
- **WHEN** 源文件第 9 节中 `9.4 初沸点：` 查表翻译
- **THEN** `translation-memory.json` 返回纯语义译文 `"Initial boiling point:"`，与 `item.seq = "9.4"` 组合为 `"9.4\tInitial boiling point:"`。
