import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ensureLocalGitRepo,
  runGitCapture,
  stageAndCommitChanges,
} from '../../scripts/win11-git-sync.mjs';
import {
  applyGitPatchFile,
  discoverCandidatePatchFiles,
} from '../../scripts/win11-upgrade.mjs';

test('v6.8 Git init, .gitignore exclusions, and .patch incremental upgrade engine work end-to-end idempotently', () => {
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstudio_v68_git_'));
  const tmpPatchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstudio_v68_patches_'));
  try {
    // Copy real .gitignore and .gitattributes into isolated test repo
    const realRoot = process.cwd();
    fs.copyFileSync(path.join(realRoot, '.gitignore'), path.join(tmpRepo, '.gitignore'));
    fs.copyFileSync(path.join(realRoot, '.gitattributes'), path.join(tmpRepo, '.gitattributes'));

    fs.mkdirSync(path.join(tmpRepo, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, 'auto_audio'), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, 'output'), { recursive: true });

    fs.writeFileSync(
      path.join(tmpRepo, 'package.json'),
      JSON.stringify({ name: 'flow-studio', version: '6.8.0' }, null, 2) + '\n',
      'utf8'
    );
    fs.writeFileSync(path.join(tmpRepo, 'src', 'feature.ts'), 'export const VER = "6.8.0";\n', 'utf8');
    fs.writeFileSync(path.join(tmpRepo, 'auto_audio', '00_音轨自动识别说明.txt'), 'guide\n', 'utf8');

    // Should be ignored by .gitignore (never leaked or bloated into GitHub)
    fs.writeFileSync(path.join(tmpRepo, '.env'), 'GEMINI_API_KEY="SECRET_DO_NOT_COMMIT"\n', 'utf8');
    fs.writeFileSync(path.join(tmpRepo, 'auto_audio', 'demo_voice.wav'), Buffer.alloc(128));
    fs.writeFileSync(path.join(tmpRepo, 'output', 'master.mp4'), Buffer.alloc(128));

    const initRes = ensureLocalGitRepo(tmpRepo, true);
    assert.equal(initRes.ok, true);
    assert.equal(initRes.newlyInitialized, true);
    assert.equal(runGitCapture(tmpRepo, ['config', 'core.autocrlf']).stdout, 'false');

    const commitRes = stageAndCommitChanges(tmpRepo, 'chore: initial v6.8.0');
    assert.equal(commitRes.ok, true);
    assert.equal(commitRes.committed, true);

    const trackedFiles = runGitCapture(tmpRepo, ['ls-files']).stdout.split(/\r?\n/);
    assert.ok(trackedFiles.includes('package.json'));
    assert.ok(trackedFiles.includes('src/feature.ts'));
    assert.ok(trackedFiles.includes('auto_audio/00_音轨自动识别说明.txt'));
    assert.ok(!trackedFiles.includes('.env'), '.env secret must never be tracked');
    assert.ok(!trackedFiles.includes('auto_audio/demo_voice.wav'), 'Bulky WAV files must be excluded from Git pushes');
    assert.ok(!trackedFiles.includes('output/master.mp4'), 'Rendered MP4 outputs must be excluded from Git pushes');

    // Generate a real unified .patch upgrading 6.8.0 -> 6.9.0
    fs.writeFileSync(
      path.join(tmpRepo, 'package.json'),
      JSON.stringify({ name: 'flow-studio', version: '6.9.0' }, null, 2) + '\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpRepo, 'src', 'feature.ts'),
      'export const VER = "6.9.0";\nexport const PATCHED = true;\n',
      'utf8'
    );
    const diffOut = runGitCapture(tmpRepo, ['diff']).stdout + '\n';
    const patchFile = path.join(tmpPatchDir, 'FlowStudio_v6.9.0_upgrade.patch');
    fs.writeFileSync(patchFile, diffOut, 'utf8');

    // Reset working tree back to 6.8.0 before testing discovery + patch upgrade
    runGitCapture(tmpRepo, ['checkout', '--', '.']);
    assert.ok(fs.readFileSync(path.join(tmpRepo, 'src', 'feature.ts'), 'utf8').includes('6.8.0'));

    const discovered = discoverCandidatePatchFiles(tmpRepo, [tmpPatchDir]);
    assert.ok(discovered.some((d) => d.fileName === 'FlowStudio_v6.9.0_upgrade.patch'));

    const apply1 = applyGitPatchFile(tmpRepo, patchFile, { autoCommit: true, archivePatch: true });
    assert.equal(apply1.ok, true);
    assert.equal(apply1.status, 'APPLIED');
    assert.equal(apply1.newVersion, '6.9.0');
    assert.equal(apply1.touchedPackageJson, true);
    assert.ok(fs.existsSync(apply1.archivedTo), 'Applied patch should be archived under patches/applied/');
    assert.ok(!fs.existsSync(patchFile), 'Original patch in temp download dir should be cleaned after archive');
    assert.ok(fs.readFileSync(path.join(tmpRepo, 'src', 'feature.ts'), 'utf8').includes('PATCHED = true'));

    // Re-applying the archived patch must be recognized idempotently as ALREADY_APPLIED
    const apply2 = applyGitPatchFile(tmpRepo, apply1.archivedTo, { autoCommit: true, archivePatch: false });
    assert.equal(apply2.ok, true);
    assert.equal(apply2.status, 'ALREADY_APPLIED');
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
    fs.rmSync(tmpPatchDir, { recursive: true, force: true });
  }
});
