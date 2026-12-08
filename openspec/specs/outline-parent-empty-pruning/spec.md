# outline-parent-empty-pruning Specification

## Purpose
Conditionally prune redundant empty placeholder values (`"无"`, `"无具体说明"`, `"None"`, `"No specific instructions"`, etc., supplied via L1 `emptyValueMarkers`) on promoted parent outline headings only when substantive child items follow in scope, while preserving empty values on childless parent headings and leaf key-value pairs.

## Requirements

### Requirement: Conditional Empty Placeholder Suppression for Child-Owning Promoted Parent Headings
When an outline parent heading (sequenced parent `X.Y ...` or promoted parent group header) originates from a source key-value pair whose value matches the injected L1 `emptyValueMarkers` catalog AND that parent heading is followed within its same parent scope by at least one substantive child item (`SUB_LABEL` or substantive non-placeholder `VALUE_LINE`), the engine MUST suppress the redundant inline empty placeholder and any dangling empty-placeholder orphan child immediately underneath that parent heading. If the parent heading owns no substantive children before the next peer/higher-level parent heading or section end, the engine MUST retain the original placeholder value to prevent dangling empty headings, and MUST NEVER strip `emptyValueMarkers` from leaf `SUB_LABEL` key-value rows (`X: 无`).

#### Scenario: Child-owning promoted parent suppresses redundant empty placeholder across CN and EN (`[ISSUE-43]`)
- **WHEN** an outline section receives `["2.2 标签要素：无", "危险象形标记: 无", "警告词: 警告"]` (or pre-split `["2.2 标签要素", "无", "危险象形标记: 无"]`, or EN `"4.2 Ingestion: No specific instructions"` followed by `"Action: Rinse mouth."`) alongside L1 `emptyValueMarkers` containing `"无"`, `"无具体说明"`, `"None"`, and `"No specific instructions"`
- **THEN** the normalized outline emits `"2.2 标签要素"` (or `"4.2 Ingestion"`) with NO orphan `"无"` / `"None"` / `"No specific instructions"` child line, while retaining leaf child pairs `"危险象形标记: 无"` and `"警告词: 警告"`.

#### Scenario: Childless parent heading retains empty placeholder value (FP Guard)
- **WHEN** a sequenced or promoted parent heading has an empty-placeholder value (`"2.5 其他危险：无"` or `["2.5 其他危险", "无"]`) and zero child lines follow before the next parent heading or end of block
- **THEN** the engine MUST preserve `"无"` under `"2.5 其他危险"` without leaving an empty unvalued heading.
