# Proposal: PU-202C MSDS 英文 P2 细节修复与 TDS 问题清单输出

## 1. 变更动机与需求溯源（1:1 RTM）
基于对 `PU-202C` 全部 8 份英文交付物的 100% 逐节逐行翻译质量审计结果（`PASS`，`P0: 0, P1: 0, P2: 11`），用户确认执行以下需求：

| 需求编号 | 需求描述 | 因果作用域 |
|---|---|---|
| **REQ-1.1** | MSDS S9.22 全角中文逗号修正：`30±2% (150 °C，30 min)` -> `30±2% (150 °C, 30 min)` | `[Root Source]` (`context-governor.js` EN 文本归一化) |
| **REQ-1.2** | MSDS S11.6 末尾冒号补全：`11.6 Carcinogenicity` -> `11.6 Carcinogenicity:` | `[Root Source]` (`context-governor.js` S11 SEQ_LABEL 标签构建) |
| **REQ-1.3** | MSDS S8 比较符号规范化：`>=` -> `≥`（与中文版 `≥` 一致） | `[Root Source]` (`context-governor.js` EN 符号归一化) |
| **REQ-1.4** | MSDS S11 / S12 R2 引导句完整化：还原与中文源文“以下是N,N－二甲基乙酰胺毒理学/生态毒理学数据：”对应的完整英文引导句 | `[Root Source]` (`context-governor.js` S11/S12 R2 翻译映射) |
| **REQ-1.5** | MSDS S6/S7/S11/S13/S14 模板大标题标准术语化（ISO 11014 / GHS 标准英文章节名） | `[Topology Render]` (`template-editor.js` EN 章节头标准投影) |
| **REQ-2** | 将 `PU-202C` TDS 英文版全部 P2 问题整理输出为独立的 `.md` 检查清单文档供用户核查 | `[Deliverable Doc]` (Markdown 问题清单) |
| **EXT-1** | 将 REQ-1.1、REQ-1.2、REQ-1.3、REQ-1.5 作为通用规则固化到 MSDS 引擎 | `[Root Source]` + `[Topology Render]` |
| **EXT-2** | 已验收上传的历史产品（如 `EC-1840`）保持现状不重跑，本次仅重新生产并验证 `PU-202C` MSDS 8 份交付物 | 隔离约束 |

## 2. 边界与承重墙声明
- 严禁触碰 `@ANTIGRAVITY_INVARIANT_LOCK` 封印代码块；
- 严禁改动 `PU-202C` TDS 任何 DOCX/PDF 交付物及代码；
- 严禁触碰 `web/src/staged-mechanical-audit.js` 等验证平面只读防线。
