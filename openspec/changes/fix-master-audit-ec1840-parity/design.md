# Design: Aligning run_master_msds_audit.mjs

1. **Section 2 (`checkS2Indentation` in `web/scripts/run_master_msds_audit.mjs:661-692`)**:
   - `isParentHeader` 仅匹配 `2.x` 节子标题（`2.1/2.2/2.3`）及无序号 `物质或混合物的分类` / `Label elements` / `其他危险`（`left=0`）。
   - `isLevel2Label` 匹配 `危害性说明/Hazard statements`、`防范说明/Precautionary statements`、`GHS象形图`、`信号词`、`GHS危险性类别`、`必须列在标签上的有害成分`（`left=480/317`）。
   - `isLevel3Label` 匹配 `预防措施/Prevention`、`事故响应/Response`、`安全储存/Storage`、`废弃处置/Disposal`（`left=840/677`）。
   - 其下 `P 码`（`/^P\d{3}/`）归为四级值（`1200/1037`）；`H 码` / 其他二级值归为 `840/677`（或未分组子标签下 `480/317`）。
2. **Section 15 (`web/scripts/run_master_msds_audit.mjs:1540-1577`)**:
   - 移除强迫重写 `344→591` 与 `GB 20576→GB 30000` 的外生篡改断言，仅保留 `Section 15` 存在性与子题头加粗格式检查，严格遵循“严格继承源文件内容”。
