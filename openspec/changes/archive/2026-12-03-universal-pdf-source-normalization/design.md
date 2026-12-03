# Design: Universal PDF Source Normalization

## 1. 三元分账与 Axiom 85 四维通用性论证
- **归属**：Class D 通用边界输入归一化原语扩展（`web/src/pdf-converter.js`，L2 通用基础设施，零业务字面量）。
- **四维论证**：
  1. **情境剥离**：仅依赖 `%PDF-` 标准魔数（Category 4）与操作系统文档转换运行时，零 MSDS/PU-1008 特定逻辑；
  2. **不可外部化**：二进制魔数检测与 COM/子进程转换必须由代码执行；
  3. **通用不变量**：输出必须是合法 ZIP/OOXML `.docx`（`isZipMagic`），否则 Fail-Closed 抛错；
  4. **$\ge 2$ 正交场景**：适用于任意 `.pdf` 源文档（MSDS、TDS、COA 等）。

## 2. 双清单
- **拟变**：`web/src/pdf-converter.js`、`web/tests/test_pdf_source_normalization.mjs`。
- **保持现状**：其余全部 L1/L2/L3/L4 模块不变。
