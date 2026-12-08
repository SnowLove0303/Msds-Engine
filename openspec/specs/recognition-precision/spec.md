# recognition-precision Specification

## Purpose
Specify fuzzy section-header recognition and dirty prefix cleansing, multi-line/multi-tier paragraph parsing inside table cells, anti-pseudo-label heuristics on narrative continuation lines, and accurate classification of introductory statements.
## Requirements

### Requirement: REQ-ANN-1 章节大标题容差识别与前缀清洗契约
系统 SHALL 支持章节序号前附带杂质字符（如 `v/V`、空格）的容差匹配，并自动清洗前缀以提取标准标题。

#### Scenario: 容差匹配杂质前缀标题
- **WHEN**: 当行首文本匹配 `^\s*(?:v|V)?\s*(\d{1,2})[\.、\s]+(.*)$` 且包含对应章节核心关键词时
- **THEN**: 系统 SHALL 判定该行为 `章节标题`，并自动清洗去除 `v/V` 杂质前缀，确保输出的标题为 `1.物料及供应商标识` 等规范形式。

---

### Requirement: REQ-ANN-2 单元格内多行多层级段落穿透契约
系统 SHALL 支持对单单元格内混合的多段文本执行细粒度层级穿透与拆解。

#### Scenario: 穿透 Section 2 等复合单单元格
- **WHEN**: 遇到 Section 2 等单元格包含多行混合文本且含有内部标签与值模式时
- **THEN**: 引擎 SHALL 将其逐行穿透拆解为多条结构化记录，准确区分 `一级题头/说明行`（如“物质或混合物分类”）、`标签`（如“GHS分类：”、“GHS象形图：”）与对应 `数据值`（如“根据GHS不属于危险物”）。

---

### Requirement: REQ-ANN-3 续行值与叙述句反伪标签判定契约
系统 SHALL 准确识别前置条款之后的续行长句叙述，严禁仅因单列排版将其误标为标签。

#### Scenario: 判定 5.3 等章节后续说明句
- **WHEN**: 某一行处于带序号的条款（如 5.3）之后，且自身为纯叙述句、无冒号、字数较长（如“在着火或爆炸情况下，不要吸进烟尘。”）时
- **THEN**: 系统 SHALL 判定其属性为 `说明行`（续行说明），标签列显示为 `—`，内容完整保留在内容列中，绝对严禁标记为 `标签`。

---

### Requirement: REQ-ANN-4 章节引导说明语精准归类契约
系统 SHALL 正确识别单列或通栏状态下的章节前置引导语或免责声明，即使含有末尾冒号也必须归类为说明行。

#### Scenario: 识别类似产品评估与法规引导语
- **WHEN**: 遇到匹配 `/风险评估|毒理学研究|法规要求|其它规定|其他规定|免责声明/` 的单列行或右格为空的引导行（如“类似产品的风险评估数据：”、“其它的规定：”）时
- **THEN**: 系统 SHALL 将其属性精准判定为 `说明行`，杜绝将其误归类为普通键值对标签。
