# Specification: PDF Source Normalization & Topology Order Preservation

## ADDED Requirements

### Requirement: Multi-Interpreter pdf2docx Discovery
The L3 PDF converter SHALL probe available Python interpreters (`.venv`, `py -3.12`, `py -3`, `python3`, `python`) to locate an environment with `pdf2docx` installed before degrading to the PyMuPDF fallback.

#### Scenario: Secondary Python shadows pdf2docx installation
- **WHEN** the default `python` on PATH lacks `pdf2docx` but `py -3.12` (or `.venv`) has `pdf2docx` installed
- **THEN** `pdf-converter.js` MUST invoke the interpreter that has `pdf2docx` and produce a structured `.docx` preserving native tables and layout.

### Requirement: Language-Bound Preset Filtering
The production orchestrator SHALL NOT generate cross-language deliverables when a selected preset explicitly declares a single target `language`.

#### Scenario: Mixed presets and dual-language flags
- **WHEN** `presets` contains language-specific presets (`preset_guanzhi_cn`, `preset_guanzhi_en`, `preset_guocai_cn`, `preset_guocai_en`) and `languages` is `['zh', 'en']`
- **THEN** each preset MUST only produce deliverables matching its own declared language (`8` total deliverables: `4` DOCX + `4` PDF).
