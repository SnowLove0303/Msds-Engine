# Design: universal-outline-folding-and-enum-alignment

## 1. `applyContentReclassificationStrategy` 保序
在遍历源文行时，若某行命中某组的 `matchPatterns`，切换 `activeBucket`；若未命中任何组，**只要 `activeBucket` 非空**（无论该行是否含冒号），直接归入 `activeBucket` 保持源文相对顺序，仅在 `activeBucket === null` 时才落入 `unmatched`。

## 2. `normalizeOutlineLines(lines, policy)`
按顺序执行三步纯形式变换：
1. **父子同名折叠 (`foldRedundantChildLabel`, 默认 `true`)**：检测 `^\d+(?:\.\d+)+\s*(.+)$` 后紧跟 `^([^：:]{1,45})([：:])\s*(.+)$`，若 `norm(parentTitle) === norm(childLabel)`，合并为 `${seq}\t${childLabel}${colon}${val}`。
2. **单值悬空标签折叠 (`foldSingleValueGroup`, 默认 `true`, `maxSingleValueFoldChars: 60`)**：检测悬空 `Label:` 后紧跟唯一无冒号短值行（且下一行非纯值行、该值不含 `>= 2` 个分号），合并为 `${Label}${colon}${val}`。
3. **分号并列枚举拆行 (`splitSemicolonEnumThreshold`, 默认 `2`)**：检测 `^([^：:]{1,45}?)([：:])\s*(.+)$` 中值部分按 `[；;]` 切分后非空条目数 `>= threshold`，拆为 `${Label}${colon}` 与逐条子句。
4. `classifyOutlineHierarchy` 对带值 `PARENT_HEADER`（如 `2.2\t标签要素：无`）设 `boldLabel: true, boldValue: false`，渲染器自动保留前缀加粗、值常规体。
