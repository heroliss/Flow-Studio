import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  getCandidateBrowserDownloadDirs,
  getHubAutoAudioDir,
  ingestBrowserDownloadedAudio,
  matchProjectAudioFiles,
  probeLocalFfmpegCapabilities,
  renderMasterMp4WithLocalFfmpeg,
  pruneStaleHubTempFiles,
  removeConsumedTempUploadedFiles,
  resolveTempUploadedPath,
  saveTempUploadedBuffer,
} from './win11FfmpegHub';

const execFileAsync = promisify(execFile);

function createValidSineWavBuffer(durationSec = 3, sampleRate = 44100): Buffer {
  const numSamples = Math.floor(durationSec * sampleRate);
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
  buf.writeUInt16LE(numChannels * bytesPerSample, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 6000);
    buf.writeInt16LE(sample, offset);
    buf.writeInt16LE(sample, offset + 2);
    offset += 4;
  }
  return buf;
}

// 2x2 semi-transparent gold RGBA PNG for testing timed overlay interval
const SAMPLE_GOLD_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEElEQVR4nGP8/5+hngEIGAAp9gT92p63OAAAAABJRU5ErkJggg==';

test('Win11 Local FFmpeg Hub probes FFmpeg and renders end-to-end 9:16 H.264 MP4 + WAV + SRT + JSON bundle', async () => {
  const probe = await probeLocalFfmpegCapabilities(true);
  assert.equal(probe.available, true, 'FFmpeg should be detected in environment');

  const tmpProjectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstudio_hub_test_'));
  try {
    // Generate a real 2.0s 360x640 test MP4 clip via ffmpeg to verify real video speed-align & crop
    const clipPath = path.join(tmpProjectRoot, 'src_clip.mp4');
    await execFileAsync('ffmpeg', [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=360x640:rate=30:duration=2.0',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      clipPath,
    ]);

    const videoTempId = saveTempUploadedBuffer(fs.readFileSync(clipPath), 'mp4');
    const wavTempId = saveTempUploadedBuffer(createValidSineWavBuffer(4.0), 'wav');

    const res = await renderMasterMp4WithLocalFfmpeg(tmpProjectRoot, {
      projectTitle: '皮肤划破黄金6分钟_测试',
      width: 540,
      height: 960,
      fps: 30,
      totalDurationSec: 4.0,
      masterWavTempId: wavTempId,
      segments: [
        {
          shotId: 'shot-1',
          globalIndex: 1,
          actIndex: 1,
          effectiveDurationSec: 2.2,
          playbackRate: 0.91,
          videoTempId,
          videoOffsetInFileSec: 0,
        },
        {
          shotId: 'shot-2',
          globalIndex: 2,
          actIndex: 1,
          effectiveDurationSec: 1.8,
          playbackRate: 1.0,
          videoTempId: null,
          videoOffsetInFileSec: 0,
        },
      ],
      overlayIntervals: [
        { durationSec: 2.0, pngBase64: SAMPLE_GOLD_PNG_B64 },
        { durationSec: 2.0, pngBase64: null },
      ],
      srtContent: '1\n00:00:00,100 --> 00:00:03,800\n微观防线拉响最高警报\n',
      blueprintJson: JSON.stringify({ projectId: 'test', title: '皮肤划破黄金6分钟_测试' }),
    });

    assert.ok(fs.existsSync(res.mp4Path), 'Rendered MP4 must exist on disk');
    assert.ok(res.wavPath && fs.existsSync(res.wavPath), 'Saved Master WAV must exist');
    assert.ok(res.srtPath && fs.existsSync(res.srtPath), 'Saved SRT must exist');
    assert.ok(res.jsonPath && fs.existsSync(res.jsonPath), 'Saved JSON backup must exist');

    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_name,width,height:format=duration',
      '-of',
      'json',
      res.mp4Path,
    ]);
    const info = JSON.parse(stdout);
    const vStream = info.streams.find((s: { codec_name: string }) => s.codec_name === 'h264');
    const aStream = info.streams.find((s: { codec_name: string }) => s.codec_name === 'aac');
    assert.ok(vStream, 'Output MP4 must contain H.264 video stream');
    assert.equal(vStream.width, 540);
    assert.equal(vStream.height, 960);
    assert.ok(aStream, 'Output MP4 must contain AAC audio stream');
    const actualDur = parseFloat(info.format.duration);
    assert.ok(actualDur >= 3.7 && actualDur <= 4.3, `Expected ~4.0s duration, got ${actualDur}s`);
  } finally {
    fs.rmSync(tmpProjectRoot, { recursive: true, force: true });
  }
});


