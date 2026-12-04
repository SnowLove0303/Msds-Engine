# Tasks: Fix cantSplit, EffectiveTopology Forwarding, L1 EN Policy & Audit Prep

- [x] 1.1 Enforce `<w:cantSplit/>` on body rows with `< 10` paragraphs in `ooxml-io.js` and `template-editor.js`.
- [x] 1.2 Forward `context2` and language-resolved `effectiveTopology.typographyProfile` from `production-orchestrator.js` to `msds_execute_editor_ops`, and propagate `labelFontSize`/`seqFontSize`/`asciiFontFamily` in `topology-classification-schema.js`.
- [x] 1.3 Seed L1 `language='en'` typography policy (`Arial`, `19`) and 4 GHS section title TM entries in `user-config-db.js`.
- [x] 1.4 Fix `[象形图]` CJK count in `four-layer-content-audit.js`, language-matched baseline in `nine-layer-topology-audit.js`, and update `msds-engine-maintainer/SKILL.md`.
- [x] 1.5 Add unit tests (`web/tests/test_cantsplit_and_en_typography.mjs`), run `npm run lint`, `npm run test:smoke --prefix web`, `openspec validate --strict`, rebuild Kit zip & Docker, push, and output 《转标准流程产出重做报告》.
