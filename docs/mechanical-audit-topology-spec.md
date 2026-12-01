# 通用机械审计全量拓扑参数表与判定逻辑规范

> **定位**：纯结构与排版参数级机械审计（**本阶段暂不审计业务文本内容、事实指纹与双语翻译**）。
> **核心链路**：`产物 DOCX` → `recognizeTemplateTopology` 提取 **产出物完整结构/样式参数表** → 与 **`EffectiveTopology`（母版统一参数 + L1 `user_config.db` 策略层）** 逐项比对 → 输出结构化参数对照表与精确判定报告。

---

## 一、审计范围边界声明

| 维度 | 本阶段机械审计范围 | 说明 |
| :--- | :--- | :--- |
| **纳入审计** | 文档默认、页面版式、页眉页脚、正文流、表格几何（总宽/列宽/边框/内边距）、行属性（行高/防拆行/表头）、单元格属性（跨列/合并/对齐/底纹/内边距）、段落与字符样式（字体/字号/加粗/缩进/悬挂/制表位/行距段距）、角色投影一致性、L1 策略与拓扑冲突 | 100% 确定性物理 XML 与拓扑参数校验 |
| **暂不纳入** | `verifyFactFingerprints`（数字/CAS 守恒）、`auditExogenousInjection`（外生虚增）、`auditBilingualSegmentFidelity`（中英逐句保真）、`Context1/2` 语义抽取准确率 | 内容与语义审计拆分为独立阶段执行，不混入本模块 |

---

## 二、产出物完整内容节点与结构参数表（Output Parameter Schema）

产物 DOCX 经 `recognizeTemplateTopology` 解析后，形成由粗到细 **7 大层级** 的完整参数表（标注 `[已有]` 表示识别器已提取，`[待补]` 表示建议补齐导出）：

### 2.1 文档默认层（`docDefaults`）
| 参数路径 | 类型 | XML 来源 | 说明 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| `docDefaults.font` | `string` | `styles.xml -> docDefaults/rPrDefault/rFonts/@w:eastAsia` | 默认东亚字体 | `[已有]` |
| `docDefaults.asciiFont` | `string` | `styles.xml -> docDefaults/rPrDefault/rFonts/@w:ascii` | 默认西文字体 | `[已有]` |
| `docDefaults.sz` | `string` | `styles.xml -> docDefaults/rPrDefault/sz/@w:val` | 默认字号（半磅值，如 `24`=12pt） | `[已有]` |
| `docDefaults.lineSpacing` | `number` | `styles.xml -> docDefaults/pPrDefault/spacing/@w:line` | 默认行距（twips 或 240 倍率） | `[已有]` |
| `docDefaults.lineRule` | `string` | `styles.xml -> docDefaults/pPrDefault/spacing/@w:lineRule` | 行距规则（`auto`/`exact`/`atLeast`） | `[已有]` |
| `docDefaults.spaceBefore` / `spaceAfter` | `number` | `styles.xml -> docDefaults/pPrDefault/spacing/@w:before\|after` | 默认段前/段后距（dxa） | `[已有]` |

### 2.2 页面与节级版式层（`pageFormat`）
| 参数路径 | 类型 | XML 来源 | 说明 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| `pageFormat.pageSize.{widthDxa, heightDxa, orientation}` | `object` | `sectPr/pgSz` | 纸张宽高与方向（A4/Letter 等） | `[已有]` |
| `pageFormat.margins.{topDxa, bottomDxa, leftDxa, rightDxa, headerDxa, footerDxa, gutterDxa}` | `object` | `sectPr/pgMar` | 页边距、页眉页脚距、装订线 | `[已有]` |
| `pageFormat.titlePg` | `boolean` | `sectPr/titlePg` | 首页是否不同 | `[已有]` |

### 2.3 页眉页脚层（`headerFooterTopology`）
| 参数路径 | 类型 | XML 来源 | 说明 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| `headers[]` / `footers[]` | `array` | `word/header*.xml`, `word/footer*.xml` | 页眉页脚部件清单（`type`, `container`） | `[已有]` |
| `slots[].{slotRole, font, sz, align, widthDxa, rowHeightDxa, hasPageField}` | `object` | 页眉页脚内表格/段落 | 媒体槽位、页码域 (`PAGE`/`NUMPAGES`) 与排版样式 | `[已有]` |

