# Specification: MSDS 结构不变量、翻译守恒与审计硬门禁

## ADDED Requirements

### Requirement: 1. Section 2 标签与值守恒规范 (REQ-01)
- **SHALL**: 当源文档 Section 2 显式包含 `GHS象形图：`（或英文等效标签）且其后紧跟非空值行（如 `根据GHS不属于危险物`）时，引擎 **SHALL** 完整保留该标签及其英文映射（`GHS Pictograms:`），不得因 `!isHazardous` 孤立删除标签行。
- **WHEN / THEN**: 当且仅当某标签在源文档中无对应值（或仅为空占位符）时才允许按零外生规则裁剪；任何情况下 **SHALL NOT** 产出连续两条内容完全相同的未标注分类行。

#### Scenario: 1. Section 2 标签与值守恒规范 (REQ-01) verified
- **WHEN** validating behavior governed by `1. Section 2 标签与值守恒规范 (REQ-01)`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: 2. Section 8 规范子节顺序契约 (REQ-02)
- **SHALL**: Section 8 无论源文档原始顺序如何、无论是否存在多列 OEL 表格，系统输出的唯一法定顺序 **SHALL** 为：
  1. `8.1 暴露控制` / `8.1 Exposure controls` 及其所属子项（呼吸系统防护、手部防护、眼睛防护、身体防护等）；
  2. `8.2 控制参数` / `8.2 Control parameters` 及其所属子项（`2006/121/EC` 说明或工作场所组分控制参数多列表）。
- **SHALL NOT**: 静态 `translation-memory.json` 或局部补丁不得包含将 `8.1` 映射到 `Control parameters` 或将 `8.2` 映射到 `Exposure controls` 的反向条目；子节序号必须在结构化阶段通过统一声明式契约生成，而非依赖多处条件分支覆盖。

#### Scenario: 2. Section 8 规范子节顺序契约 (REQ-02) verified
- **WHEN** validating behavior governed by `2. Section 8 规范子节顺序契约 (REQ-02)`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: 3. 系统底层防复发与契约守护 (REQ-04 & 提案 A)
- **SHALL**: 在 `web/src/audit/legal-invariants-oracle.json`（或统一不变量配置）中以声明式规则登记 S8 顺序、S2 标签守恒与单位守恒约束，避免针对 `PA-4000` 的单型号硬编码。
- **SHALL**: 建立自动化不变量与反例变异测试（Mutation Test）：当人为将 S8 顺序反转为 `8.1 控制参数 / 8.2 暴露控制` 或删除 `GHS象形图：` 时，机械审计必须返回非零失败（`FAIL` / `CRITICAL`）。

#### Scenario: 3. 系统底层防复发与契约守护 (REQ-04 & 提案 A) verified
- **WHEN** validating behavior governed by `3. 系统底层防复发与契约守护 (REQ-04 & 提案 A)`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: 4. 翻译与格式规范化体系 (REQ-05 & 提案 B)
- **SHALL**: 英文标签生成必须执行**通用源标签单位后缀透传规则**：当中文源标签包含 `/℃`（或 `/°C`）且英文映射未包含 `°C` 时，自动保留 `/°C`（如 `9.19 Minimum film-forming temperature (MFFT)/°C:`、`9.20 Glass transition temperature (Tg)/°C:`）。
- **SHALL**: 英文文本统一经过通用排版归一化管线（覆盖 `数字 + g/cm3` / `g/cm³` 等 SI 单位间距、`(e. g.,` → `(e.g.,`），包括来自数据库预设文本（如 `msds-db.js` S13 处置补充语句）的文本，不得绕过。

#### Scenario: 4. 翻译与格式规范化体系 (REQ-05 & 提案 B) verified
- **WHEN** validating behavior governed by `4. 翻译与格式规范化体系 (REQ-05 & 提案 B)`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: 5. 审计体系重构与盲测自证 (REQ-06 & 提案 C)
- **SHALL**: `web/src/staged-mechanical-audit.js` 必须新增以下通用机械审计规则（无型号硬编码）：
  1. **S8 规范顺序与语义绑定校验**：在 Context 2 与 4 份 DOCX 中校验 `8.1` 必为暴露控制/Exposure controls，`8.2` 必为控制参数/Control parameters，且 `8.1` 位置严格先于 `8.2`；
  2. **S2 相邻重复行与标签缺失校验**：检测同一单元格内连续完全相同的非空行，以及源文档含 `GHS象形图：` 时输出是否保留对应标签；
  3. **源/译温度单位守恒校验**：中文标签含 `/℃` 时，对应英文标签必须包含 `°C`；
  4. **英文 SI 单位与缩写间距校验**：通用检测 `数字+g/cm3`（缺失空格）与 `(e. g.,` 等异常空格。
- **WHEN / THEN (提案 C 盲测准入)**：在修复 `PA-4000` 产出物前，先对当前旧版 `PA-4000` 执行新版机械审计，审计结果 **SHALL** 准确报出上述全部已知问题（`ok === false`）。

#### Scenario: 5. 审计体系重构与盲测自证 (REQ-06 & 提案 C) verified
- **WHEN** validating behavior governed by `5. 审计体系重构与盲测自证 (REQ-06 & 提案 C)`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.
