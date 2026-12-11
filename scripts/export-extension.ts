import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE } from '../src/data/demoProjects';
import { buildUniversalChromeExtensionFiles } from '../src/engine/universalExtensionBuilder';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.resolve(__dirname, '../chrome-extension-v5');

fs.mkdirSync(outDir, { recursive: true });
const defaultProj = DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project;
const files = buildUniversalChromeExtensionFiles(defaultProj, {
  calibratedHost: 'flow.google.com',
  calibratedAt: '2026-12-11T00:00:00.000Z',
  inputAriaLabel: '您希望创作什么？',
  submitAriaLabel: '开始生成',
  submitIconSig: 'lig:arrow_forward',
  plusAriaLabel: '在提示框中添加素材',
  modeAriaLabel: '设置触发器',
});

for (const file of files) {
  const fullPath = path.join(outDir, file.path);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, file.content, 'utf8');
}

console.log(`[Flow Studio v6.9.0] Exported ${files.length} Chrome/Edge extension files to: ${outDir}`);
