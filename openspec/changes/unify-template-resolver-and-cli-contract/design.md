# Design: unify-template-resolver-and-cli-contract

## 1. 通用模板解析器 (`resolveTemplateSource`)
在 `web/src/template-editor.js` 中抽取内部纯解析函数 `resolveTemplateSource(effectiveKey)`：
1. 若 `resolveUserTemplateRecord(effectiveKey)` 命中，直接返回 `{ tplInfo, buf: userRec.docxBuffer, fileName }`。
2. 否则若 `typeof effectiveKey === 'string' && fs.existsSync(effectiveKey)`，读取物理文件并返回 `{ tplInfo: { key: 'custom_path', name, language, company: null, templatePath: effectiveKey }, buf, fileName }`。
3. 否则若 `TEMPLATE_LIBRARY[effectiveKey]` 命中且物理文件存在，读取并返回。
4. 否则立即抛出 `new Error(\`Template not found for key: ${effectiveKey}\`)`，消除 `TEMPLATE_LIBRARY[firstKey]` 静默回退。

同时，`restoreSectionInSession` 优先读取 `session.templatePath`（若存在），仅在未设置时再回退 `TEMPLATE_LIBRARY[session.templateKey]`。

## 2. CLI 参数兼容性与文档对齐
- `run_standard_production.mjs`：`parseArgs()` 支持 `--confirmRequirements` 以及 `--confirmRequirements=true|false`。
- `production-orchestrator.js`：门禁报错信息补充提示 CLI 开关 `--confirmRequirements`（API 传 `confirmRequirements: true`）。
- `README_FOR_AGENT.md`：Stage A 与 Stage B 示例均补全 `--confirmRequirements`。
