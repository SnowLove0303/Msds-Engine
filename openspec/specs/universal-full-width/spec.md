# universal-full-width Specification

## Purpose
Standardize multi-tier indentation and semicolon enum splitting in full-width outlines, preserve run bold state across rich-text subscript/superscript splitting, and enforce L1 user mappings for custom labels alongside L3 audit checks.
## Requirements

### Requirement: 通栏多层级缩进与分号枚举通用拆行 [ISSUE-01, ISSUE-03]
通用引擎 SHALL 仅依据纯结构信号（`hierarchyLevel`、冒号/分号边界、拓扑 `tierA` 与 `indentStepDxa`）计算通栏缩进与拆行，禁止写死任何行业词或章节号。

#### Scenario: 多层级 SUB_LABEL 缩进（正例）
- **WHEN** `resolveUnifiedRoleParam` 在 `full_width` 大纲上下文接收 `roleKey = 'SUB_LABEL'` 且 `hierarchyLevel >= 2`
- **THEN** 计算 `indentDxa = baseAnchor + hierarchyLevel * safeStepDxa`（如 `420 + 2 * 480 = 1380`），而非固定返回一级子标签缩进 `900`。

#### Scenario: 分号枚举自动拆行（异构例）
- **WHEN** 通栏行符合 `Label：V1；V2；...` 且分号分隔项数 `>= splitSemicolonEnumThreshold`
- **THEN** 拆分为 `Label：`（当前层级，标签加粗）+ 独立子行 `V1`、`V2`...（`hierarchyLevel + 1`）。

#### Scenario: 模板阶梯不足时的外推（边界例）
- **WHEN** 模板仅提取到 `[0, 420, 480]` 等不足 4 级的 `indentTiersDxa`
- **THEN** 依据 `indentStepDxa` 自动外推补齐至 4 级以上阶梯，且不改变已有非零基线档位。

### Requirement: 富文本上下标拆分继承原 Run 加粗状态 [ISSUE-02]
编辑器在执行化学式/毒理指标上下标拆分时 SHALL 保留原 `<w:r>` 节点的加粗属性。

#### Scenario: 多段通栏格含 LD50/CO2 标签拆分（正例）
- **WHEN** `applyTopologyTypographyLock` 在 `isMultiParaOutlineCell === true`（`roleBold === undefined`）的段落中拆分 `LD50` 或 `CO2`
- **THEN** 新建的 `cloneR` 继承原 `rNode` 的 `<w:b>` 状态，确保加粗标签不失粗、常规数值不被误加粗。

### Requirement: L1 用户映射驱动非标标签补全与 L3 审计防漏检 [ISSUE-04, ISSUE-05]
具体标签补号、跨节归位与成分/指标角色区分 SHALL 通过 L1 `user_config.db` 与 Context 2 治理完成，L3 机械审计 SHALL 检出未消解的 `RED_WARNING` 与超阈值未拆行。

#### Scenario: L1 映射驱动与 L3 阻断拦截（正例）
- **WHEN** L1 `user_config.db` 配置了标签映射与父级归属且 Context 2 仍残留未消解告警或超阈值未拆行
- **THEN** Context 2 按 L1 映射补齐角色/归属，L3 审计在存在未消解告警或未拆行时输出明确发现项而非静默放行。
