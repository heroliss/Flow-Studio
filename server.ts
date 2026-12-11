import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { synthesizeEdgeNeuralMp3WithRetry } from './src/server/edgeNeuralTts';
import {
  FfmpegMasterRenderRequest,
  getCandidateBrowserDownloadDirs,
  getHubAutoAudioDir,
  getHubOutputRootDir,
  getUserDownloadsDir,
  ingestBrowserDownloadedAudio,
  matchProjectAudioFiles,
  openPathInOsExplorer,
  probeLocalFfmpegCapabilities,
  pruneStaleHubTempFiles,
  cancelFfmpegRenderJob,
  getFfmpegRenderJobStatus,
  renderMasterMp4WithLocalFfmpeg,
  clearHarvestedClipsDiskCache,
  listHarvestedClipsFromDiskCache,
  resolveHarvestedClipDiskPath,
  saveHarvestedClipToDiskCache,
  scanProjectRenderedOutputs,
  syncHarvestedClipsManifestInDiskCache,
  saveTempUploadedBuffer,
  scanRecentDownloadsMedia,
  startFfmpegMasterRenderJob,
} from './src/server/win11FfmpegHub';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const APP_VERSION: string = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')) as { version?: string };
    return String(pkg.version || '7.1.0');
  } catch {
    return '7.1.0';
  }
})();
const DISK_CACHE_DIR = path.join(os.tmpdir(), 'flow-studio-tts-cache-v3');

try {
  fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
} catch {
  // Ignore if tmpdir creation fails in read-only environments
}

const VALID_GEMINI_TTS_MODELS = new Set([
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
]);

// Complete catalog of all 30 official Gemini 3.8 Neural TTS prebuilt voices
const VALID_GEMINI_VOICES = new Set([
  // 浑厚磁性男低音 / 权威纪实男声 (6)
  'Charon',
  'Orus',
  'Enceladus',
  'Algenib',
  'Iapetus',
  'Umbriel',
  // 清朗干练男中音 / 专业科技男声 (6)
  'Fenrir',
  'Rasalgethi',
  'Algieba',
  'Alnilam',
  'Schedar',
  'Gacrux',
  // 阳光活力男声 / 短视频博主男声 (4)
  'Puck',
  'Sadachbia',
  'Zubenelgenubi',
  'Sadaltager',
  // 知性温润女中音 / 权威纪录片女声 (6)
  'Kore',
  'Aoede',
  'Vindemiatrix',
  'Sulafat',
  'Callirrhoe',
  'Erinome',
  // 清亮灵动女声 / 科技时尚与故事女声 (8)
  'Zephyr',
  'Leda',
  'Achernar',
  'Despina',
  'Autonoe',
  'Laomedeia',
  'Pulcherrima',
  'Achird',
]);

const VOICE_STYLE_PROFILES: Record<string, string> = {
  // 男低音组
  Charon:
    'Deep, resonant, authoritative Mandarin Chinese BBC/CCTV science documentary baritone narrator with warm chest resonance and crystal-clear standard Mandarin pronunciation',
  Orus:
    'Solemn, majestic, dignified Mandarin Chinese historical epic baritone narrator with grand gravitas and deliberate precision',
  Enceladus:
    'Warm, intimate, breathy Mandarin Chinese late-night radio baritone narrator with gentle emotional depth and soothing resonance',
  Algenib:
    'Textured, weathered, gritty Mandarin Chinese military and wilderness survival baritone narrator with rugged realism',
  Iapetus:
    'Rich, steady, broadcast-standard Mandarin Chinese prime-time news and financial documentary baritone anchor',
  Umbriel:
    'Low, mysterious, atmospheric Mandarin Chinese cosmos and unsolved-mystery baritone narrator with subtle suspense',
  // 男中音组
  Fenrir:
    'Powerful, dramatic Mandarin Chinese blockbuster cinema narrator with gripping narrative tension and crisp consonant impact',
  Rasalgethi:
    'Scholarly, refined, articulate Mandarin Chinese hard-science professor midrange male voice with clear logical cadence',
  Algieba:
    'Smooth, polished, executive Mandarin Chinese flagship tech-keynote male presenter with modern sophistication',
  Alnilam:
    'Firm, decisive, resolute Mandarin Chinese mega-engineering and industrial documentary midrange male narrator',
  Schedar:
    'Calm, grounded, trustworthy Mandarin Chinese biography and human-interest male storyteller',
  Gacrux:
    'Mature, mellow, wise Mandarin Chinese senior mentor and philosophy book-review male narrator',
  // 活力男声组
  Puck:
    'Energetic, vivid, captivating Mandarin Chinese viral popular-science male creator with dynamic curiosity',
  Sadachbia:
    'Lively, witty, youthful Mandarin Chinese trivia and fun-facts male host with sparkling inflection',
  Zubenelgenubi:
    'Relaxed, conversational, natural Mandarin Chinese tech-review and vlog male speaker',
  Sadaltager:
    'Friendly, insightful, approachable Mandarin Chinese masterclass instructor male voice',
  // 知性女中音组
  Kore:
    'Warm, poised, articulate Mandarin Chinese life-science documentary female mezzo-soprano narrator with calm intellectual authority',
  Aoede:
    'Elegant, lyrical, cultured Mandarin Chinese museum and fine-arts documentary female narrator',
  Vindemiatrix:
    'Gentle, healing, serene Mandarin Chinese mindfulness and emotional essay female mezzo narrator',
  Sulafat:
    'Warm, full-bodied, caring Mandarin Chinese health, wellness, and lifestyle documentary female voice',
  Callirrhoe:
    'Easygoing, natural, breezy Mandarin Chinese geographic travelogue and city-walk female narrator',
  Erinome:
    'Crisp, rational, academic Mandarin Chinese medical encyclopedia and STEM educational female presenter',
  // 清亮灵动女声组
  Zephyr:
    'Bright, modern, clean Mandarin Chinese AI & frontier-technology female presenter with engaging studio clarity',
  Leda:
    'Sweet, youthful, expressive Mandarin Chinese animation, nature-pets, and fantasy story female voice',
  Achernar:
    'Soft, graceful, classical Mandarin Chinese oriental aesthetics and poetry documentary female voice',
  Despina:
    'Silky, fluent, brisk Mandarin Chinese daily tech-news and briefing female anchor',
  Autonoe:
    'Confident, radiant Mandarin Chinese luxury brand commercial and product showcase female voice',
  Laomedeia:
    'Cheerful, upbeat, infectious Mandarin Chinese culinary travel and cultural festival female host',
  Pulcherrima:
    'Clear, incisive, high-clarity Mandarin Chinese film-analysis and suspense commentary female narrator',
  Achird:
    'Warm, friendly, neighborly Mandarin Chinese children encyclopedia and picture-book female storyteller',
};

