# l2-ortho-hardening-delivery Specification

## Purpose
Ensure full backward parity across 4 settled MSDS benchmarks, calibrated test suites, Kit ZIP/Docker runtimes, independent read-only `pro` `/ortho-audit` verification across every batch, and full repository documentation closure (`REQ-05`).

## Requirements

### Requirement: Cross-Batch Independent OrthoAudit, 4-Benchmark Parity & Deployment Closure (`REQ-05`)
Each completed batch (Batch 1–4) MUST pass full regression, zero-hardcoding E2E, anti-hardcoding/portability guards, blind heterogeneous probes (`L2 git diff == 0`), and independent read-only `pro` `/ortho-audit` (`APPROVED`); and closing verification MUST confirm zero regression across settled MSDS baselines (`PA-3395`, `PA-4821A`, `PA-4300F`, `PA-4902`), repackaged Kit ZIP, rebuilt Docker container (`/api/version` HTTP 200), strict OpenSpec validation, updated changelogs/issue ledgers, committed panoramic audit report, and synced dual Git branches.

#### Scenario: Final end-to-end delivery closes all 22 atomic issues with zero regressions
- **WHEN** all 4 batches finish and final closing verification runs after final edits
- **THEN** `npm run test:regression`, `node tests/test_zero_hardcoding_e2e.mjs`, calibrated standalone tests (`test_editor_five_step_pipeline.mjs`, `test_universal_fixes_pu202c.mjs`, `test_editor_indent_and_alignment_invariants.mjs`, `test_all_views_chinese_first_char_alignment.mjs`, `test_template_editor.mjs`, `test_smart_matching_20_annotations.mjs`), `test_golden_corpus_benchmark.mjs`, `check-anti-hardcoding`, `check-universal-portability`, `openspec validate --all --strict`, Kit pack SHA-256 verification, Docker HTTP 200 health check, and independent `pro` `/ortho-audit` (`APPROVED`) all pass cleanly.
