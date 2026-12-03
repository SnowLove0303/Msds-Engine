# BL-8128S 内容审计报告（Agent 审计任务 1）

> **生成时间**：2026-12-02  
> **目标型号**：`BL-8128S`  
> **源文档**：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料\06-2 水性封闭型异氰酸酯固化剂 BL\BL-8128S\BL-8128S msds_CN 国彩.docx`  
> **三层对照基准**：源文件原生 XML ↔ Context 1 ↔ Context 3（[BL-8128S_context3.md](./BL-8128S_context3.md)）及四份产出物 `word/document.xml` 直读核验

---

## 一、 无损识别与三方对照总览

| 维度 | 非空段落数 | 章节覆盖 | 未匹配段落 | 字符守恒率 | 判定 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Context 3 (CN 冠志)** | 183 | 16/16 | 0 | 105.40% | ✅ PASS |
| **Context 3 (EN Guanzhi)** | 181 | 16/16 | 0 | 105.97% | ✅ PASS |

---

## 二、 关键章节直读核验

- **Section 1**：CN 保留 `BL-8128S` / `水性封闭异氰酸酯固化剂 BL-8128S` / `封闭型聚异氰酸酯水分散体`；EN 合并为 `Waterborne blocked isocyanate curing agent BL-8128S` 与 `Blocked polyisocyanate aqueous dispersion`；冠志/国彩企业名称、地址、电话、传真 100% 隔离。
- **Section 2**：非危品通栏模式，保留 `根据GHS不属于危险物` / `Not classified as a hazardous chemical according to GHS.`，无外生 H/P 声明或警示词。
- **Section 3**：100% 忠实继承源文件三组分：`封闭型脂肪族聚异氰酸酯 (262603-67-8, 25-35)` / `Blocked aliphatic polyisocyanate`、`二丙二醇二甲醚 (111109-77-4, 4-6)` / `Dipropylene glycol dimethyl ether`、`水 (7732-18-5, 60-70)` / `Water`。（注：机械审计 `d2aee0cbf9043fcc` 误将 `262603-67-8` 撞库 `28182-81-2`，已按用户裁定“成分部分以源文件为主”标记为 `FALSE_POSITIVE`）。
- **Section 9**：`9.3 pH` `4-8`、`9.6 闪点` `65℃` / `65 °C`、`9.11 密度` `1.0-1.1 g/cm3`、`9.18 固体含量` `30±1%`，EN 编号连续无误。
- **Section 10**：`10.2` 精准保留并英译 `在烘烤条件下放出二甲基吡唑。烘烤放出的气体应被抽走。` → `Releases dimethylpyrazole under baking conditions. Gases evolved during baking should be exhausted.`。
- **Section 11**：`11.4 致敏性` 补译为 `Non-sensitizing in contact with skin.`，5 项毒理端点完整。
- **EN 标点与中文残留**：直读两份 EN DOCX 全部 `word/*.xml`，**0 个中文字符、0 个全角标点残留**。

**内容审计结论**：**PASS**。
