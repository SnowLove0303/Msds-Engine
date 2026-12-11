# topology-governance Specification

## Purpose
定义通用排版拓扑投影、序号制表位安全包络、绘图子值缩进、页脚强制覆写及跨预设指纹豁免的 L2 通用不变量与 L1 策略接线契约。

## Requirements

### Requirement: 通用排版投影全量覆写契约（`REQ-TOPO-OVERRIDE-01`）
在分列标签格与单列正文格投影时，投影层 MUST 全量覆写水平对齐（`<w:jc>`）、段落缩进（显式归零 `left`/`firstLine` 而非仅删除节点）与空值段落标记粗细（`<w:pPr><w:rPr><w:b/>`），不得继承源模板单元格残留的居中对齐、首行缩进或加粗标记。

#### Scenario: 模板残留居中或首行缩进的异构章节渲染
- **WHEN** 模板 S3 `3.1` 或 S13 `处理方法：` 单元格携带 `<w:jc w:val="center"/>`，或 S15 正文样式带有首行缩进且 S8 右列为空 `""`
- **THEN** 投影后 2 列标签格强制左对齐（`left`）、单列正文显式 `w:left="0" w:firstLine="0"`、空值右侧格移除 `<w:b/>`，机械审计零对齐/加粗报错。

### Requirement: 序号制表位加粗与字宽安全包络（`REQ-SEQ-TAB-ENVELOPE-01`）
`computeSafeSeqTabStopDxa` MUST 对含 4 个及以上字符的序号（如 `9.10`、`10.3`、`14.4`）计入加粗与东亚/西文字体渲染余量，确保制表位严格大于渲染文本宽度且不触发 Word/LibreOffice 默认制表位跳格。

#### Scenario: 四字符序号与三位数序号混排章节
- **WHEN** 章节包含 `9.1–9.14` 或 `10.1–14.4`（4 字符序号）且字体为 宋体/Times New Roman 加粗
- **THEN** 计算得到的 `tableTabDxa` 严格大于 `420 dxa` 安全下界（例如提升至 `tierB` 或安全余量上取整），所有序号与标签左边界垂直齐平，无跳格过宽。

### Requirement: 通栏大纲绘图下级缩进与标签元角色保真（`REQ-OUTLINE-DRAWING-INDENT-01`）
在通栏大纲格中，`SUB_LABEL` 行标签 MUST 依据 `roleParamsKey` 与 `hierarchyLevel` 稳定呈现为 L1 缩进与加粗，其紧随的绘图/象形图段落 MUST 作为 L2 子值获得下级相对缩进（`hierarchyLevel: 2`）。

#### Scenario: 含象形图占位与嵌入图像的 S2 大纲渲染
- **WHEN** Context 2 存在 `GHS-象形图：[象形图]`（`SUB_LABEL`, `hierarchyLevel: 1`）并伴随绘图节点
- **THEN** `"GHS-象形图："` 渲染为 L1 缩进且加粗，象形图图像段落渲染为 L2 相对缩进，与 `信号词：` 层级完全对称。

### Requirement: 页脚脏前缀清理与型号强制覆写（`REQ-FOOTER-OVERRIDE-01`）
页脚更新原语 MUST 识别并清除模板残留旧型号与修订日期异常前缀（如 `P修订日期：...`），将所有预设产物的页脚型号与修订日期强制覆写为当前任务目标值。

#### Scenario: 模板页脚含历史型号与脏前缀
- **WHEN** 模板页脚包含旧型号与 `P修订日期：YYYY年MM月DD日`
- **THEN** 覆写后全部交付物页脚均更新为当前 `modelCode` 与规范 `修订日期：YYYY年MM月DD日`，并纳入机械审计校验。

### Requirement: 跨公司预设替换的 S1 指纹豁免（`REQ-PRESET-FP-EXEMPT-01`）
当执行跨公司主体预设替换（如冠志源稿产出国彩交付物）时，事实指纹校验 MUST 基于生效后的 `governed` / 预设替换后语义作用域，或豁免已被预设合法替换的供应商联系字段数字，不得将原厂 S1 电话/传真/房号误报为 `CONTENT_FINGERPRINT_LOSS`。

#### Scenario: 冠志源稿产出国彩交付物
- **WHEN** 源稿 S1 含冠志地址房号/电话/传真，且本次任务以国彩预设覆写 S1 供应商信息
- **THEN** 事实指纹校验豁免被 S1 预设替换的原厂公司联系数字，同时 100% 严格校验 S2–S16 化学成分、CAS 与毒理/理化数字。
