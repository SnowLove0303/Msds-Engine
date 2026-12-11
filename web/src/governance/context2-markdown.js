import { getRoleDisplayZh } from '../context-universal-governor.js';

export function serializeContext2ToMarkdown(ctx2, options = {}) {
  const esc = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ↵ ');
  const v = ctx2.validation || {};
  const srcLang = ctx2.sourceLanguage || v.sourceLanguage || 'zh';
  const mdLabels = ctx2.markdownLabels || options?.markdownLabels || {};
  const lines = [];
  lines.push(`# ${ctx2.modelCode} Context 2 结构化标注与覆写治理资产`);
  lines.push('');
  lines.push(`> **生成时间**：${ctx2.generatedAt}`);
  lines.push(`> **数据阶段**：\`${ctx2.stage}\` (100% 溯源 Context 1，源语种=\`${srcLang}\`，已启用标准化表格拓扑 + 双向翻译守恒门禁)`);
  lines.push(`> **产品型号**：\`${ctx2.modelCode}\` | **${mdLabels.classificationLabel || '主分类判定'}**：${ctx2.isHazardous ? (mdLabels.hazardousValue || '受控分类') : (mdLabels.nonHazardousValue || '未分类/常规')}`);
  lines.push('');
  lines.push('## 一、 全局治理与英文翻译门禁摘要');
  lines.push(`- **Section 1 品名/分类**：\`${ctx2.governedModel?.cn?.productName || ctx2.modelCode}\` / \`${ctx2.governedModel?.cn?.chemicalClassification || '—'}\` （EN: \`${ctx2.governedModel?.en?.productName || '—'}\`）`);
  lines.push(`- **${mdLabels.exogenousGuardLabel || '防外生虚增校验'}**：${ctx2.isHazardous ? (mdLabels.exogenousHazardousText || '保留主分类与标记') : (mdLabels.exogenousNonHazardousText || '通栏无分级模式，严禁外生虚增；已对齐跨节迁移附注')}`);
  const paradigmItem = Object.values(ctx2.sections || {}).flatMap((sec) => sec?.items || []).find((i) => i?.paradigm);
  lines.push(`- **${mdLabels.paradigmLabel || '段落流多态范式'}**：\`${paradigmItem?.paradigm || 'STANDARD_SLOTS'}\``);
  lines.push(`- **全量逐句英译门禁**：${v.untranslatedCount === 0 ? '✅ 0 中文残留 (`isValid=true`)' : `❌ 尚有 **${v.untranslatedCount}** 项含中文待 Agent 逐句补译 (\`isValid=false\`，严禁跳过进入写盘)`}`);
  lines.push(`- **编辑器调度意图总数**：${ctx2.editorOps.length} 项（全章节前置值格清零 + 动态拓扑渲染 + 激光标尺投影）`);

  if ((ctx2.contentPolicyReviews || []).length > 0) {
    lines.push('');
    lines.push('## 🔴 机械无法处理 / 标红警告清单（Agent 必须逐条裁决并标记 resolvedByAgent: true）');
    lines.push('| 节 | 级别 | 异常类型 | 涉及内容 | 机械告警原因与建议 |');
    lines.push('| :---: | :---: | :--- | :--- | :--- |');
    for (const r of ctx2.contentPolicyReviews) {
      const sev = r.severity === 'RED_WARNING' ? '🔴 RED_WARNING' : '🟠 REVIEW';
      const content = esc(r.text || r.line || r.rawText || '—');
      const reason = esc(r.reason || r.suggestedAction || r.message || r.issue || '需 Agent 裁决');
      lines.push(`| S${r.sectionNumber ?? '?'} | ${sev} | \`${esc(r.issue || r.type || 'POLICY_REVIEW')}\` | ${content} | ${reason} |`);
    }
  }

  if (v.untranslatedCount > 0) {
    lines.push('');
    lines.push('### ⚠️ 待 Agent 逐句全量英译清单（需补齐后通过 `--translations` 回填验证）');
    lines.push('| 节 | 行/槽位 | 字段 | 原文 (CN) | 当前值 (含中文) |');
    lines.push('| :---: | :---: | :--- | :--- | :--- |');
    for (const u of v.untranslatedItems.slice(0, 60)) {
      lines.push(`| S${u.sectionNumber} | ${u.rowIndex} | \`${u.field}\` | ${esc(u.cnSource)} | ${esc(u.currentEn)} |`);
    }
  }

  lines.push('');
  lines.push('## 二、 16 章节标准化表格结构与逐格定位清单');

  const rawSectionKeys = Object.keys(ctx2.sections || {})
    .map((k) => Number(k))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  const sectionNumbers = rawSectionKeys.length > 0
    ? rawSectionKeys
    : Array.from({ length: 16 }, (_, idx) => idx + 1);

  for (const s of sectionNumbers) {
    const sec = ctx2.sections[s];
    if (!sec) continue;
    lines.push('');
    lines.push(`### 第 ${s} 节：${sec.title || s}`);

    const isMultiColItem = (i) => ['TABLE_HEADER', 'COMPONENT_ROW', 'OEL_ROW', 'MULTI_COL_DATA', 'MULTI_COL_DATA_ROW'].includes(i.role) || i.placement?.gridType === 'MULTI_COL_TABLE' || i.placement?.gridType === '3_COL_TABLE';
    const kvOrMerged = sec.items.filter(i => i.role !== 'FULL_WIDTH_STRUCTURED' && !isMultiColItem(i));
    const multiGrid = sec.items.filter(isMultiColItem);
    const fullMerged = sec.items.filter(i => i.role === 'FULL_WIDTH_STRUCTURED');

    if (kvOrMerged.length > 0) {
      lines.push('');
      lines.push('| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |');
      lines.push('| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |');
      for (const item of kvOrMerged) {
        const roleZh = getRoleDisplayZh(item.role, ctx2.roleDisplayMap || null);
        if (item.role === 'MIGRATED_TO_S2' || item.role === 'MIGRATED') {
          lines.push(`| ${item.rowIndex} | 已迁移至 S2 | \`${roleZh}\` |  |  | ${esc(item.textCn)} |  | *(迁移至 Section 2)* |`);
          continue;
        }
        const pos = item.placement?.gridType === '1_COL_MERGED'
          ? `通栏合并 (\`colSpan=${item.placement?.colSpan || 2}\`)`
          : '双列 (`Col 0` \\| `Col 1`)';
        const cnC0 = item.placement?.gridType === '1_COL_MERGED' ? '*(通栏合并)*' : esc(item.labelCn);
        const cnC1 = item.placement?.gridType === '1_COL_MERGED' ? esc(item.valueCn || item.textCn) : esc(item.valueCn);
        const enC0 = item.placement?.gridType === '1_COL_MERGED' ? '*(Merged)*' : esc(item.labelEn);
        const enC1 = item.placement?.gridType === '1_COL_MERGED' ? esc(item.valueEn || item.textEn) : esc(item.valueEn);
        lines.push(`| ${item.rowIndex} | ${pos} | \`${roleZh}\` | ${item.seq || ''} | ${cnC0} | ${cnC1} | ${enC0} | ${enC1} |`);
      }
    }

    if (multiGrid.length > 0) {
      const colCount = Math.max(...multiGrid.map(m => (m.cellsCn || []).length), 3);
      const cnHeaders = Array.from({ length: colCount }, (_, i) => `Col ${i} (CN)`).join(' | ');
      const enHeaders = Array.from({ length: colCount }, (_, i) => `Col ${i} (EN)`).join(' | ');
      const sep = Array.from({ length: colCount * 2 + 2 }, () => ':---').join(' | ');
      lines.push('');
      lines.push(`**多行多列表格 (${colCount} 列分格写入)**：`);
      lines.push('');
      lines.push(`| 行 | 角色 | ${cnHeaders} | ${enHeaders} |`);
      lines.push(`| ${sep} |`);
      for (const item of multiGrid) {
        const cnCells = Array.from({ length: colCount }, (_, i) => esc(item.cellsCn?.[i] ?? '')).join(' | ');
        const enCells = Array.from({ length: colCount }, (_, i) => esc(item.cellsEn?.[i] ?? '')).join(' | ');
        lines.push(`| ${item.rowIndex} | \`${getRoleDisplayZh(item.role, ctx2.roleDisplayMap || null)}\` | ${cnCells} | ${enCells} |`);
      }
    }

    for (const block of fullMerged) {
      lines.push('');
      lines.push(`**通栏合并大纲正文 (\`colSpan=${block.placement?.colSpan || 2}\`, 行 ${block.rowIndex})**：`);
      lines.push('');
      lines.push('| 段落行 | 层级角色 | 缩进/粗细 | 通栏合并正文 (CN, Col 0..1) | 通栏合并正文 (EN, Col 0..1) |');
      lines.push('| :---: | :--- | :---: | :--- | :--- |');
      for (const sub of block.lines || []) {
        const styleStr = `${sub.boldLabel ? '标签加粗' : '常规'}${sub.indentDxa ? ` / ${sub.indentDxa}dxa` : ''}`;
        const cnTxt = sub.textCn || `${sub.labelCn || ''}${sub.valueCn ? ` ${sub.valueCn}` : ''}`.trim();
        lines.push(`| L${sub.lineIndex || ''} | \`${getRoleDisplayZh(sub.role, ctx2.roleDisplayMap || null)}\` | ${styleStr} | ${esc(cnTxt)} | ${esc(sub.textEn)} |`);
      }
    }
  }
  return lines.join('\n');
}