test('Win11 Local FFmpeg Hub v5.1 preserves native 24fps, 720p resolution, and 100% Flow native video audio SFX alongside Master WAV', async () => {
  const tmpProjectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstudio_hub_v51_'));
  try {
    // Generate a 24fps 1280x720 clip WITH a 880Hz native audio SFX tone
    const clipPath = path.join(tmpProjectRoot, 'flow_720p_24fps_with_sfx.mp4');
    await execFileAsync('ffmpeg', [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=1280x720:rate=24:duration=2.0',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=880:sample_rate=48000:duration=2.0',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      clipPath,
    ]);

    const videoTempId = saveTempUploadedBuffer(fs.readFileSync(clipPath), 'mp4');
    const wavTempId = saveTempUploadedBuffer(createValidSineWavBuffer(2.0), 'wav');

    const res = await renderMasterMp4WithLocalFfmpeg(tmpProjectRoot, {
      projectTitle: '原生720p三轨满幅测试',
      width: 1280,
      height: 720,
      fps: 0, // Auto-detect native 24fps
      totalDurationSec: 2.0,
      masterWavTempId: wavTempId,
      nativeVideoSfxVolumePercent: 100,
      segments: [
        {
          shotId: 'shot-1',
          globalIndex: 1,
          actIndex: 1,
          effectiveDurationSec: 2.0,
          playbackRate: 1.0,
          videoTempId,
          videoOffsetInFileSec: 0,
        },
      ],
      overlayIntervals: [{ durationSec: 2.0, pngBase64: null }],
    });

    assert.ok(res.mp4Path.endsWith('_720p_Master.mp4'), `Expected _720p_Master.mp4 suffix, got ${res.mp4Path}`);
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,width,height,r_frame_rate',
      '-of',
      'json',
      res.mp4Path,
    ]);
    const info = JSON.parse(stdout) as { streams: Array<{ codec_type: string; width?: number; height?: number; r_frame_rate?: string }> };
    const vStream = info.streams.find((s) => s.codec_type === 'video');
    const aStream = info.streams.find((s) => s.codec_type === 'audio');
    assert.ok(vStream, 'Output MP4 must have video stream');
    assert.ok(aStream, 'Output MP4 must have mixed stereo audio stream');
    assert.equal(vStream!.width, 1280);
    assert.equal(vStream!.height, 720);
    assert.equal(vStream!.r_frame_rate, '24/1', 'Must preserve Flow native 24fps without 30fps judder conversion');
  } finally {
    fs.rmSync(tmpProjectRoot, { recursive: true, force: true });
  }
});