### 2.4 正文流与表格框架层（`bodyFlow` & `sections[]`）
| 参数路径 | 类型 | XML 来源 | 说明 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| `bodyFlow.{preambleBlocksCount, trailingBlocksCount, pageBreakBetweenTablesCount}` | `object` | `w:body` 直接子段落 | 表前题头块、表后落款块、表间分页符数 | `[已有]` |
| `sectionsCount` | `number` | `sections.length` | 章节表格总数 | `[已有]` |
| `sections[i].sectionNumber` | `number` | 章节标题解析 | 章节序号（仅作索引，不作硬编码条件） | `[已有]` |
| `sections[i].layoutType` | `string` | 表体列数统计 | `FULL_WIDTH_OUTLINE` / `KV_TWO_COL` / `MULTI_COL_GRID` / `HYBRID` | `[已有]` |
| `sections[i].rowsCount` / `columnCount` | `number` | `rows.length` / `tblGrid` | 行数与网格列数 | `[已有]` |
| `sections[i].tableWidth` / `tableLayout` / `tableAlign` / `tableIndentDxa` | `object` | `tblPr/tblW`, `tblLayout`, `jc`, `tblInd` | 表格总宽（dxa）、固定/自动布局、对齐与表左缩进 | `[已有]` |
| `sections[i].columnWidths[]` | `number[]` | `tblGrid/gridCol/@w:w` | 物理列宽分布（dxa） | `[已有]` |
| `sections[i].borders.{top, bottom, left, right, insideH, insideV}` | `object` | `tblPr/tblBorders` | 六向边框（`val`, `sz`, `color`） | `[已有]` |
| `sections[i].cellMargins.{top, bottom, left, right}` | `object` | `tblPr/tblCellMar` | 表级默认单元格内边距（dxa） | `[已有]` |
| `sections[i].vMergeGroups[]` / `mediaSlots[]` | `array` | `vMerge`, `w:drawing` | 纵向合并组与图片插槽 | `[已有]` |
| `sections[i].outlineLevels[]` | `array` | 多段大纲归纳 | 各层级 `{indentLeft, bold}` 阶梯 | `[已有]` |

### 2.5 行级结构参数（`sections[i].rows[]`）
| 参数路径 | 类型 | XML 来源 | 说明 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| `rowIndex` | `number` | `w:tr` 序号 | 行索引（`0` 通常为标题行） | `[已有]` |
| `cellsCount` | `number` | `w:tc` 数量 | 该行物理单元格数 | `[已有]` |
| `cantSplit` | `boolean` | `trPr/cantSplit` | 是否禁止行内跨页拆行 | `[已有]` |
| `tblHeader` | `boolean` | `trPr/tblHeader` | 跨页时是否重复表头 | `[已有]` |
| `rowHeightDxa` / `hRule` | `number/string` | `trPr/trHeight/@w:val\|hRule` | 行高（dxa）及高度规则（`atLeast`/`exact`） | `[已有]` |

### 2.6 单元格级结构参数（`rows[r].cells[]`）
| 参数路径 | 类型 | XML 来源 | 说明 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| `cellIndex` / `gridSpan` | `number` | `tcPr/gridSpan` | 列索引与横向跨列数 | `[已有]` |
| `widthTwips` / `widthType` | `number/string` | `tcPr/tcW` | 单元格声明宽度（dxa） | `[已有]` |
| `vMerge` / `vAlign` | `string` | `tcPr/vMerge`, `vAlign` | 纵向合并态与垂直对齐（`center`/`top`/`bottom`） | `[已有]` |
| `shadingFill` / `tcBorders` | `string/object` | `tcPr/shd`, `tcBorders` | 单元格底纹填充色与局部边框覆写 | `[已有]` |
| `tcMar.{top, bottom, left, right}` | `object` | `tcPr/tcMar` | 单元格级内边距覆写（dxa） | `[已有]` |
| `paragraphsCount` / `lineBreakMode` | `number/string` | `w:p` / `w:br` | 段落数与换行方式（`single`/`multi_p`/`soft_br`） | `[已有]` |

