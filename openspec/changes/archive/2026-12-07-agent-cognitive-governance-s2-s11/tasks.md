# Tasks: 2026-12-07-agent-cognitive-governance-s2-s11

## [ISSUE-03] Anti-Bypass Cognitive Gate & Structural Chaos Radar (L2)
- [x] **T-01**: In `web/src/context-universal-governor.js`, separate `COMPOUND_MULTI_KV_LINE` (structural) from `PUNCTUATION_MIXED_COLON` (formatting), add L1-injected `detectCompoundRegisteredLabels(text, labelMappings, sectionHint)`, add `computeStructuralSkeletonDigest(sections, unifiedNodes)`, and harden `verifyAgentContext2Submission` with `CONTEXT2_RED_WARNING_PUNCTUATION_ONLY_BYPASS`.

## [ISSUE-02] Universal Row-Section Agent Restructure Channel (L2)
- [x] **T-02**: In `web/src/production-orchestrator.js`, wire `userGovernance.labelMappings` into Stage A `buildMechanicalClassificationProposal`, persist `sectionSkeletonDigests` in `__review_meta__`, and implement universal row-section `unifiedNodes[s]` structural replacement with automatic multiline EN translation resolution and re-validation.

## [ISSUE-01] & [ISSUE-03] L1 Strategy DB & Production SOP Hardening (L1 / L4)
- [x] **T-03**: Seed `web/data/user_config.db` with `user_label_mappings` (`ulm_s2_ghs_pictogram`, `ulm_s2_hazardous_label_components`), `user_classification_examples` (`ex_s2_sibling_labels_and_empty_pictogram`, `ex_s11_multi_substance_unified_kv`), and standard S2/S11 `user_translation_memory` entries.
- [x] **T-04**: Update `.agents/skills/msds-production-sop/SKILL.md` (and Test Kit mirror) with explicit S2/S11 cognitive governance rules and anti-punctuation-bypass checklist; append incident record to `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`.

## Verification, OrthoAudit & Production Re-run ([ISSUE-01]..[ISSUE-04])
- [x] **T-05**: Run `npm run lint`, `npm run test:smoke --prefix web`, unit tests verifying new structural radar + anti-bypass gate + row-section restructure channel, independent `/ortho-audit` (`APPROVED`), and rebuild Docker `msds-engine` (`HTTP:200`).
- [x] **T-06**: Re-run Stage A -> full cognitive Context 2 governance of `PA-4821A` (S2 `2.2` sibling labels + 2 components; S11 unified-endpoint 2-col KV with explicit per-substance `\n` line breaks) -> Stage B -> Stage 06 audit + `PU-218A` regression -> direct XML & rendered PDF PNG visual inspection of S2 and ALL S11 pages -> archive verified 8 deliverables + independent audit sign-off.
