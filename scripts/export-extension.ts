import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_V70_HEMOSTASIS_300S_BUNDLE } from '../src/data/demoProjects';
import { buildUniversalChromeExtensionFiles } from '../src/engine/universalExtensionBuilder';
import { FLOW_STUDIO_VERSION } from '../src/version';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.resolve(__dirname, '../chrome-extension-v5');

fs.mkdirSync(outDir, { recursive: true });
const defaultProj = DEFAULT_V70_HEMOSTASIS_300S_BUNDLE.project;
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

console.log(`[Flow Studio v${FLOW_STUDIO_VERSION}] Exported ${files.length} Chrome/Edge extension files to: ${outDir}`);
