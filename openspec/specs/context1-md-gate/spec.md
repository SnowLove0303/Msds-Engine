# context1-md-gate Specification

## Purpose
Enforce complete raw parameter extraction in Context 1 (`runs`, `indent`, `spacing`, `numbering`), require authentic Agent authorship of `Context1.md`, and run deterministic `verifyContext1Markdown` blocking gates before Stage B.
## Requirements

### Requirement: REQ-01 Context 1 机器 100% 识别与原始参数保留
- `recognizeDocumentUniversal` MUST extract 100% of body paragraphs, table cells, header/footer text, and raw OOXML parts (`sourceOoxml`).
- Each paragraph in `bodyParagraphs` and `tables[*].rows[*].cells[*].paragraphs` MUST preserve:
  - `runs`: array of `{ text, bold, italic, fontFamily, fontSizePt }`
  - `alignment`: paragraph alignment
  - `indent`: `{ leftDxa, hangingDxa, firstLineDxa }`
  - `numbering`: `{ numId, ilvl, explicitPrefix }`
  - `spacing`: `{ beforeDxa, afterDxa, line }`

#### Scenario: REQ-01 Context 1 机器 100% 识别与原始参数保留 verified
- **WHEN** validating behavior governed by `REQ-01 Context 1 机器 100% 识别与原始参数保留`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-02 Agent 产出高保真 Context1.md
- Agent MUST read `<model>_context1_universal.json` and produce `<model>_context1.md` (or `<model>_context1_recognition.md`).
- `Context1.md` MUST preserve original bold spans (`**...**` or `<strong>...</strong>`), original numbering/sequences, table/paragraph layout structure, and key typography parameters (e.g., alignment, indent/colspan/rowspan or lightweight parameter annotations) so that visual layout and content match the source document as closely as possible.
- Machine `--prepareOnly` / `--recognizeOnly` MUST NOT silently bypass Agent authorship by treating unverified machine drafts as Agent-confirmed `Context1.md`.

#### Scenario: REQ-02 Agent 产出高保真 Context1.md verified
- **WHEN** validating behavior governed by `REQ-02 Agent 产出高保真 Context1.md`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-03 Context1.md 回传机械确认门禁
- A deterministic verifier `verifyContext1Markdown(universalJson, context1MdText)` MUST verify:
  1. **非空与来源标记**：`Context1.md` 存在且非空，并包含 Agent 产出声明/结构锚点。
  2. **100% 文本单元覆盖**：`universalJson` 中所有非空 `bodyParagraphs` 与表格单元格段落文本均可在 `Context1.md` 中按序/归一化匹配找到，零漏行。
  3. **加粗参数保真**：`universalJson` 中带有 `bold: true` 的 run/段落文本，在 `Context1.md` 中必须保留加粗标记（`**...**` 或 `<strong>...</strong>`）。
  4. **序号参数保真**：`universalJson` 中带有的序号前缀或编号必须在 `Context1.md` 中保留。
  5. **排版参数保真**：表格结构（行数/单元格数/合并跨度）与缩进/对齐参数标记不得丢失。
- On failure, the verifier MUST return structured `missingItems` / `boldMismatches` / `numberingMismatches` / `layoutMismatches` and block downstream Stage B execution.
- `run_standard_production.mjs` MUST expose `--verifyContext1` (or `--context1Md=<path>`) so Agent can submit `Context1.md` back to the machine for confirmation, and `production-orchestrator.js` MUST enforce this gate before Stage B unless explicitly satisfied.

#### Scenario: REQ-03 Context1.md 回传机械确认门禁 verified
- **WHEN** validating behavior governed by `REQ-03 Context1.md 回传机械确认门禁`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.