### 2.7 段落与字符级内容节点参数（`styleProto` & `paragraphs[]`）
| 参数路径 | 类型 | XML 来源 | 说明 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| `role` | `string` | 节点语义角色 | `SECTION_HEADER` / `TABLE_HEADER` / `PARENT_LABEL` / `SEQUENCED_LABEL` / `SUB_LABEL` / `VALUE` / `VALUE_LINE` / `EXPLANATION` / `DATA_ROW` | `[已有]` |
| `align` | `string` | `pPr/jc/@w:val` | 水平对齐（`left`/`center`/`right`/`both`） | `[已有]` |
| `indentLeft` / `indentHanging` / `indentFirstLine` | `number` | `pPr/ind` | 左缩进、悬挂缩进、首行缩进（dxa） | `[已有]` |
| `tabs[]` / `seqTabPos` | `array/number` | `pPr/tabs/tab` | 制表位列表及序号后首制表位（dxa） | `[已有]` |
| `lineSpacing` / `lineRule` / `spaceBefore` / `spaceAfter` | `number/string` | `pPr/spacing` | 段落行距与段前段后距 | `[已有]` |
| `keepNext` / `keepLines` | `boolean` | `pPr/keepNext`, `keepLines` | 与下段同页 / 段内不分页 | `[已有]` |
| `font` / `asciiFont` / `csFont` | `string` | `rPr/rFonts` | 东亚字体 / 西文字体 / 复杂脚本字体 | `[已有]` |
| `sz` / `szCs` | `string` | `rPr/sz`, `szCs` | 字符字号（半磅） | `[已有]` |
| `bold` / `bCs` / `italic` / `color` | `boolean/string` | `rPr/b`, `bCs`, `i`, `color` | 加粗、斜体、颜色 | `[已有]` |
| `hasMixedRuns` | `boolean` | 多 Run 检测 | 同一段落是否包含加粗标签+常规值混排 | `[已有]` |
| **输出快照文件** `*_output_topology_params.json` | `file` | 落盘产物 | 将上述完整 7 层参数表独立落盘以便溯源与 diff | `[待补]` |

---

## 三、统一参数规定（EffectiveTopology）+ L1 策略层合流基准

### 3.1 参数来源与优先级规则
所有被审计的预期值**禁止写死任何魔数**，严格按以下三级优先级合流生成 `EffectiveTopology`：
1. **最高优先级：L1 用户治理策略层（`user_config.db` -> `user_governance_policies`）**
   - `outlineAlignment.indentStepChars`（如 `2` 字 → 动态换算 `Math.round(labelCharSz * 10 * chars)`，本母版 `24*10*2 = 480 dxa`）
   - `outlineAlignment.colWidthDxa` / `unwrapMultiLineValues`
   - 显式 `fontFamily` / `fontSize` / `roleMappings` 覆盖
   - **冲突门禁（Axiom 87）**：当 L1 策略与目标母版拓扑直接冲突且未见 `conflictResolutions` 裁定时，直接阻断（`POLICY_TOPOLOGY_CONFLICT_REQUIRES_RULING`）。
2. **第二优先级：母版全局统一几何与排版参数（`geometryProfile` + `typographyProfile`）**
   - `geometryProfile.standardTableWidthDxa`（全篇表格众数总宽，如 `9781 dxa`）
   - `geometryProfile.standardTwoColGridDxa`（全篇 2 列众数列宽，如 `[3519, 6262]`）
   - `geometryProfile.standardRowHeightDxa` + `rowHeightRule: 'atLeast'`（全篇表体单行众数最小行高，如 `258 dxa`）
   - `geometryProfile.standardCellMargins`（全篇表级众数内边距，如 `top=0, bottom=0, left=108, right=108 dxa`）
   - `typographyProfile.{fontFamily, asciiFontFamily, labelFontSize, valueFontSize, headerFontSize, seqFontSize, tabStops.{tierA, tierB, tier2, tier3, tier4}}`
3. **第三优先级：母版节级/角色原型（`sections[i]` + `stylePrototypes[role]`）**

