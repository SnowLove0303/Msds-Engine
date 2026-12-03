# Design: 通用通栏排版与 L1/L2 正交求解设计

## 1. 三元分账与问题四分类（Axiom 84）
| 资产层级 | 涉及文件 | 分类 | 变更边界 |
| :--- | :--- | :---: | :--- |
| **`[Engine Core]` (L2)** | `topology-classification-schema.js`、`template-topology-recognizer.js`、`universal-editor-primitives.js`、`template-editor.js`、`context-governor.js` | **Class D** | 仅修正通用缩进公式、通用分号拆行、下标加粗继承与阶梯外推；**0 业务词、0 章节分支** |
| **`[L3 Audit]`** | `universal-mechanical-audit.js` | **Class D** | 增加通用结构断层与超阈值分号未拆行告警 |
| **`[User Data / L1]`** | `web/data/user_config.db`、`PA-4902` Context 2 治理资产 | **Class B/C** | 承载具体标签补号（`2.2 标签要素`）、跨节归位与 S11 成分/指标区分策略 |
| **`[Fixture / Test]`** | `web/tests/`、`test-outputs/4902-blind/` | **Test** | 补充异构 Zero-Source-Diff 单测与 PA-4902 对比验证 |

## 2. 四维通用性论证（Axiom 85，L2 改动前置必审）
1. **情境剥离成立性（Q1）**：删掉 `PA-4902` 与所有中文化学品名词后，`hierarchyLevel * safeStepDxa`、`splitSemicolonEnumThreshold` 分号切分、`originalBold` 继承、`indentStepDxa` 阶梯外推全部只依赖几何数字、标点符号与 XML 属性，100% 成立。
2. **不可外部化理由**：缩进层级公式、XML Run 样式继承与通用分号拆行算子属于 L2 引擎底层几何/语法原语，无法由 L1 配置表直接替代执行逻辑。
3. **通用不变量声明**：
   - 任意通栏 `SUB_LABEL` 在 `hierarchyLevel = k`（`k >= 1`）时缩进为 `baseAnchor + k * stepDxa`；
   - 任意富文本下标拆分前后，每个字符的 `bold` 属性保持 100% 不变；
   - 任意模板导出的 `indentTiersDxa` 至少覆盖 `L0..L3` 4 个递增档位。
4. **$\ge 2$ 正交场景验证**：将通过 `PA-4902`（中文非危品通栏大纲）与独立合成的异构英文/无序号通栏测试用例（Zero-Source-Diff 探针）双重验证。

## 3. 双清单
### 拟变范围清单（含因果角色）
- `web/src/topology-classification-schema.js`：修复 `SUB_LABEL` 多层级缩进计算。
- `web/src/template-topology-recognizer.js`：补齐 `indentTiersDxa` 深层外推。
- `web/src/universal-editor-primitives.js`：在 `renderUniversalFullWidthRow` 接入通用分号枚举拆行。
- `web/src/template-editor.js`：修复 `applyTopologyTypographyLock` 下标拆分时的 `originalBold` 继承。
- `web/src/context-governor.js`：确保通栏迁移附注合并后及 S11 通栏均经过 `normalizeOutlineLines`。
- `web/src/universal-mechanical-audit.js`：补充 Context 2 未消解告警与未拆行检测。
- L1 `user_config.db` + `test-outputs/4902-blind/`：沉淀 L1 标签映射并重跑验证。

### 保持现状承诺清单
- `F:\MSDS-Engine\test-outputs\4902\`（Baseline 标准物）：绝对只读，严禁修改。
- `F:\MSDS-Engine\web\src\legacy\`：保持物理隔离，严禁新增任何引用。
- 源文件 `PA-4902msds_CN 冠志___源文件留存.docx`：绝对只读无损。