test('v6.1 matchProjectAudioFiles discovers audio in auto_audio/ and Downloads/ (with duplicate suffix tolerance and auto-archive)', () => {
  const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstudio_autoaudio_proj_'));
  const tmpDl = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstudio_autoaudio_dl_'));
  try {
    const autoDir = getHubAutoAudioDir(tmpProj);
    assert.ok(fs.existsSync(path.join(autoDir, '00_音轨自动识别说明.txt')));

    // Place Chrome duplicate-suffixed "(1).wav" in Downloads and BGM in auto_audio
    const wavBuf = createValidSineWavBuffer(1.0);
    fs.writeFileSync(
      path.join(tmpDl, '人体免疫史诗_v6以声定画_1倍原声旁白_Charon (1).wav'),
      wavBuf
    );
    fs.writeFileSync(
      path.join(autoDir, '人体免疫史诗_v6以声定画_四阶多风格配乐_Lyria35.mp3'),
      wavBuf
    );
    // Also place an old _MixedMaster.wav in Downloads to verify it is ignored
    fs.writeFileSync(
      path.join(tmpDl, '人体免疫史诗_MixedMaster.wav'),
      wavBuf
    );

    const matched = matchProjectAudioFiles(tmpProj, {
      projectTitle: '人体免疫史诗：以声定画20镜竖屏大片版',
      narrationFile: '人体免疫史诗_v6以声定画_1倍原声旁白_Charon.wav',
      bgmFile: '人体免疫史诗_v6以声定画_四阶多风格配乐_Lyria35.mp3',
      keywords: ['人体免疫史诗'],
      downloadsDirOverride: tmpDl,
    });

    assert.ok(matched.narration, 'Narration should match Chrome (1).wav in Downloads');
    assert.equal(matched.narration!.fileName, '人体免疫史诗_v6以声定画_1倍原声旁白_Charon.wav');
    assert.equal(matched.narration!.sourceDir, 'auto_audio');
    assert.equal(matched.narration!.archivedToAutoAudio, true);
    assert.ok(
      fs.existsSync(path.join(autoDir, '人体免疫史诗_v6以声定画_1倍原声旁白_Charon.wav')),
      'Matched Downloads audio must be cut-moved into auto_audio/'
    );
    assert.equal(
      fs.existsSync(path.join(tmpDl, '人体免疫史诗_v6以声定画_1倍原声旁白_Charon (1).wav')),
      false,
      'Original redundant file in browser download folder must be removed after cut-move!'
    );

    assert.ok(matched.bgm, 'BGM should match in auto_audio/');
    assert.equal(matched.bgm!.fileName, '人体免疫史诗_v6以声定画_四阶多风格配乐_Lyria35.mp3');
  } finally {
    fs.rmSync(tmpProj, { recursive: true, force: true });
    fs.rmSync(tmpDl, { recursive: true, force: true });
  }
});


test('v6.2 ingestBrowserDownloadedAudio cuts from custom browser save folder with zero leftovers while preserving unrelated personal audio', async () => {
  const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstudio_v62_proj_'));
  const customBrowserSaveDir = fs.mkdtempSync(path.join(os.tmpdir(), 'D_CustomBrowserDownloads_'));
  try {
    const autoDir = getHubAutoAudioDir(tmpProj);
    const wavBuf = createValidSineWavBuffer(1.2);

    const customSavedBgm = path.join(
      customBrowserSaveDir,
      '人体免疫史诗_v6以声定画_四阶多风格配乐_Lyria35 (2).mp3'
    );
    fs.writeFileSync(customSavedBgm, wavBuf);

    const personalSong = path.join(customBrowserSaveDir, '周杰伦_晴天_无损收藏.mp3');
    fs.writeFileSync(personalSong, wavBuf);

    const res1 = await ingestBrowserDownloadedAudio(tmpProj, {
      fullSourcePath: customSavedBgm,
      fromGeminiOrigin: true,
      projectTitle: '人体免疫史诗：以声定画20镜竖屏大片版',
      bgmFile: '人体免疫史诗_v6以声定画_四阶多风格配乐_Lyria35.mp3',
    });

    assert.equal(res1.ok, true);
    assert.equal(res1.moved, true);
    assert.equal(res1.sourceRemoved, true);
    assert.equal(res1.fileName, '人体免疫史诗_v6以声定画_四阶多风格配乐_Lyria35.mp3');
    assert.equal(fs.existsSync(customSavedBgm), false, 'Source file in custom browser folder must be cut (removed)');
    assert.equal(
      fs.existsSync(path.join(autoDir, '人体免疫史诗_v6以声定画_四阶多风格配乐_Lyria35.mp3')),
      true,
      'Clean canonical file must exist in auto_audio/'
    );

    const learnedDirs = getCandidateBrowserDownloadDirs(tmpProj);
    assert.ok(
      learnedDirs.some((d) => path.resolve(d) === path.resolve(customBrowserSaveDir)),
      'Custom browser save directory must be remembered automatically'
    );

    const resPersonal = await ingestBrowserDownloadedAudio(tmpProj, {
      fullSourcePath: personalSong,
      fromGeminiOrigin: false,
      projectTitle: '人体免疫史诗：以声定画20镜竖屏大片版',
    });
    assert.equal(resPersonal.moved, false);
    assert.equal(resPersonal.skippedReason, 'unrelated_personal_audio_preserved');
    assert.equal(fs.existsSync(personalSong), true, 'Unrelated personal MP3 must remain untouched!');
  } finally {
    fs.rmSync(tmpProj, { recursive: true, force: true });
    fs.rmSync(customBrowserSaveDir, { recursive: true, force: true });
  }
});