### 3.2 统一角色参数投影矩阵（`resolveUnifiedRoleParam`）
| 内容角色 (`roleKey`) | 期望网格形态 | 期望字体 / 字号 | 期望加粗 | 期望水平对齐 | 期望左缩进 (`indentDxa`) / 悬挂 (`hangingDxa`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SECTION_HEADER` | `header` | `headerFont` / `headerFontSize` | `true` | `left` | `0` / `0` |
| `TABLE_HEADER` | `multi_col` | `fontFamily` / `labelFontSize` | `true` | `center` | `0` / `0` |
| `SEQUENCED_LABEL` | `kv` / `full_width` | `seqFont` / `seqFontSize` (序号) + `labelFont` (正文) | `true` | `left` | `tabStops` 动态档位（`tierA`/`tierB`） / 相等 `hangingDxa` |
| `PARENT_LABEL` | `kv` / `full_width` | `fontFamily` / `labelFontSize` | `true` | `left` | 通栏大纲=`0`；混合表=`tierA`；`hanging=0` |
| `SUB_LABEL` | `kv` / `full_width` | `fontFamily` / `labelFontSize` | `true` | `left` | **1) 纯单列无序号容器=`0`**；<br>**2) 混合/2列表=`tierA`**；<br>**3) 多段大纲=`tierA + stepDxa`（无序号父级=`stepDxa`）**；`hanging=0` |
| `VALUE` | `kv` | `fontFamily` / `valueFontSize` | `false` | `left` | `0` / `0`（禁用 `both`/`distribute`） |
| `VALUE_LINE` | `full_width` | `fontFamily` / `valueFontSize` | `false` | `left` | 大纲内文=`baseAnchor + 2*stepDxa`；`hanging=0` |
| `EXPLANATION` | `full_width` | `fontFamily` / `valueFontSize` | `false` | `left` | `0` / `0` |
| `DATA_ROW` | `multi_col` | `fontFamily` / `valueFontSize` | `false` | `center` | `0` / `0`（除分组标题行外统一居中） |

---

## 四、完整机械审计判定清单与逻辑（Rule Matrix）

### 域 1：前置门禁与交付完整性（3 条）
| `ruleId` | 级别 | 判定输入与逻辑 | 豁免边界 |
| :--- | :---: | :--- | :--- |
| `POLICY_TOPOLOGY_CONFLICT_REQUIRES_RULING` | `ERROR` | `userPolicy` 与 `targetTopology` 存在未裁定冲突 | 已有 `conflictResolutions` 裁定 |
| `DOCX_FILE_MISSING` / `TOPO_OUTPUT_MISSING` | `ERROR` | 物理 DOCX 文件缺失或解析失败 | 无 |
| `TOPO_COMPLETENESS_INCOMPLETE` | `ERROR` | `outputTopology.completenessCheck.ok !== true` | 无 |

### 域 2：全局文档默认、页面版式与页眉页脚（9 条）
| `ruleId` | 级别 | 判定逻辑与容差 | 豁免边界 |
| :--- | :---: | :--- | :--- |
| `TOPO_PARAM_DOC_DEFAULT_MISMATCH` | `WARNING` | `out.docDefaults.{font, sz, lineSpacing, lineRule}` vs `target.docDefaults` | 目标未提取该字段时跳过 |
| `TOPO_PARAM_PAGE_SIZE_MISMATCH` | `ERROR` | `widthDxa`, `heightDxa`（容差 `pageSizeDxa`）, `orientation` 一致性 | 无 |
| `TOPO_PARAM_MARGIN_DRIFT` | `WARNING` | `margins.{top,bottom,left,right,header,footer}Dxa` 偏差超出 `marginDxa` 容差 | 容差内放行 |
| `TOPO_PARAM_TITLEPG_MISMATCH` | `WARNING` | `out.pageFormat.titlePg !== target.pageFormat.titlePg` | 无 |
| `TOPO_PARAM_HF_MISSING` | `ERROR` | `target.headerFooterTopology.found === true` 但产物缺失页眉/页脚 | 母版无页眉页脚时不报 |
| `TOPO_PARAM_HEADER_COUNT_MISMATCH` | `WARNING` | 产物页眉部件数 ≠ 目标页眉部件数 | 无 |
| `TOPO_PARAM_FOOTER_COUNT_MISMATCH` | `WARNING` | 产物页脚部件数 ≠ 目标页脚部件数 | 无 |
| `TOPO_PARAM_FOOTER_PAGE_FIELD_MISSING` | `ERROR` | 目标页脚含 `PAGE_NUMBER_FIELD`，产物页脚缺失页码域 | 目标无页码域时不报 |
| `TOPO_PARAM_PREAMBLE_MISSING` | `WARNING` | 目标 `preambleBlocksCount > 0` 而产物表前引导块丢失 | 无 |

### 域 3：章节表格几何与框架审计（9 条）
| `ruleId` | 级别 | 判定逻辑与容差 | 豁免边界 |
| :--- | :---: | :--- | :--- |
| `TOPO_SECTION_MISSING` | `ERROR` | 目标存在的章节号在产物中缺失 | 无 |
| `TOPO_PARAM_EMPTY_SECTION_ROWS` | `ERROR` | 目标 `rowsCount > 0` 而产物该节行数为 `0` | 无 |
| `TOPO_PARAM_COL_COUNT_MISMATCH` | `ERROR` | `[建议修正基准]` 当目标与产物同为单列或同为2列时校验；跨形态（如 3 列合并为 2 列 KV）需结合 `isMultiColTplToTwoCol` 能力判定 | 合法网格重塑不误报 |
| `TOPO_PARAM_TABLE_WIDTH_DRIFT` | `ERROR` | `[建议统一基准]` 应以 `geometryProfile.standardTableWidthDxa`（如 `9781`）为唯一总宽基准，而非单节历史漂移宽 | 容差 `tableWidthDxa` 内放行 |
| `TOPO_PARAM_COL_WIDTH_DRIFT` | `WARNING` | `[建议统一基准]` 2 列网格应以 `geometryProfile.standardTwoColGridDxa`（如 `[3519, 6262]`）为基准，避免用母版单节脏宽 `3504` 报假漂移 | 容差 `colWidthDxa` 内放行 |
| `TOPO_PARAM_BORDER_MISMATCH` | `WARNING` | `borders.{top,bottom,left,right,insideH,insideV}.val` 与目标/统一边框策略比对 | 需区分继承母版 vs 全局统一框线 |
| `TOPO_PARAM_CELL_MARGIN_DRIFT` | `WARNING` | 非多段通栏大纲格的 `tcMar.{top,bottom}` 偏离 `standardCellMargins` | 多段通栏大纲格（`paragraphsCount > 1`）豁免 |
| `TOPO_PARAM_MEDIA_SLOT_MISSING` | `ERROR` | 目标有 `mediaSlots` 而产物该节缺失 `w:drawing` 槽位 | 目标无媒体槽位时不报 |
| `TOPO_PARAM_SECTION_PROP_MISMATCH` | `WARNING` | `layoutType` 等节属性变化 | `[建议修正]` 合法动态重塑（如 2 列母版转通栏）应降级或豁免 |

### 域 4：行级约束与版面健康度审计（4 条）
| `ruleId` | 级别 | 判定逻辑与容差 | 豁免边界 |
| :--- | :---: | :--- | :--- |
| `TOPO_PARAM_ROW_HEIGHT_DRIFT` | `WARNING` | 表体行（`rIdx > 0`）的 `rowHeightDxa !== standardRowHeightDxa` 或 `hRule !== 'atLeast'` | 标题行（`rIdx === 0`）与未设基准时跳过 |
| `LAYOUT_HEADER_SPLIT_RISK` | `WARNING` | 章节标题行（`rIdx === 0`）`cantSplit === false` | 无 |
| `LAYOUT_EXCESSIVE_ROW_HEIGHT` | `WARNING` | 2 列单行短文本（无 `\n` 且长度 `< 60`）残留 `rowHeightDxa > 450 && hRule !== 'atLeast'` | `hRule === 'atLeast'` 或多行文本豁免 |
| `LAYOUT_WRAP_RISK` | `WARNING` | 单元格存在连续无空格长串 `len >= 24 && len > Math.floor(widthTwips / 110)` | 宽度未知或正常断词文本跳过 |

### 域 5：内容节点分类与样式参数投影审计（10 条）
| `ruleId` | 级别 | 判定逻辑与容差 | 豁免边界 |
| :--- | :---: | :--- | :--- |
| `CLASSIFICATION_GRID_TYPE_MISMATCH` | `ERROR` | 节点所在行 `gridType` 与 `expectedParam.gridType` 不符 | `SEQUENCED_LABEL`/`SUB_LABEL`/`PARENT_LABEL` 允许在 `kv` 与 `full_width` 间合法形态出现 |
| `CLASSIFICATION_INDENT_MISMATCH` | `ERROR` | `actualProto.indentLeft` 偏离 `expectedParam.indentDxa`（超出 `indentDxa` 容差） | 纯单列无序号容器 `SUB_LABEL` 允许为 `0`；带 `tierB` 序号标签允许 `tierB` |
| `CLASSIFICATION_HANGING_MISMATCH` | `ERROR/WARNING` | `actualProto.indentHanging` 偏离 `expectedParam.hangingDxa`（大纲内无序号标签禁止 `hanging > 0`） | 无 |
| `CLASSIFICATION_FONT_SIZE_MISMATCH` | `ERROR` | `actualProto.sz !== expectedParam.fontSize` | 无 |
| `CLASSIFICATION_FONT_FAMILY_MISMATCH` | `ERROR` | `actualProto.font !== expectedParam.fontFamily` | 无 |
| `CLASSIFICATION_BOLD_MISMATCH` | `ERROR` | `actualProto.bold !== expectedParam.expectedBold` | 同一段落存在 `hasMixedRuns` 且允许 `boldLabel && !boldValue` 时豁免 |
| `CLASSIFICATION_ALIGN_MISMATCH` | `WARNING` | `actualProto.align !== expectedParam.align` | 禁用 `both`/`distribute` |
| `CLASSIFICATION_SPACING_DRIFT` | `WARNING` | `[待补]` 段落 `lineSpacing` / `lineRule` 偏离统一行距规范 | 未配置统一行距时跳过 |
| `STRUCT_ORPHAN_SUBLABEL_UNSTYLED` | `ERROR` | 已由 `Context2`/母版/`L1` 声明为 `SUB_LABEL` 的 1 列单段或 2 列首格出现 `bold=false`、`align='center'` 或非豁免下的 `indentLeft=0` | 多段通栏大纲格（`paragraphsCount > 1`）与纯单列无序号容器缩进豁免 |
| `STRUCT_GRID_ALIGN_DRIFT` | `WARNING` | 多列网格（`cells >= 3` 且 `>=2` 非空、非分组标题行）存在非 `center` 单元格 | 分组标题行豁免 |

### 域 6：大纲多段层级专项审计（2 条）
| `ruleId` | 级别 | 判定逻辑与容差 | 豁免边界 |
| :--- | :---: | :--- | :--- |
| `TOPO_PARAM_OUTLINE_INDENT_DRIFT` | `WARNING` | 节内实际缩进值未落在目标/统一缩进阶梯集合内 | `[建议修正基准]` 当 L1 `indentStepChars`（如 `2` 字=`480 dxa`）主动改写了大纲阶梯时，应以 **`EffectiveTopology` 合并后阶梯**（而非旧母版原始阶梯）为基准，消除 `S11 480 dxa`、`S8 420 dxa` 假告警 |
| `OUTLINE_STEP_MISMATCH` | `ERROR` | 多段大纲内部子项相对父项的缩进差值不符合 `L1 indentStepDxa`（如 `480 dxa`） | 无 |

---

## 五、基于本次规范的 5 项现存缺口诊断（后续优化靶点）

对照上述规范，当前 [universal-mechanical-audit.js](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/universal-mechanical-audit.js) 存在 5 个明确待优化项：

1. **剥离内容审计职责**：`auditDocxDeliverables` 目前仍硬绑定调用 `auditDeliverableFingerprintsAndRoles`（内容指纹与词义），应加 `includeContentAudit = false` 开关或彻底拆出，确保拓扑机械审计纯洁独立。
2. **输出完整产物参数表 JSON**：当前只落盘精简报告 `*_universal_audit_report.json`，尚未把产物 DOCX 解析出的 **7 层完整拓扑与节点参数表**（Section 2 Schema）单独落盘供人工/下游对比。
3. **修复 `EffectiveTopology` 基准未合流导致的假 `WARNING`**：
   - `TOPO_PARAM_OUTLINE_INDENT_DRIFT` 仍拿产物缩进比对未合流 L1 策略的母版旧阶梯（导致 `S8 420`、`S11 480` 误报）；
   - `TOPO_PARAM_COL_WIDTH_DRIFT` 仍拿产物统一列宽 `[3519, 6262]` 比对母版单节脏宽 `3504`，应改为比对 `geometryProfile.standardTwoColGridDxa`。
4. **清理 `CLASSIFICATION_STYLE_PROTO_MISMATCH` 噪点字段**：目前 `compareObjectFields(actualProto, secProto)` 会把模板历史残留的 `csFont`（`Arial` vs `宋体`）、`bCs`、`keepNext`、`keepLines` 全量报成数百条 `WARNING`，应仅比对受控核心排版字段（`lineSpacing`, `lineRule`, `vAlign`）。
5. **补齐全篇段落 `spacing`（行距）统一参数审计**：将 `lineSpacing` / `lineRule` 纳入 `CLASSIFICATION_SPACING_DRIFT` 确定性校验。
