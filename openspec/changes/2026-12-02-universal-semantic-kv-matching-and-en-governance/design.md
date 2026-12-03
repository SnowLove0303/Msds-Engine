# Design & Axiom 85 Universality Proof

## Axiom 85 Four-Part Proof
1. **Context Stripping**: No `PU-1004`, `Guanzhi`, `Guocai`, `S1`, `S8`, `S9`, `S11`, `S12` literals appear in any L2 rule. Matching operates purely on `(item.cleanKey / item.labelCn / item.labelEn)` vs `cell0`, language tag (`lang`), and character-set/whitespace invariants.
2. **Irreducibility to L1**: Two-phase semantic-first matching, non-semantic slot `cell0` overwrite safety, CJK-in-non-ZH guard, and mechanical audit invariants are universal engine behaviors (`Class D`).
3. **Universal Invariant**:
   $$\text{MatchedRow}(item) \implies (\text{SemanticMatch}(cell_0, item) \lor cell_0 \leftarrow \text{TargetLabel}(item))$$
   Never pair `template[i].label` with `source[j].value` unless `SemanticMatch(template[i].label, source[j].label)`.
4. **Orthogonal Variants (>= 2)**:
   - Variant A: `Guanzhi EN` (`HPU-7651`, missing `9.10 Vapor pressure` & `S8 Hand protection` rows -> shifts subsequent rows).
   - Variant B: `Guocai EN` (`PEA-4139`, renumbered `1.2/1.3/1.4`, dirty CJK in `S8 r3`, divergent `11.x/12.x` labels).
   - Variant C: Any custom 6-section English/German/Japanese template in `test_zero_hardcoding_e2e.mjs`.

## Concrete Examples (Axiom 92)
- **Positive**: Source `9.10 饱和蒸气压` (`Vapor pressure:`) has no matching `Vapor pressure` row in template (`9.10` in template is `Relative vapor density`). Pass 1 skips `Relative vapor density`; `9.11 相对蒸气密度` (`Relative vapor density`) matches `Relative vapor density` by `normAnchor`; `9.10` reuses an unused slot and overwrites `cell0` with `9.10\tVapor pressure:`. Zero shift!
- **Cross-variant**: Template `S8 r3` has dirty `"Hand protection:\t喷涂过程中要求有呼吸防护设备。"`. `lang === 'en'` detects CJK in `rawTplLabel` and replaces `cell0` with clean `item.labelEn`.
- **Boundary / Negative**: If an EN deliverable has `9.10 Relative vapor density:` paired with `Approx. 130 hPa` while Context 2 says `Approx. 130 hPa` belongs to `Vapor pressure`, `LABEL_VALUE_SEMANTIC_MISMATCH` fails with `ERROR`.
