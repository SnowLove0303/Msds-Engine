# Tasks: ISSUE-01 ~ ISSUE-07 原子修复清单

## [ISSUE-01] 序号保留与通用重号顺延
- [x] 在 `context-governor.js` 增加通用同节序号顺延逻辑（修复重复序号如 `9.20/9.20`），并确保全章节 `seq` 100% 保留。

## [ISSUE-02] 标签 / 值 / 分类正交分离
- [x] 确保 Context 2 标准交付 MD 由分列结构生成（`定位 | 角色 | 序号 | 中文标签 | 中文值 | EN 标签 | EN 值` + 独立多列表格）。

## [ISSUE-03] S3 多列小节标题与全空行精确分类
- [x] 在 `context-governor.js` S3 分支过滤全空行，并将“首列带序号且其余列为空”的行归为 `SEQ_LABEL`（不入 `COMPONENT_ROW`）。

## [ISSUE-04] S11 禁用非规范占位符 `—`
- [x] 在 `context-governor.js` S11 分支跳过全空 `&nbsp;` 间隔行，移除 `labelCn: '—'` 硬编码及空值 `—` 兜底。

## [ISSUE-05] S11 折叠 `rowspan` 重复“无数据”续行
- [x] 在 `context-governor.js` S11 分支识别并折叠紧随有效条目后的单列“无数据资料。”续行，禁止标为 `EXPLANATION`。

## [ISSUE-06] S1 从属字段与 S2 法规依据归属层级修正
- [x] 修正 S1 从属字段为 `L1`，S2 分类依据说明句归位为 `2.1` 下 `L1`。

## [ISSUE-07] 归一化译文回退匹配与 `PU-1004` 重生成验证
- [x] 在 `context-universal-governor.js` `resolveTranslationWithPriority` 增加去空白归一化回退匹配；重生成并校验 `PU-1004` Context 2（`0` 空译、`0` 中文残留），跑通 `npm run lint` 与全部通用单测。