// Dedicated module-scope v1beta client for Gemini 3.8 Speech Generation (speechMetadata & speechConfig require v1beta)
let cachedApiKey: string | undefined = process.env.GEMINI_API_KEY;
let ttsAi: GoogleGenAI | null = cachedApiKey
  ? new GoogleGenAI({
      apiKey: cachedApiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Circuit breaker when gemini-3.8-flash-tts hits its Free Tier 10-requests/day cap, avoiding 4s retry stalls
let flashTtsDailyCooldownUntil = 0;

function getTtsAi(): GoogleGenAI | null {
  const currentKey = process.env.GEMINI_API_KEY;
  if (!currentKey) return null;
  if (!ttsAi || cachedApiKey !== currentKey) {
    cachedApiKey = currentKey;
    flashTtsDailyCooldownUntil = 0;
    musicAi = null;
    plannerAi = null;
    ttsAi = new GoogleGenAI({
      apiKey: currentKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return ttsAi;
}

let musicAi: GoogleGenAI | null = null;

function getMusicAi(): GoogleGenAI | null {
  const currentKey = process.env.GEMINI_API_KEY;
  if (!currentKey) return null;
  if (!musicAi || cachedApiKey !== currentKey) {
    cachedApiKey = currentKey;
    musicAi = new GoogleGenAI({
      apiKey: currentKey,
      httpOptions: {
        timeout: 180_000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return musicAi;
}

let plannerAi: GoogleGenAI | null = null;

function getPlannerAi(): GoogleGenAI | null {
  const currentKey = process.env.GEMINI_API_KEY;
  if (!currentKey) return null;
  if (!plannerAi || cachedApiKey !== currentKey) {
    cachedApiKey = currentKey;
    plannerAi = new GoogleGenAI({
      apiKey: currentKey,
      httpOptions: {
        timeout: 150_000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return plannerAi;
}

const memoryAudioCache = new Map<string, Buffer>();
const MAX_MEMORY_CACHE_ENTRIES = 200;

function rememberMemoryBuffer(key: string, buf: Buffer): void {
  if (memoryAudioCache.has(key)) {
    memoryAudioCache.delete(key);
  } else if (memoryAudioCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryAudioCache.keys().next().value;
    if (oldestKey) memoryAudioCache.delete(oldestKey);
  }
  memoryAudioCache.set(key, buf);
}

function readDiskCachedWav(hashKey: string): Buffer | null {
  const mem = memoryAudioCache.get(hashKey);
  if (mem) return mem;
  try {
    const filePath = path.join(DISK_CACHE_DIR, `${hashKey}.wav`);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.byteLength > 128) {
        rememberMemoryBuffer(hashKey, buf);
        return buf;
      }
    }
  } catch {
    // Ignore disk cache read errors
  }
  return null;
}

function writeDiskCachedWav(hashKey: string, buf: Buffer): void {
  rememberMemoryBuffer(hashKey, buf);
  try {
    const filePath = path.join(DISK_CACHE_DIR, `${hashKey}.wav`);
    fs.writeFileSync(filePath, buf);
  } catch {
    // Ignore disk cache write errors
  }
}

function buildGeminiDocumentaryStylePrompt(
  voiceName: string,
  pace: string,
  toneStyleDirective: string,
  customStyle: string
): string {
  const baseProfile = VOICE_STYLE_PROFILES[voiceName] || VOICE_STYLE_PROFILES.Charon;
  const paceDirective =
    pace === 'brisk'
      ? 'speaking at an energetic, brisk 1.25x broadcast tempo with crisp momentum'
      : 'speaking at a steady, natural 1.14x broadcast documentary tempo with clear inter-sentence breath pauses';
  const presetPart = toneStyleDirective ? `. Scene & emotional direction: ${toneStyleDirective}` : '';
  const extraPart = customStyle ? `. Custom director notes: ${customStyle}` : '';
  return `${baseProfile}, ${paceDirective}${presetPart}${extraPart}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractHttpStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const maybeStatus = (err as { status?: unknown; code?: unknown }).status;
    if (typeof maybeStatus === 'number') return maybeStatus;
    const maybeCode = (err as { code?: unknown }).code;
    if (typeof maybeCode === 'number') return maybeCode;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) return 429;
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) return 403;
  if (msg.includes('400') || msg.includes('API_KEY_INVALID') || msg.includes('INVALID_ARGUMENT')) return 400;
  if (msg.includes('404') || msg.includes('NOT_FOUND')) return 404;
  return 502;
}

function isDailyFreeTierQuotaExhausted(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('PerDay') ||
    msg.includes('requests per day') ||
    msg.includes('GenerateRequestsPerDay')
  );
}

function formatTts429Diagnostic(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const isFreeTier = /FreeTier|free_tier|free tier/i.test(msg);
  const isDaily = isDailyFreeTierQuotaExhausted(err);
  const retryMatch = msg.match(/retry(?:Delay| in)\s*[:"]?\s*(\d+(?:\.\d+)?)s/i);
  const retryHint = retryMatch ? `（约 ${Math.ceil(Number(retryMatch[1]))} 秒后自动恢复本分钟窗口）` : '';
  const tierTag = isFreeTier ? '当前工作台绑定的 GEMINI_API_KEY 处于 Free Tier 免费层' : '当前 API Key 配额触发限流';

  if (isDaily) {
    return `${tierTag}：今日请求上限 (RPD 10次/天) 已用满 (429)。可点击下方按钮一键切换至「Edge 24kHz 免费无限神经配音（央视云扬/云健/云希/晓晓 · 零限额）」，或在右上角 Settings > Secrets 切换已领取 Ultra 每月 $100 赠金的计费 API Key。`;
  }
  return `${tierTag}：每分钟请求频率 (RPM) 触发上限 (429)${retryHint}。可一键切换至「Edge 24kHz 免费无限神经配音（零限额）」立即合成，或在右上角 Settings > Secrets 切换已绑定 Ultra 赠金计费项目的 API Key。`;
}

async function generateGeminiTtsWavWithRetry(params: {
  client: GoogleGenAI;
  requestedModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  voiceName: string;
  stylePrompt: string;
  text: string;
}): Promise<{ wavBuffer: Buffer; modelUsed: string }> {
  const { client, requestedModel, voiceName, stylePrompt, text } = params;

  const invokeOnce = async (targetModel: string): Promise<Buffer> => {
    const response = await client.models.generateContent({
      model: targetModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style: stylePrompt,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error(`Gemini TTS (${targetModel}) returned empty audio data`);
    }
    const wavBuffer = Buffer.from(base64Audio, 'base64');
    if (wavBuffer.byteLength < 128) {
      throw new Error(`Gemini TTS (${targetModel}) returned truncated audio buffer`);
    }
    return wavBuffer;
  };

  // If gemini-3.8-flash-tts Free Tier daily quota is currently in cooldown, jump straight to gemini-3.8-flash-lite-tts with 0ms delay
  const effectivePrimaryModel =
    requestedModel === 'gemini-3.8-flash-tts' && Date.now() < flashTtsDailyCooldownUntil
      ? 'gemini-3.8-flash-lite-tts'
      : requestedModel;

  let lastError: unknown = null;
  const backoffDelaysMs = [0, 1800];

  for (let attempt = 0; attempt < backoffDelaysMs.length; attempt++) {
    if (backoffDelaysMs[attempt] > 0) {
      await sleep(backoffDelaysMs[attempt]);
    }
    try {
      const wavBuffer = await invokeOnce(effectivePrimaryModel);
      return { wavBuffer, modelUsed: effectivePrimaryModel };
    } catch (err) {
      lastError = err;
      const status = extractHttpStatus(err);
      if (status === 429) {
        if (effectivePrimaryModel === 'gemini-3.8-flash-tts') {
          if (isDailyFreeTierQuotaExhausted(err)) {
            flashTtsDailyCooldownUntil = Date.now() + 20 * 60_000;
          }
          // Immediately fail over to flash-lite-tts's independent quota pool without hammering flash-tts RPM
          break;
        }
        if (isDailyFreeTierQuotaExhausted(err)) {
          break;
        }
      }
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        break;
      }
    }
  }

  const finalStatus = extractHttpStatus(lastError);
  if (
    effectivePrimaryModel === 'gemini-3.8-flash-tts' &&
    (finalStatus === 429 || finalStatus >= 500)
  ) {
    try {
      const liteWav = await invokeOnce('gemini-3.8-flash-lite-tts');
      return { wavBuffer: liteWav, modelUsed: 'gemini-3.8-flash-lite-tts' };
    } catch (liteErr) {
      if (extractHttpStatus(liteErr) === 429 && !isDailyFreeTierQuotaExhausted(liteErr)) {
        await sleep(2200);
        const liteRetryWav = await invokeOnce('gemini-3.8-flash-lite-tts');
        return { wavBuffer: liteRetryWav, modelUsed: 'gemini-3.8-flash-lite-tts' };
      }
      throw liteErr;
    }
  }

  throw lastError;
}

async function fetchGoogleTranslateTtsMp3(clause: string, speedParam: string): Promise<Buffer> {
  const cacheKey = `gt::${speedParam}::${clause}`;
  const cached = memoryAudioCache.get(cacheKey);
  if (cached) return cached;

  const endpoint =
    `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=zh-CN` +
    `&ttsspeed=${encodeURIComponent(speedParam)}&q=${encodeURIComponent(clause)}`;

  const upstream = await fetch(endpoint, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
      Referer: 'https://translate.google.com/',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!upstream.ok) {
    throw new Error(`TTS upstream HTTP ${upstream.status}`);
  }

  const arrayBuf = await upstream.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  if (buf.byteLength < 128) {
    throw new Error('TTS upstream returned empty audio payload');
  }

  rememberMemoryBuffer(cacheKey, buf);
  return buf;
}

interface HubBlueprintEnvelope {
  seq: number;
  rawJson: string;
  title: string;
  source: string;
  autoSynthesizeVoice: boolean;
  pushedAt: string;
}

let hubBlueprintState: HubBlueprintEnvelope = {
  seq: 0,
  rawJson: '',
  title: '',
  source: '',
  autoSynthesizeVoice: true,
  pushedAt: '',
};

async function startServer(): Promise<void> {
  const app = express();

  // Win11 Local Hub v5.0 跨域与 Chrome Private Network Access (PNA) 直通支持（供 Chrome/Edge 扩展与 Gemini 网页联动）
  app.use('/api/hub', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Hub-Source');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // 大体积二进制音视频临时直传通道（必须在 express.json 之前挂载）
  app.post(
    '/api/hub/upload-temp',
    express.raw({ type: '*/*', limit: '512mb' }),
    (req: Request, res: Response) => {
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
        if (buf.byteLength < 16) {
          res.status(400).json({ ok: false, error: '上传的二进制媒体数据为空' });
          return;
        }
        const ext = typeof req.query.ext === 'string' ? req.query.ext : 'mp4';
        const tempId = saveTempUploadedBuffer(buf, ext);
        res.status(200).json({ ok: true, tempId, byteLength: buf.byteLength });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '临时媒体写入失败';
        res.status(500).json({ ok: false, error: msg });
      }
    }
  );

  // v7.0.3 本地分镜原片持久仓（收片或合成时自动落盘至 output/_harvested_clips/<projectId>/，刷新网页或重启服务后秒级恢复全部已收视频，无需重跑或重收）
  app.post(
    '/api/hub/harvest-cache/save',
    express.raw({ type: '*/*', limit: '256mb' }),
    (req: Request, res: Response) => {
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
        if (buf.byteLength < 16) {
          res.status(400).json({ ok: false, error: '分镜视频数据为空' });
          return;
        }
        const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : '';
        const clipId = typeof req.query.clipId === 'string' ? req.query.clipId.trim() : '';
        const replaceByTarget = req.query.replaceByTarget === '1';
        const targetId = typeof req.query.targetId === 'string' ? req.query.targetId.trim() : '';
        const fileName = typeof req.query.fileName === 'string' ? req.query.fileName.trim() : '';
        const topologyRaw = typeof req.query.topology === 'string' ? req.query.topology.trim() : 'per_shot';
        const topology = (
          topologyRaw === 'per_act' || topologyRaw === 'single_full' ? topologyRaw : 'per_shot'
        ) as 'per_act' | 'per_shot' | 'single_full';
        const autoSpeedAlign = req.query.autoSpeedAlign !== '0';
        const durationSec = Number(req.query.durationSec) || 8;
        const width = Number(req.query.width) || 720;
        const height = Number(req.query.height) || 1280;
        if (!projectId || !targetId) {
          res.status(400).json({ ok: false, error: '缺少 projectId 或 targetId' });
          return;
        }
        const saved = saveHarvestedClipToDiskCache(__dirname, {
          projectId,
          clipId: clipId || undefined,
          replaceByTarget,
          assignedTargetId: targetId,
          fileName,
          topology,
          autoSpeedAlign,
          naturalDurationSec: durationSec,
          width,
          height,
          buffer: buf,
        });
        res.status(200).json({ ok: true, entry: saved });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '写入分镜持久仓失败';
        res.status(500).json({ ok: false, error: msg });
      }
    }
  );

  app.use(express.json({ limit: '64mb' }));

  // Ensure auto_audio/ hot-folder exists and sweep stale >45m temp render buffers on boot
  getHubAutoAudioDir(__dirname);
  pruneStaleHubTempFiles();

  // Win11 本地枢纽环境状态、FFmpeg 显卡硬件编码探测与 auto_audio + Downloads 最新音视频扫描
  app.get('/api/hub/status', async (req: Request, res: Response) => {
    const force = req.query.refresh === '1';
    const ffmpeg = await probeLocalFfmpegCapabilities(force);
    const recentDownloadsMedia = scanRecentDownloadsMedia(20, __dirname);
    res.status(200).json({
      ok: true,
      hubVersion: APP_VERSION,
      platform: process.platform,
      ffmpeg,
      outputRootDir: getHubOutputRootDir(__dirname),
      autoAudioDir: getHubAutoAudioDir(__dirname),
      downloadsDir: getUserDownloadsDir(__dirname),
      latestBlueprintSeq: hubBlueprintState.seq,
      latestBlueprintTitle: hubBlueprintState.title,
      latestBlueprintSource: hubBlueprintState.source,
      recentDownloadsMedia,
    });
  });


  // v7.0.3 查询与读取本地已持久化的分镜原片（支持刷新页面/重启服务后仅调音量极速重新合成）
  app.get('/api/hub/harvest-cache/list', (req: Request, res: Response) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : '';
    const manifest = listHarvestedClipsFromDiskCache(__dirname, projectId);
    res.status(200).json({
      ok: true,
      hasCache: Boolean(manifest && manifest.clips.length > 0),
      manifest,
    });
  });

  app.get('/api/hub/harvest-cache/file', (req: Request, res: Response) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : '';
    const storedFile = typeof req.query.file === 'string' ? req.query.file.trim() : '';
    const foundPath = resolveHarvestedClipDiskPath(__dirname, projectId, storedFile);
    if (!foundPath) {
      res.status(404).json({ ok: false, error: '未找到已缓存的分镜视频文件' });
      return;
    }
    res.sendFile(foundPath);
  });

  app.post('/api/hub/harvest-cache/sync-manifest', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      projectId?: string;
      topology?: 'per_act' | 'per_shot' | 'single_full';
      autoSpeedAlign?: boolean;
      items?: Array<{ clipId: string; assignedTargetId: string; fileName?: string }>;
    };
    const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
    if (!projectId) {
      res.status(400).json({ ok: false, error: '缺少 projectId' });
      return;
    }
    const topology =
      body.topology === 'per_act' || body.topology === 'single_full' ? body.topology : 'per_shot';
    const manifest = syncHarvestedClipsManifestInDiskCache(__dirname, {
      projectId,
      topology,
      autoSpeedAlign: body.autoSpeedAlign,
      items: Array.isArray(body.items) ? body.items : [],
    });
    res.status(200).json({ ok: true, manifest });
  });

  app.post('/api/hub/harvest-cache/clear', (req: Request, res: Response) => {
    const body = (req.body || {}) as { projectId?: string };
    const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
    const cleared = clearHarvestedClipsDiskCache(__dirname, projectId);
    res.status(200).json({ ok: true, cleared });
  });

  app.get('/api/hub/project-outputs', (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const outputs = scanProjectRenderedOutputs(__dirname, title, 5);
    res.status(200).json({ ok: true, outputs });
  });


  // 接收来自 Gemini 聊天页面（通过 v5.0 浏览器扩展一键接单推送）的全案制片蓝图 JSON
  app.post('/api/hub/push-blueprint', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    let rawJson = '';
    if (typeof body.rawJson === 'string' && body.rawJson.trim()) {
      rawJson = body.rawJson.trim();
    } else if (body.project && typeof body.project === 'object') {
      rawJson = JSON.stringify(body.project, null, 2);
    }

    if (!rawJson || !rawJson.includes('"shots"')) {
      res.status(400).json({ ok: false, error: '推送的蓝图缺少有效的 shots 分镜数组' });
      return;
    }

    let parsedTitle = 'Gemini 推送工程';
    try {
      const clean = rawJson
        .replace(/^```(?:json)?/i, '')
        .replace(/```$/i, '')
        .trim();
      const obj = JSON.parse(clean) as { title?: string; topic?: string };
      parsedTitle = obj.title || obj.topic || parsedTitle;
    } catch {
      // Keep fallback title; frontend parseAndValidateProjectJson performs full tolerant parsing
    }

    hubBlueprintState = {
      seq: hubBlueprintState.seq + 1,
      rawJson,
      title: parsedTitle,
      source: typeof body.source === 'string' ? body.source : 'gemini-chat-extension',
      autoSynthesizeVoice: body.autoSynthesizeVoice !== false,
      pushedAt: new Date().toISOString(),
    };

    try {
      const outRoot = getHubOutputRootDir(__dirname);
      fs.writeFileSync(
        path.join(outRoot, '_latest_gemini_blueprint.json'),
        rawJson,
        'utf8'
      );
    } catch {
      // Ignore optional snapshot write errors
    }

    res.status(200).json({
      ok: true,
      seq: hubBlueprintState.seq,
      title: hubBlueprintState.title,
      pushedAt: hubBlueprintState.pushedAt,
    });
  });

  // 前端工作台实时轮询拉取来自 Gemini 操盘手的最新蓝图
  app.get('/api/hub/pull-blueprint', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      ...hubBlueprintState,
    });
  });

  // v6.1 智能匹配当前工程的配音 (.wav) 与配乐 (.mp3)（优先扫描项目内 auto_audio/，其次扫描系统 Downloads/ 并自动归档备份至 auto_audio/）
  app.get('/api/hub/auto-match-audio', (req: Request, res: Response) => {
    const projectTitle = typeof req.query.title === 'string' ? req.query.title : '';
    const narrationFile = typeof req.query.narrationFile === 'string' ? req.query.narrationFile : '';
    const bgmFile = typeof req.query.bgmFile === 'string' ? req.query.bgmFile : '';
    const rawKw = typeof req.query.keywords === 'string' ? req.query.keywords : '';
    const keywords = rawKw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const matched = matchProjectAudioFiles(__dirname, {
      projectTitle,
      narrationFile,
      bgmFile,
      keywords,
    });
    res.status(200).json({
      ok: true,
      ...matched,
    });
  });

  // v6.2 接收扩展 chrome.downloads 捕获的浏览器实际保存路径，直接跨盘安全剪切 (Cut/Move) 到 auto_audio/，零残留！
  app.post('/api/hub/ingest-downloaded-audio', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const fullSourcePath = typeof body.fullSourcePath === 'string' ? body.fullSourcePath : '';
      const fromGeminiOrigin = Boolean(body.fromGeminiOrigin);
      const projectTitle =
        typeof body.projectTitle === 'string' && body.projectTitle
          ? body.projectTitle
          : hubBlueprintState.title;
      const narrationFile = typeof body.narrationFile === 'string' ? body.narrationFile : '';
      const bgmFile = typeof body.bgmFile === 'string' ? body.bgmFile : '';
      const keywords = Array.isArray(body.keywords)
        ? body.keywords.map((k) => String(k).trim()).filter(Boolean)
        : [];

      const result = await ingestBrowserDownloadedAudio(__dirname, {
        fullSourcePath,
        fromGeminiOrigin,
        projectTitle,
        narrationFile,
        bgmFile,
        keywords,
      });
      res.status(200).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '剪切吸纳下载音轨失败';
      res.status(500).json({ ok: false, moved: false, error: msg });
    }
  });

  // 从 auto_audio/ 或任意已探测浏览器下载目录安全读取配音 (.wav) 或 Lyria 配乐 (.mp3/.mp4)
  app.get('/api/hub/download-file', (req: Request, res: Response) => {
    const rawName = typeof req.query.name === 'string' ? req.query.name : '';
    const source = typeof req.query.source === 'string' ? req.query.source : '';
    const safeBase = path.basename(rawName);
    if (!safeBase || safeBase !== rawName) {
      res.status(400).json({ ok: false, error: '非法文件名' });
      return;
    }
    const autoPath = path.join(getHubAutoAudioDir(__dirname), safeBase);
    const dlPaths = getCandidateBrowserDownloadDirs(__dirname).map((d) => path.join(d, safeBase));
    const orderedPaths =
      source === 'downloads' ? [...dlPaths, autoPath] : [autoPath, ...dlPaths];
    const foundPath = orderedPaths.find((p) => fs.existsSync(p));
    if (!foundPath) {
      res.status(404).json({ ok: false, error: `在 auto_audio 或浏览器下载目录未找到文件：${safeBase}` });
      return;
    }
    res.sendFile(foundPath);
  });

  // v6.8 异步非阻塞 FFmpeg 压制作业（立即返回 jobId + 毫秒级实时进度轮询 + 支持随时取消 + 支持浏览器直接另存成片 MP4）
  app.post('/api/hub/render-job/start', (req: Request, res: Response) => {
    try {
      const payload = (req.body || {}) as FfmpegMasterRenderRequest;
      const snapshot = startFfmpegMasterRenderJob(__dirname, payload);
      res.status(200).json({
        ok: true,
        ...snapshot,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '启动本地 FFmpeg 压制作业失败';
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.get('/api/hub/render-job/status', (req: Request, res: Response) => {
    const jobId = typeof req.query.jobId === 'string' ? req.query.jobId.trim() : undefined;
    const snap = getFfmpegRenderJobStatus(jobId || undefined);
    if (!snap) {
      res.status(200).json({ ok: true, hasJob: false });
      return;
    }
    res.status(200).json({
      ok: true,
      hasJob: true,
      ...snap,
    });
  });

  app.post('/api/hub/render-job/cancel', (req: Request, res: Response) => {
    const body = (req.body || {}) as { jobId?: string };
    const cancelled = cancelFfmpegRenderJob(body.jobId);
    res.status(200).json({ ok: true, cancelled });
  });

  app.get('/api/hub/download-output-mp4', (req: Request, res: Response) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    if (!rawPath) {
      res.status(400).json({ ok: false, error: '缺少成片文件路径' });
      return;
    }
    const outRoot = path.resolve(getHubOutputRootDir(__dirname));
    const resolved = path.resolve(rawPath);
    if (
      !resolved.toLowerCase().startsWith(outRoot.toLowerCase() + path.sep.toLowerCase()) ||
      !/\.mp4$/i.test(resolved) ||
      !fs.existsSync(resolved)
    ) {
      res.status(404).json({ ok: false, error: '未在 output 目录内找到对应成片 MP4 文件' });
      return;
    }
    res.download(resolved, path.basename(resolved));
  });

  // Win11 本地原生硬件加速 FFmpeg 1080p H.264 MP4 母带同步压制路由（保留完整向下兼容）
  app.post('/api/hub/render-ffmpeg-mp4', async (req: Request, res: Response) => {
    try {
      const payload = (req.body || {}) as FfmpegMasterRenderRequest;
      const result = await renderMasterMp4WithLocalFfmpeg(__dirname, payload);
      res.status(200).json({
        ok: true,
        ...result,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '本地 FFmpeg 压制失败';
      res.status(500).json({ ok: false, error: msg });
    }
  });

  // 一键在 Windows 11 资源管理器中打开成片文件夹 (output/) 或音轨自动挂载仓 (auto_audio/)
  app.post('/api/hub/open-folder', (req: Request, res: Response) => {
    const body = (req.body || {}) as { targetPath?: string; kind?: 'output' | 'auto_audio' };
    const target =
      body.kind === 'auto_audio'
        ? getHubAutoAudioDir(__dirname)
        : typeof body.targetPath === 'string' && body.targetPath.trim()
        ? body.targetPath.trim()
        : getHubOutputRootDir(__dirname);
    const opened = openPathInOsExplorer(target);
    res.status(200).json({ ok: opened, targetPath: target });
  });

  /**
   * 旗舰通道：Gemini 3.8 Flash TTS / Flash Lite TTS 服务端安全代理
   * 支持全部 30 款官方神经音色 + 18 大多场景导演语气指令预设 + 免费日配额智能无感切换
   */
  app.post('/api/tts-gemini', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    const rawModel = typeof body.model === 'string' ? body.model.trim() : 'gemini-3.8-flash-tts';
    const rawVoice = typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Charon';
    const rawPace = typeof body.pace === 'string' ? body.pace.trim() : 'standard';
    const rawToneStyle =
      typeof body.toneStyleDirective === 'string' ? body.toneStyleDirective.trim().slice(0, 360) : '';
    const rawCustomStyle =
      typeof body.customStyle === 'string' ? body.customStyle.trim().slice(0, 240) : '';

    if (!rawText) {
      res.status(400).json({ error: '缺少待合成的中文旁白文本 (text)' });
      return;
    }

    const model = (
      VALID_GEMINI_TTS_MODELS.has(rawModel) ? rawModel : 'gemini-3.8-flash-tts'
    ) as 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
    const voiceName = VALID_GEMINI_VOICES.has(rawVoice) ? rawVoice : 'Charon';
    const pace = rawPace === 'brisk' ? 'brisk' : 'standard';
    const clampedText = rawText.slice(0, 1200);
    const stylePrompt = buildGeminiDocumentaryStylePrompt(
      voiceName,
      pace,
      rawToneStyle,
      rawCustomStyle
    );

    const hashKey = crypto
      .createHash('sha256')
      .update(`${model}|${voiceName}|${stylePrompt}|${clampedText}`)
      .digest('hex');

    const cachedWav = readDiskCachedWav(hashKey);
    if (cachedWav) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(cachedWav.byteLength));
      res.setHeader('X-TTS-Cache', 'HIT');
      res.setHeader('X-TTS-Model-Used', model);
      res.status(200).send(cachedWav);
      return;
    }

    const client = getTtsAi();
    if (!client) {
      res.status(403).json({
        error:
          '服务端未检测到 GEMINI_API_KEY，请在 AI Studio 右上角 Settings > Secrets 面板检查或关联您的 API Key。',
      });
      return;
    }

    try {
      const { wavBuffer, modelUsed } = await generateGeminiTtsWavWithRetry({
        client,
        requestedModel: model,
        voiceName,
        stylePrompt,
        text: clampedText,
      });

      writeDiskCachedWav(hashKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(wavBuffer.byteLength));
      res.setHeader('X-TTS-Cache', 'MISS');
      res.setHeader('X-TTS-Model-Used', modelUsed);
      res.status(200).send(wavBuffer);
    } catch (err) {
      const status = extractHttpStatus(err);
      const rawMsg = err instanceof Error ? err.message : 'Gemini 语音合成请求失败';

      if (status === 401 || status === 403 || rawMsg.includes('API_KEY_INVALID')) {
        res.status(status === 401 ? 401 : 403).json({
          error:
            'Gemini API 密钥校验未通过，请在 AI Studio 的 Settings > Secrets 面板检查或选择有效的 GEMINI_API_KEY。',
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error: formatTts429Diagnostic(err),
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: `Gemini 3.8 TTS 合成失败：${rawMsg}`,
      });
    }
  });

  /**
   * 免费无限神经主力通道：Edge ReadAloud 24kHz 96kbps 广播级中文神经语音（零 API Key · 无每日 10 次限额）
   * 完整映射工作台全部 30 款主播角色（云扬/云健/云希/云夏/晓晓/晓伊 + SSML 基频语速韵律控制）与 18 款导演语气预设
   */
  app.post('/api/tts-edge-neural', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    const rawVoice = typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Charon';
    const rawPace = typeof body.pace === 'string' ? body.pace.trim() : 'standard';
    const rawTonePresetId =
      typeof body.tonePresetId === 'string' ? body.tonePresetId.trim() : 'bbc_nature_epic';

    if (!rawText) {
      res.status(400).json({ error: '缺少待合成的中文旁白文本 (text)' });
      return;
    }

    const voiceName = VALID_GEMINI_VOICES.has(rawVoice) ? rawVoice : 'Charon';
    const pace = rawPace === 'brisk' ? 'brisk' : 'standard';
    const clampedText = rawText.slice(0, 1400);

    const hashKey = `edge_neural_${crypto
      .createHash('sha256')
      .update(`${voiceName}|${pace}|${rawTonePresetId}|${clampedText}`)
      .digest('hex')}`;

    const cachedMp3 = readDiskCachedWav(hashKey);
    if (cachedMp3) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(cachedMp3.byteLength));
      res.setHeader('X-TTS-Cache', 'HIT');
      res.setHeader('X-TTS-Model-Used', 'edge-neural-free-tts');
      res.status(200).send(cachedMp3);
      return;
    }

    try {
      const { mp3Buffer, edgeVoice } = await synthesizeEdgeNeuralMp3WithRetry({
        text: clampedText,
        voiceName,
        pace,
        tonePresetId: rawTonePresetId,
      });

      writeDiskCachedWav(hashKey, mp3Buffer);

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(mp3Buffer.byteLength));
      res.setHeader('X-TTS-Cache', 'MISS');
      res.setHeader('X-TTS-Model-Used', `edge-neural:${edgeVoice}`);
      res.status(200).send(mp3Buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Edge 免费神经配音请求失败';
      res.status(502).json({
        error: `Edge 24kHz 免费神经配音合成失败：${msg}`,
      });
    }
  });

  /**
   * 备用通道：免密钥基础中文朗读路由（仅供离线/无配额应急切换）
   */
  app.get('/api/tts-zh', async (req: Request, res: Response) => {
    const rawText = typeof req.query.text === 'string' ? req.query.text.trim() : '';
    const rawSpeed = typeof req.query.speed === 'string' ? req.query.speed.trim() : '1';
    const speedParam = rawSpeed === '0.24' || rawSpeed === 'slow' ? '0.24' : '1';

    if (!rawText) {
      res.status(400).json({ error: 'Missing required query parameter: text' });
      return;
    }

    const clampedText = rawText.slice(0, 200);
    try {
      const mp3Buf = await fetchGoogleTranslateTtsMp3(clampedText, speedParam);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(mp3Buf.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(mp3Buf);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown TTS proxy error';
      res.status(502).json({ error: msg });
    }
  });

  /**
   * 可选直连通道：Lyria 3.5 / Lyria 3 Pro 完整长曲配乐服务端生成路由（避开 30s Clip 与已废弃的 Lyria RealTime）
   * 注：外部 API 调用需绑定计费密钥（$0.08/首）；若使用免费密钥触发 429/403，清晰引导用户使用 AI Studio 网页 Playground 零账单免费生成。
   */
  app.post('/api/bgm-lyria', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!rawPrompt) {
      res.status(400).json({ error: '缺少配乐生成提示词 (prompt)' });
      return;
    }

    const clampedPrompt = rawPrompt.slice(0, 1600);
    const hashKey = `lyria_bgm_${crypto
      .createHash('sha256')
      .update(clampedPrompt)
      .digest('hex')}`;

    const cachedBuf = readDiskCachedWav(hashKey);
    if (cachedBuf) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(cachedBuf.byteLength));
      res.setHeader('X-BGM-Cache', 'HIT');
      res.status(200).send(cachedBuf);
      return;
    }

    const client = getMusicAi();
    if (!client) {
      res.status(403).json({
        error:
          '服务端未检测到 GEMINI_API_KEY。推荐直接点击「复制提示词」前往 AI Studio 网页版选 Lyria 3.5 使用每日免费额度零账单生成 MP3 后拖入本槽位！',
      });
      return;
    }

    const invokeLyriaStream = async (
      modelId: string
    ): Promise<{ audioBuf: Buffer; mimeType: string; modelUsed: string }> => {
      const stream = await client.models.generateContentStream({
        model: modelId,
        contents: clampedPrompt,
      });

      const chunks: Buffer[] = [];
      let mimeType = 'audio/mpeg';

      for await (const chunk of stream) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.thought) continue;
          if (part.inlineData?.data) {
            if (chunks.length === 0 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            chunks.push(Buffer.from(part.inlineData.data, 'base64'));
          }
        }
      }

      const audioBuf = Buffer.concat(chunks);
      if (audioBuf.byteLength < 256) {
        throw new Error(`Lyria (${modelId}) 未返回有效音频流`);
      }
      return { audioBuf, mimeType, modelUsed: modelId };
    };

    try {
      // 官方完整长曲模型 lyria-3-pro-preview（单首约 2分30秒~3分钟，避开仅 30s 的 lyria-3-clip-preview）
      const result = await invokeLyriaStream('lyria-3-pro-preview');

      writeDiskCachedWav(hashKey, result.audioBuf);
      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Length', String(result.audioBuf.byteLength));
      res.setHeader('X-BGM-Model-Used', result.modelUsed);
      res.status(200).send(result.audioBuf);
    } catch (err) {
      const status = extractHttpStatus(err);
      const rawMsg = err instanceof Error ? err.message : 'Lyria 配乐生成请求失败';

      if (status === 429 || status === 403 || status === 401) {
        res.status(status).json({
          error:
            'Lyria Pro 完整长曲 API 无 Free Tier 免费层（$0.08/首，可由 Ultra 20x 会员每月自带的 $100 Google Cloud / Gemini API 赠金全额抵扣）：请在右上角 Settings > Secrets 切换至绑定了 Ultra $100 赠金计费项目的 API Key 即可全自动生曲；或点「复制 Lyria 词」去 AI Studio 网页 Playground 享每日免费配额生成 MP3 后拖入槽位。',
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: `Lyria 配乐生成失败：${rawMsg}`,
      });
    }
  });

  /**
   * AI 全案制片蓝图总规划路由：
   * 根据用户设定的主题、时长与预设矩阵，一次性调用 Gemini 4 Hydrogen（超限时自动无缝回退至 Gemini 3.5 Flash Lite）
   * 生成包含「一致性主体池 + 全片分镜脚本 + 中文神经配音选角 (voicePlan) + 动态多母题回旋穿插配乐排期 (bgmPlan)」的 v2 全案蓝图 JSON。
   */
  app.post('/api/plan-blueprint', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawDirectorPrompt =
      typeof body.directorPrompt === 'string' ? body.directorPrompt.trim() : '';

    if (!rawDirectorPrompt) {
      res.status(400).json({ error: '缺少全案规划导演指令 (directorPrompt)' });
      return;
    }

    const client = getPlannerAi();
    if (!client) {
      res.status(403).json({
        error:
          '服务端未检测到 GEMINI_API_KEY，请在 AI Studio 右上角 Settings > Secrets 面板检查或关联 API Key，或直接粘贴全案蓝图 JSON 导入。',
      });
      return;
    }

    const clampedPrompt = rawDirectorPrompt.slice(0, 32_000);
    const systemInstruction =
      'You are an executive film director, Google Flow (Veo) storyboard architect, Gemini 3.8 Mandarin voice director, and Lyria 3.5 symphonic composer. ' +
      'Output strictly a single valid JSON object matching the requested v2 Full-Production Blueprint schema (projectId, title, topic, synopsis, totalDurationSec, estimatedWordCount, voicePlan, bgmPlan with multi-motif interleaving/reprise when multi-act, ingredients, and shots). ' +
      'Never wrap output in markdown prose outside JSON, and ensure every shot slot matches the requested actIndex, shotIndexInAct, flowAction, and durationSec.';

    const invokePlanner = async (
      targetModel: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite'
    ): Promise<{ jsonText: string; modelUsed: string }> => {
      const response = await client.models.generateContent({
        model: targetModel,
        contents: clampedPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
        },
      });
      const jsonText = (response.text ?? '').trim();
      if (!jsonText || !jsonText.includes('"shots"')) {
        throw new Error(`模型 (${targetModel}) 返回的全案蓝图 JSON 不完整`);
      }
      return { jsonText, modelUsed: targetModel };
    };

    try {
      let result: { jsonText: string; modelUsed: string };
      try {
        result = await invokePlanner('gemini-4-hydrogen');
      } catch (primaryErr) {
        const st = extractHttpStatus(primaryErr);
        if (st === 429 || st >= 500) {
          result = await invokePlanner('gemini-3.5-flash-lite');
        } else {
          throw primaryErr;
        }
      }

      res.status(200).json(result);
    } catch (err) {
      const status = extractHttpStatus(err);
      const rawMsg = err instanceof Error ? err.message : 'AI 全案规划失败';

      if (status === 401 || status === 403 || rawMsg.includes('API_KEY_INVALID')) {
        res.status(status === 401 ? 401 : 403).json({
          error:
            'Gemini API 密钥校验未通过，请在 AI Studio 的 Settings > Secrets 面板检查或选择有效的 GEMINI_API_KEY。',
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            '当前免费额度请求频率已达上限 (429)，可稍后重试、在 Settings > Secrets 绑定计费密钥，或直接把右侧导演指令粘贴到对话中生成全案 JSON 后一键导入。',
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: `AI 全案蓝图生成失败：${rawMsg}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Flow Studio v${APP_VERSION} Server] Running on http://127.0.0.1:${PORT}`);
  });
  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[Flow Studio v${APP_VERSION}] 端口 ${PORT} 已被另一个实例占用。若旧版服务已在运行，可直接访问 http://127.0.0.1:${PORT}，或使用 2_启动_FlowStudio本地全自动中枢.bat 自动热切换。`
      );
      process.exit(0);
    }
    console.error(`[Flow Studio v${APP_VERSION}] Server listen error:`, err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('[Flow Studio Server] Fatal startup error:', err);
  process.exit(1);
});
