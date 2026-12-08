# l2-ortho-batch2 Specification

## Purpose
Enforce zero model/section/business-lexicon literals in low-level OOXML renderers and decouple source semantic adapters and editors via dynamic section collection traversal and IoC dependency injection.
## Requirements

### Requirement: 底层 OOXML 渲染器零样本型号、零章节号与零业务词表 [REQ-01, REQ-04]
`web/src/ooxml-io.js` SHALL 不含任何样本型号（如 `PEA-4139`）、特定章节号分支（如 `sectionNumber === 2` / `isSection2` / `isSection11`）或硬编码中文成分/毒理词表，所有通栏边框与间距均由纯结构选项驱动。

#### Scenario: 通用通栏结构参数驱动（正例）
- **WHEN** 调用 `renderFullWidthRow` 传入 `borderMode: 'outer_only'` 与通用 `K:V` 文本
- **THEN** 按纯结构边框策略与冒号分隔切分标签/值加粗，不依赖任何章节号或中文词表。

### Requirement: 源适配器动态章节集合遍历与编辑器 IoC 解耦 [REQ-02, REQ-03, REQ-04]
`msds-source-semantic-adapter.js` SHALL 动态遍历识别到的章节集合（不写死 `1..16` 或 `currentSecNum === 2`）；`template-editor.js` SHALL 通过 `l1Provider` 注入消费 L1 配置而非静态导入 `user-config-db.js`。

#### Scenario: 等价回归与异构章节支持（异构例）
- **WHEN** 重新运行 `PA-4902` 全链路与 `npm run test:smoke`
- **THEN** `PA-4902` 全篇 `215` 段与 `68c00b2` 100% 一致，且所有工程门禁退出码为 `0`。
