# Tasks: `01-2 / 02-2 / 06-3` 内容与参数对照库构建

- [x] 1. 编写 `web/scripts/build_benchmark_corpus.mjs`：实现 `01-2 / 02-2 / 06-3` 25 型号源文档与 `msds_CN 冠志` / `msds_EN Guanzhi`（及国彩）1:1 配对扫描、SQLite Schema 初始化、`recognizeSourceDocx` + `recognizeTemplateTopology` 全量抽取与内容/参数差异落库。
- [x] 2. 运行 `build_benchmark_corpus.mjs` 构建 `web/data/benchmark_corpus.db`，校验 25 个型号全部入库且无异常静默跳过。
- [x] 3. 基于 `web/data/benchmark_corpus.db` 生成量化分析报告 `web/data/benchmark_corpus_analysis.md`（覆盖 Section 2 结构/P值/平级规律、序号长度与 `tabStops`/`hangingDxa` 参数分布、杂乱源文件改写频次与 L2/L1 优化建议），并运行 `npm --prefix web run lint` 确认零违规。
