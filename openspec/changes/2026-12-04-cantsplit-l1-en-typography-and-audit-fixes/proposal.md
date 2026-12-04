# Proposal: Fix Body Row cantSplit, EffectiveTopology/context2 Forwarding, L1 EN Typography Policy & Audit Prep False Positives

## Why
Full 32-deliverable 3-task audit across `PU-218A`, `PU-202C`, `PU-202B`, and `PU-202A` exposed two systemic blocking defects and two audit-prep false positives:
1. `ooxml-io.js` `enableCrossPageBreaksForAllSections` stripped `<w:cantSplit/>` from all body rows (`rIdx > 0`), causing 97–102/118 rows per DOCX to lack `<w:cantSplit/>` and triggering cross-page row slicing in PDFs.
2. `production-orchestrator.js` did not forward `context2` and `effectiveTopology.typographyProfile` to `msds_execute_editor_ops`, and L1 `user_config.db` lacked a `language='en'` typography policy (`Arial`, `sz=19`), causing `EN_Guocai.docx` (whose raw template has `宋体 24`) to emit `宋体 12pt` and lose Section 15 bold (`Complies with...`).
3. Audit prep scripts had two minor false positives: `four-layer-content-audit.js` counted `[象形图]` placeholders as EN CJK residue, and `nine-layer-topology-audit.js` compared ZH (`sz=24`) against EN (`sz=19`).
4. `msds-engine-maintainer` skill should record the rule to always output a 《转标准流程产出重做报告》 after fixes.

## What Changes
- **L2 `cantSplit` (`ooxml-io.js`, `template-editor.js`)**: Enforce `<w:cantSplit/>` on all rows with `< 10` paragraphs, while removing `<w:cantSplit/>` only on mega multi-paragraph rows (`>= 10` paragraphs).
- **L2 `EffectiveTopology` & `context2` forwarding (`production-orchestrator.js`, `topology-classification-schema.js`)**: Resolve language-scoped L1 governance per target language and pass `context2` + `typographyProfile` to `msds_execute_editor_ops`; propagate `fontSize`/`fontFamily` to `labelFontSize`/`seqFontSize`/`asciiFontFamily` in `buildEffectiveTopology`.
- **L1 Policies & TM (`user-config-db.js`)**: Seed default `language='en'` typography policy (`Arial`, `19`) and 4 standard GHS English section title TM entries (`6. Accidental release measures`, `7. Handling and storage`, `11. Toxicological information`, `13. Disposal considerations`).
- **Audit Prep (`four-layer-content-audit.js`, `nine-layer-topology-audit.js`)**: Strip `[象形图]`/`[图片]` before CJK counting; compare EN and ZH deliverables against language-matched baselines.
- **Skill Self-Evolution (`.agents/skills/msds-engine-maintainer/SKILL.md`)**: Add mandatory 《转标准流程产出重做报告》 output step.
