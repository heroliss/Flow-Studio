import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  createTransparentRgbaPng,
  getFfmpegRenderJobStatus,
  saveTempUploadedBuffer,
  startFfmpegMasterRenderJob,
  writeOverlayConcatDemuxerFiles,
} from './win11FfmpegHub';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

test('v6.6 createTransparentRgbaPng and writeOverlayConcatDemuxerFiles keep 100% uniform 720x1280 RGBA dimensions with zero 1x1 resolution switches', () => {
  const png720 = createTransparentRgbaPng(720, 1280);
  assert.equal(png720[0], 0x89);
  assert.equal(png720.readUInt32BE(16), 720);
  assert.equal(png720.readUInt32BE(20), 1280);
  assert.equal(png720[24], 8); // 8-bit
  assert.equal(png720[25], 6); // RGBA

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v66_ov_test_'));
  try {
    const subPngBase64 = createTransparentRgbaPng(720, 1280).toString('base64');
    // Omit explicit targetWidth/targetHeight to verify automatic PNG IHDR dimension sniffing!
    const concatPath = writeOverlayConcatDemuxerFiles(
      workDir,
      [
        { durationSec: 0.4, pngBase64: null },
        { durationSec: 1.2, pngBase64: subPngBase64 },
        { durationSec: 0.4, pngBase64: null },
      ],
      2.0
    );
    assert.ok(fs.existsSync(concatPath));
    const blankWritten = fs.readFileSync(path.join(workDir, 'ov_blank.png'));
    assert.equal(blankWritten.readUInt32BE(16), 720, 'ov_blank.png width must match subtitle PNG');
    assert.equal(blankWritten.readUInt32BE(20), 1280, 'ov_blank.png height must match subtitle PNG');
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('v6.6 startFfmpegMasterRenderJob runs deadlock-free multi-shot 720x1280 render with live percentage telemetry and atomic output delivery', async () => {
  const tmpProjRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'v66_job_hub_'));
  const clipSamplePath = path.join(tmpProjRoot, 'src_flow_15s.mp4');
  const wavSamplePath = path.join(tmpProjRoot, 'master.wav');

  try {
    execFileSync('ffmpeg', [
      '-nostdin',
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=720x1280:rate=24:duration=4',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=48000:duration=4',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      clipSamplePath,
    ]);

    execFileSync('ffmpeg', [
      '-nostdin',
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=330:sample_rate=44100:duration=2.4',
      '-ac',
      '2',
      wavSamplePath,
    ]);

    const vidTemp1 = saveTempUploadedBuffer(fs.readFileSync(clipSamplePath), 'mp4');
    const vidTemp2 = saveTempUploadedBuffer(fs.readFileSync(clipSamplePath), 'mp4');
    const wavTemp = saveTempUploadedBuffer(fs.readFileSync(wavSamplePath), 'wav');
    const ovPngB64 = createTransparentRgbaPng(720, 1280).toString('base64');

    const started = startFfmpegMasterRenderJob(tmpProjRoot, {
      projectTitle: '人体免疫史诗：零参考图科学写实20镜竖屏版',
      width: 720,
      height: 1280,
      fps: 0,
      totalDurationSec: 2.4,
      masterWavTempId: wavTemp,
      nativeVideoSfxVolumePercent: 100,
      segments: [
        {
          shotId: 's1',
          globalIndex: 1,
          actIndex: 1,
          effectiveDurationSec: 1.2,
          playbackRate: 1.0,
          videoTempId: vidTemp1,
          videoOffsetInFileSec: 0,
        },
        {
          shotId: 's2',
          globalIndex: 2,
          actIndex: 1,
          effectiveDurationSec: 1.2,
          playbackRate: 1.0,
          videoTempId: vidTemp2,
          videoOffsetInFileSec: 0,
        },
      ],
      overlayIntervals: [
        { durationSec: 0.3, pngBase64: null },
        { durationSec: 0.9, pngBase64: ovPngB64 },
        { durationSec: 0.3, pngBase64: null },
        { durationSec: 0.9, pngBase64: ovPngB64 },
      ],
      srtContent: '1\n00:00:00,300 --> 00:00:01,200\n指尖一道划痕\n',
      blueprintJson: '{"projectId":"v66-test"}',
    });

    assert.ok(started.jobId.startsWith('ffjob_'));

    const seenPercents: number[] = [started.percent];
    let finalSnap = getFfmpegRenderJobStatus(started.jobId);
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline && finalSnap && finalSnap.status === 'running') {
      await new Promise((r) => setTimeout(r, 120));
      finalSnap = getFfmpegRenderJobStatus(started.jobId);
      if (finalSnap) seenPercents.push(finalSnap.percent);
    }

    assert.ok(finalSnap, 'Job status must exist');
    assert.equal(finalSnap!.status, 'done', `Expected done, got ${finalSnap!.status}: ${finalSnap!.error}`);
    assert.equal(finalSnap!.percent, 100);
    assert.ok(finalSnap!.logs.length >= 4, 'Job must record stage diagnostic logs');
    assert.ok(seenPercents.some((p) => p >= 36 && p <= 99));

    const res = finalSnap!.result!;
    assert.ok(fs.existsSync(res.mp4Path), 'Final MP4 must exist on disk');
    assert.ok(fs.statSync(res.mp4Path).size > 2048, 'Final MP4 must be non-empty');
    assert.ok(!path.basename(res.mp4Path).includes('：'), 'Full-width colon must be sanitized to _');
    assert.ok(res.wavPath && fs.existsSync(res.wavPath));
    assert.ok(res.srtPath && fs.existsSync(res.srtPath));
    assert.ok(res.jsonPath && fs.existsSync(res.jsonPath));
  } finally {
    fs.rmSync(tmpProjRoot, { recursive: true, force: true });
  }
});

test('v6.6 SynthesizerStudioView prevents autoSynthesisTrigger self-cancel, blocks 0-byte MediaRecorder downloads, and upgrades portrait H.264 Level to 5.1/4.2', () => {
  const ssv = fs.readFileSync(
    path.join(PROJECT_ROOT, 'src', 'components', 'SynthesizerStudioView.tsx'),
    'utf8'
  );

  // 1) No self-cancelling effect cleanup on autoSynthesisTrigger?.runId
  assert.ok(ssv.includes('if (unmountedRef.current) return;'));
  assert.ok(ssv.includes('const latestVideos = videoItemsRef.current;'));

  // 2) No H.264 Level 4.0 mime string literal that crashes 1080x1920 vertical Windows MFT MediaRecorder
  assert.ok(
    !ssv.includes("'video/mp4;codecs=avc1.640028"),
    'Must not use Level 4.0 avc1.640028 mime candidate on vertical 1920px canvas'
  );
  assert.ok(ssv.includes("'video/mp4;codecs=avc1.640033,mp4a.40.2'"));
  assert.ok(ssv.includes('if (blob.size < 1024)'));
  assert.ok(ssv.includes('stopAllPlaybackCleanly()'));

  // 3) 5-stage visual progress dashboard
  assert.ok(ssv.includes('/api/hub/render-job/start'));
  assert.ok(ssv.includes('/api/hub/render-job/status'));
  assert.ok(ssv.includes('1.混音母带'));
  assert.ok(ssv.includes('5.硬件合流'));
});
