import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import {
  getFfmpegRenderJobStatus,
  parseFfmpegStderrMediaInfo,
  saveTempUploadedBuffer,
  startFfmpegMasterRenderJob,
} from './win11FfmpegHub';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const tb = Buffer.from(type, 'ascii');
  const lb = Buffer.alloc(4);
  lb.writeUInt32BE(data.length, 0);
  const crcIn = Buffer.concat([tb, data]);
  const cb = Buffer.alloc(4);
  cb.writeUInt32BE(crc32(crcIn), 0);
  return Buffer.concat([lb, crcIn, cb]);
}

function createSolidBandRgbaPng(
  w: number,
  h: number,
  yStart: number,
  yEnd: number,
  rgba: [number, number, number, number]
): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((1 + w * 4) * h);
  for (let y = yStart; y < Math.min(h, yEnd); y++) {
    const rowBase = y * (1 + w * 4) + 1;
    for (let x = 80; x < w - 80; x++) {
      const px = rowBase + x * 4;
      raw[px] = rgba[0];
      raw[px + 1] = rgba[1];
      raw[px + 2] = rgba[2];
      raw[px + 3] = rgba[3];
    }
  }
  const idat = zlib.deflateSync(raw, { level: 1 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

test('v6.7 static architecture guard: win11FfmpegHub completely eliminates FFmpeg 7.1 deadlocking tpad, apad, and mpegts intermediate filters', () => {
  const src = fs.readFileSync(
    path.join(PROJECT_ROOT, 'src', 'server', 'win11FfmpegHub.ts'),
    'utf8'
  );
  assert.ok(!src.includes('tpad='), 'Must have zero tpad= filter invocations in win11FfmpegHub.ts');
  assert.ok(!src.includes('apad='), 'Must have zero apad= filter invocations in win11FfmpegHub.ts');
  assert.ok(!src.includes("'mpegts'"), 'Must have zero mpegts intermediate segment muxers');
  assert.ok(src.includes("'-stream_loop', '-1'"), 'Short clips must use demuxer -stream_loop -1');
  assert.ok(src.includes("'-c:v', 'copy'"), 'Stage 2 must support instant -c:v copy stream assembly');
  assert.ok(src.includes('normalize=0'), 'amix must use normalize=0 to avoid 2x tail gain jumps');
});

test('v6.7 parseFfmpegStderrMediaInfo accurately parses duration, portrait dimensions, 24fps, and stereo audio when ffprobe is absent', () => {
  const sampleStderr = `
Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'C:/Temp/tmp_flow_01.mp4':
  Metadata:
    major_brand     : isom
  Duration: 00:00:15.04, start: 0.000000, bitrate: 4821 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(tv, bt709, progressive), 720x1280 [SAR 1:1 DAR 9:16], 4620 kb/s, 24 fps, 24 tbr, 24k tbn (default)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 192 kb/s (default)
At least one output file must be specified
`;
  const info = parseFfmpegStderrMediaInfo(sampleStderr);
  assert.equal(info.durationSec, 15.04);
  assert.equal(info.width, 720);
  assert.equal(info.height, 1280);
  assert.equal(info.fps, 24);
  assert.equal(info.hasAudio, true);
});

test('v6.7 end-to-end 720x1280 24fps multi-shot pipeline burns per-shot subtitles accurately, loops short clips without tpad/apad, and muxes via -c:v copy with zero frame drift', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'v67_zero_deadlock_'));
  const flowLongClip = path.join(tmpRoot, 'flow_long_4s.mp4');
  const shortTruncAudioClip = path.join(tmpRoot, 'short_07s.mp4');
  const masterWav = path.join(tmpRoot, 'master_25s.wav');

  try {
    // Shot 1 source: 4.0s solid blue 720x1280 24fps video + 48kHz audio (mimicking 15s Flow clip trimmed to 1.25s)
    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=blue:s=720x1280:r=24:d=4.0',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:d=4.0',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', flowLongClip,
    ]);

    // Shot 2 source: 0.70s solid blue video whose audio track ends even earlier at 0.40s (torture test for -stream_loop -1 & anullsrc amix!)
    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=blue:s=720x1280:r=24:d=0.70',
      '-f', 'lavfi', '-i', 'sine=frequency=660:sample_rate=44100:d=0.40',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', shortTruncAudioClip,
    ]);

    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=44100:d=2.50',
      '-ac', '2', masterWav,
    ]);

    const vidTemp1 = saveTempUploadedBuffer(fs.readFileSync(flowLongClip), 'mp4');
    const vidTemp2 = saveTempUploadedBuffer(fs.readFileSync(shortTruncAudioClip), 'mp4');
    const wavTemp = saveTempUploadedBuffer(fs.readFileSync(masterWav), 'wav');

    // Top red title band [y: 120..260] active during [0.20s .. 0.75s] (inside Shot 1)
    const redTopB64 = createSolidBandRgbaPng(720, 1280, 120, 260, [255, 0, 0, 255]).toString('base64');
    // Bottom green subtitle band [y: 960..1100] active during [1.45s .. 2.25s] (inside Shot 2, local [0.20s .. 1.00s])
    const greenBotB64 = createSolidBandRgbaPng(720, 1280, 960, 1100, [0, 255, 0, 255]).toString('base64');

    const started = startFfmpegMasterRenderJob(tmpRoot, {
      projectTitle: '人体免疫史诗：v6.7零死锁字幕直烧验证',
      width: 720,
      height: 1280,
      fps: 0,
      totalDurationSec: 2.5,
      masterWavTempId: wavTemp,
      nativeVideoSfxVolumePercent: 100,
      segments: [
        {
          shotId: 's1',
          globalIndex: 1,
          actIndex: 1,
          effectiveDurationSec: 1.25, // 30 frames @ 24fps
          playbackRate: 1.0,
          videoTempId: vidTemp1,
          videoOffsetInFileSec: 0,
        },
        {
          shotId: 's2',
          globalIndex: 2,
          actIndex: 1,
          effectiveDurationSec: 1.25, // 30 frames @ 24fps (requires looping 0.7s clip!)
          playbackRate: 1.0,
          videoTempId: vidTemp2,
          videoOffsetInFileSec: 0,
        },
      ],
      overlayIntervals: [
        { durationSec: 0.20, pngBase64: null },
        { durationSec: 0.55, pngBase64: redTopB64 }, // [0.20 .. 0.75]
        { durationSec: 0.70, pngBase64: null },      // [0.75 .. 1.45]
        { durationSec: 0.80, pngBase64: greenBotB64 }, // [1.45 .. 2.25]
        { durationSec: 0.25, pngBase64: null },      // [2.25 .. 2.50]
      ],
      srtContent: '1\n00:00:00,200 --> 00:00:00,750\n第一幕标题\n',
      blueprintJson: '{"version":"6.7.0"}',
    });

    let snap = getFfmpegRenderJobStatus(started.jobId);
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline && snap && snap.status === 'running') {
      await new Promise((r) => setTimeout(r, 100));
      snap = getFfmpegRenderJobStatus(started.jobId);
    }

    assert.ok(snap, 'Snapshot must exist');
    assert.equal(snap!.status, 'done', `Render failed: ${snap!.error}`);
    assert.equal(snap!.percent, 100);
    const mp4Path = snap!.result!.mp4Path;
    assert.ok(fs.existsSync(mp4Path));

    // Verify exact 60 video frames (30 + 30) @ 24fps = 2.500000s with zero frame drift!
    const probeJson = JSON.parse(
      execFileSync(
        'ffprobe',
        [
          '-v', 'error', '-count_frames',
          '-show_entries', 'format=duration:stream=codec_type,nb_read_frames,r_frame_rate,width,height',
          '-of', 'json', mp4Path,
        ],
        { encoding: 'utf8' }
      )
    );
    const vStream = probeJson.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
    const aStream = probeJson.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
    assert.equal(vStream.width, 720);
    assert.equal(vStream.height, 1280);
    assert.equal(vStream.r_frame_rate, '24/1');
    assert.equal(Number(vStream.nb_read_frames), 60, 'Must conserve exact 60 frames across 2 concatenated segments');
    assert.ok(aStream, 'Must include mixed stereo AAC audio');

    // Sample raw RGB pixel at (360, 180) [top band] and (360, 1020) [bottom band] at t=0.45s (red top) and t=1.80s (green bottom)
    const sampleRgbAt = (timeSec: number, x: number, y: number): [number, number, number] => {
      const rawRgb = execFileSync('ffmpeg', [
        '-nostdin', '-hide_banner', '-loglevel', 'error',
        '-ss', timeSec.toFixed(3), '-i', mp4Path,
        '-vf', `format=rgb24,crop=2:2:${x}:${y}`,
        '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
      ]);
      return [rawRgb[0], rawRgb[1], rawRgb[2]];
    };

    const [r1, g1, b1] = sampleRgbAt(0.45, 360, 180);
    assert.ok(r1 > 200 && b1 < 60, `Expected red top overlay at t=0.45s, got RGB(${r1},${g1},${b1})`);

    const [r2, g2, b2] = sampleRgbAt(1.80, 360, 1020);
    assert.ok(g2 > 200 && b2 < 60, `Expected green bottom subtitle overlay in Shot 2 at t=1.80s, got RGB(${r2},${g2},${b2})`);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
