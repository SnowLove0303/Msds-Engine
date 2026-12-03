# GZ-730 内容审计报告（Agent 审计任务 1）

- **型号**：`GZ-730`（蜡乳液 GZ-730）
- **源文件**：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料\07 水性助剂 OS等\GZ-730\GZ-730 msds-CN-冠志.docx`
- **对照基准**：`GZ-730_context3.md`（Context 1 vs Context 3 CN & EN 三方无损对照）
- **结论**：**PASS**（16/16 章节全覆盖，0 漏段，0 事实偏差，英文 0 残余中文）

## 1. 无损识别与三方对账
| 维度 | 非空段落数 | 章节覆盖 | 未匹配段落 | 守恒判定 |
| :--- | :---: | :---: | :---: | :---: |
| Context 3（CN 冠志） | 170 | 16/16 | 0 | PASS (105.84%) |
| Context 3（EN Guanzhi） | 168 | 16/16 | 0 | PASS (106.35%) |

## 2. 核心事实与非危品属性核查
- **GHS 危害性分类**：非危险化学品（根据 GHS 不属于危险物 / `Not classified as a hazardous chemical according to GHS.`），未虚增 GHS 象形图或信号词。
- **Section 3 成分表**（100% 继承源文件）：
  - 石蜡乳液（`Paraffin wax emulsion`）：`商业机密`（`Trade secret`），`30±1`（`% w/w`）。
- **Section 8 护目镜翻译对齐**：已按照 `[LINT-S8-03]` 规范将“建议使用护目镜。”精准译为 `Protective goggles are recommended.`。
- **Section 9 理化参数**：15 项理化指标完整继承，`9.1`–`9.15` 英文编号严格连续递增。
- **英文纯度实测**：`GZ-730 msds_EN Guanzhi.docx/pdf` 与 `GZ-730 msds_EN Guocai.docx/pdf` 中文字符数均为 `0`。
