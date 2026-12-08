# seq-tab-envelope Specification

## Purpose
Specify exact OOXML calculation of bold numeric prefix width envelopes to size sequence hanging indents and tab stops cleanly across varying number widths without wrapping or collision.
## Requirements

### Requirement: Bold Numeric Envelope Calculation for Sequence Tab Stops
`computeSafeSeqTabStopDxa` SHALL compute the minimum physical width envelope using bold glyph widths (`0.56 em` per digit, `0.28 em` per separator, plus `0.5 em` minimum gap) rounded up to the nearest `20 dxa`, and SHALL NOT shrink a larger `baseStop` below `minEnvelopeDxa`.

#### Scenario: Four-digit bold sequence number does not overflow tab stop
- **WHEN** `computeSafeSeqTabStopDxa` is called with `seqText: "11.10"` and `seqFontSize: 19` (or `24`)
- **THEN** the returned tab stop SHALL be at least `580 dxa` for `sz=19` and `720 dxa` for `sz=24`, preventing tab overflow.