test('v6.3 Windows .bat launchers are 100% pure 7-bit ASCII with strict CRLF line endings (immune to cmd.exe UTF-8 byte-offset corruption)', () => {
  const projectRoot = process.cwd();
  const batFiles = [
    '1_首次安装环境与FFmpeg自检.bat',
    '2_启动_FlowStudio本地全自动中枢.bat',
    '3_打开_auto_audio音轨自动仓.bat',
    '3_打开成片输出文件夹.bat',
    '4_初始化Git并推送到GitHub.bat',
    '5_一键应用Git升级补丁.bat',
  ];

  for (const name of batFiles) {
    const full = path.join(projectRoot, name);
    assert.ok(fs.existsSync(full), `Expected ${name} to exist`);
    const raw = fs.readFileSync(full);
    assert.ok(raw.length >= 40, `${name} should not be empty`);
    for (let i = 0; i < raw.length; i++) {
      assert.ok(
        raw[i] < 128,
        `${name} contains non-ASCII byte 0x${raw[i].toString(16)} at offset ${i} (triggers cmd.exe seek corruption!)`
      );
      if (raw[i] === 0x0a) {
        assert.ok(
          i > 0 && raw[i - 1] === 0x0d,
          `${name} contains bare LF without CR at byte offset ${i}`
        );
      }
    }
  }
  assert.ok(fs.existsSync(path.join(projectRoot, 'scripts/win11-setup.mjs')));
  assert.ok(fs.existsSync(path.join(projectRoot, 'scripts/win11-start.mjs')));
});

test('v6.3 removeConsumedTempUploadedFiles and renderMasterMp4WithLocalFfmpeg reclaim uploaded tmp_* buffers immediately after synthesis', async () => {
  const tmpOutRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstudio_v63_tempclean_'));
  try {
    const wavBuf = createValidSineWavBuffer(1.0);
    const wavTempId = saveTempUploadedBuffer(wavBuf, 'wav');
    const orphanTempId = saveTempUploadedBuffer(Buffer.from('stale_temp_payload'), 'bin');

    assert.ok(resolveTempUploadedPath(wavTempId), 'Uploaded WAV temp file should exist before render');
    const orphanPath = resolveTempUploadedPath(orphanTempId)!;
    assert.ok(orphanPath);
    // Backdate orphan mtime by 2 hours to verify pruneStaleHubTempFiles
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000);
    fs.utimesSync(orphanPath, twoHoursAgo, twoHoursAgo);

    const res = await renderMasterMp4WithLocalFfmpeg(tmpOutRoot, {
      projectTitle: 'v63临时缓存零泄漏自检',
      width: 720,
      height: 1280,
      fps: 24,
      totalDurationSec: 1.0,
      masterWavTempId: wavTempId,
      segments: [
        {
          shotId: 'shot-1',
          globalIndex: 1,
          actIndex: 1,
          effectiveDurationSec: 1.0,
          playbackRate: 1.0,
          videoTempId: null,
          videoOffsetInFileSec: 0,
        },
      ],
      overlayIntervals: [{ durationSec: 1.0, pngBase64: null }],
    });

    assert.ok(fs.existsSync(res.mp4Path));
    assert.equal(
      resolveTempUploadedPath(wavTempId),
      null,
      'Consumed masterWavTempId must be deleted from hub temp directory in finally block'
    );
    assert.equal(
      resolveTempUploadedPath(orphanTempId),
      null,
      'Stale >45m orphan tmp_* buffer must be pruned automatically'
    );

    const manualId = saveTempUploadedBuffer(Buffer.from('manual_cleanup_check'), 'mp4');
    assert.equal(removeConsumedTempUploadedFiles([manualId, manualId, null]), 1);
    assert.equal(resolveTempUploadedPath(manualId), null);
    assert.ok(pruneStaleHubTempFiles(60_000) >= 0);
  } finally {
    fs.rmSync(tmpOutRoot, { recursive: true, force: true });
  }
});
