import crypto from 'node:crypto';
import https from 'node:https';

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION = '143.0.3650.75';
const WIN_EPOCH_OFFSET_SEC = 11644473600;
const EDGE_WS_HOST = 'api.msedgeservices.com';

export interface EdgeVoiceMapping {
  edgeVoice: string;
  edgeVoiceLabelZh: string;
  baseRatePct: number;
  basePitchHz: number;
}

/**
 * 将工作台全部 30 款主播角色映射至 Microsoft Edge ReadAloud 24kHz 广播级普通话神经音色 + 精细声学基频/语速偏置
 * 零 API Key、零每日 10 次配额限制、100% 免费高自然度神经网络合成
 */
export const EDGE_NEURAL_VOICE_MAP: Record<string, EdgeVoiceMapping> = {
  // 男低音组 (6)
  Charon: {
    edgeVoice: 'zh-CN-YunyangNeural',
    edgeVoiceLabelZh: '云扬 · 央视纪录片浑厚男低音',
    baseRatePct: 3,
    basePitchHz: -2,
  },
  Orus: {
    edgeVoice: 'zh-CN-YunyangNeural',
    edgeVoiceLabelZh: '云扬 · 庄重史诗深沉男低音',
    baseRatePct: -2,
    basePitchHz: -5,
  },
  Enceladus: {
    edgeVoice: 'zh-CN-YunxiNeural',
    edgeVoiceLabelZh: '云希 · 温润深夜电台男低音',
    baseRatePct: -4,
    basePitchHz: -4,
  },
  Algenib: {
    edgeVoice: 'zh-CN-YunjianNeural',
    edgeVoiceLabelZh: '云健 · 硬朗沧桑纪实男低音',
    baseRatePct: 0,
    basePitchHz: -4,
  },
  Iapetus: {
    edgeVoice: 'zh-CN-YunyangNeural',
    edgeVoiceLabelZh: '云扬 · 权威新闻专题男播音',
    baseRatePct: 5,
    basePitchHz: 0,
  },
  Umbriel: {
    edgeVoice: 'zh-CN-YunyangNeural',
    edgeVoiceLabelZh: '云扬 · 幽深宇宙悬疑男低音',
    baseRatePct: -3,
    basePitchHz: -6,
  },

  // 男中音组 (6)
  Fenrir: {
    edgeVoice: 'zh-CN-YunjianNeural',
    edgeVoiceLabelZh: '云健 · 激昂大片预告硬核男中音',
    baseRatePct: 6,
    basePitchHz: -1,
  },
  Rasalgethi: {
    edgeVoice: 'zh-CN-YunyangNeural',
    edgeVoiceLabelZh: '云扬 · 博学儒雅学者男中音',
    baseRatePct: 4,
    basePitchHz: 1,
  },
  Algieba: {
    edgeVoice: 'zh-CN-YunxiNeural',
    edgeVoiceLabelZh: '云希 · 旗舰科技发布会男中音',
    baseRatePct: 5,
    basePitchHz: -1,
  },
  Alnilam: {
    edgeVoice: 'zh-CN-YunjianNeural',
    edgeVoiceLabelZh: '云健 · 坚定超级工程男中音',
    baseRatePct: 4,
    basePitchHz: 0,
  },
  Schedar: {
    edgeVoice: 'zh-TW-YunJheNeural',
    edgeVoiceLabelZh: '云哲 · 温润知性台湾人文男中音',
    baseRatePct: 2,
    basePitchHz: 0,
  },
  Gacrux: {
    edgeVoice: 'zh-CN-YunyangNeural',
    edgeVoiceLabelZh: '云扬 · 醇和智者导读男中音',
    baseRatePct: -1,
    basePitchHz: -3,
  },

  // 阳光活力男声组 (4)
  Puck: {
    edgeVoice: 'zh-CN-YunxiNeural',
    edgeVoiceLabelZh: '云希 · 明快爆款科普UP主男声',
    baseRatePct: 9,
    basePitchHz: 2,
  },
  Sadachbia: {
    edgeVoice: 'zh-CN-YunxiaNeural',
    edgeVoiceLabelZh: '云夏 · 灵动趣味冷知识青年男声',
    baseRatePct: 8,
    basePitchHz: 0,
  },
  Zubenelgenubi: {
    edgeVoice: 'zh-CN-YunxiNeural',
    edgeVoiceLabelZh: '云希 · 松弛数码测评男声',
    baseRatePct: 4,
    basePitchHz: 0,
  },
  Sadaltager: {
    edgeVoice: 'zh-CN-YunxiNeural',
    edgeVoiceLabelZh: '云希 · 亲和导师精讲男声',
    baseRatePct: 3,
    basePitchHz: 1,
  },

  // 知性温润女中音组 (6)
  Kore: {
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    edgeVoiceLabelZh: '晓晓 · 知性沉稳科学纪录片女中音',
    baseRatePct: 2,
    basePitchHz: -2,
  },
  Aoede: {
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    edgeVoiceLabelZh: '晓晓 · 优雅博物馆导览女中音',
    baseRatePct: -2,
    basePitchHz: -1,
  },
  Vindemiatrix: {
    edgeVoice: 'zh-TW-HsiaoChenNeural',
    edgeVoiceLabelZh: '晓臻 · 温柔治愈台湾散文女中音',
    baseRatePct: -2,
    basePitchHz: -1,
  },
  Sulafat: {
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    edgeVoiceLabelZh: '晓晓 · 温暖健康生活女中音',
    baseRatePct: 1,
    basePitchHz: 0,
  },
  Callirrhoe: {
    edgeVoice: 'zh-TW-HsiaoYuNeural',
    edgeVoiceLabelZh: '晓雨 · 清新松弛地理漫游女声',
    baseRatePct: 1,
    basePitchHz: 0,
  },
  Erinome: {
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    edgeVoiceLabelZh: '晓晓 · 清澈理性学术百科女声',
    baseRatePct: 5,
    basePitchHz: 1,
  },

  // 清亮灵动女声组 (8)
  Zephyr: {
    edgeVoice: 'zh-CN-XiaoyiNeural',
    edgeVoiceLabelZh: '晓伊 · 明朗清澈前沿科技女声',
    baseRatePct: 5,
    basePitchHz: 0,
  },
  Leda: {
    edgeVoice: 'zh-CN-XiaoyiNeural',
    edgeVoiceLabelZh: '晓伊 · 清甜灵动奇幻故事女声',
    baseRatePct: 6,
    basePitchHz: 4,
  },
  Achernar: {
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    edgeVoiceLabelZh: '晓晓 · 婉转古典东方国风女声',
    baseRatePct: -3,
    basePitchHz: 1,
  },
  Despina: {
    edgeVoice: 'zh-CN-XiaoyiNeural',
    edgeVoiceLabelZh: '晓伊 · 丝滑干练资讯快报女主播',
    baseRatePct: 10,
    basePitchHz: 0,
  },
  Autonoe: {
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    edgeVoiceLabelZh: '晓晓 · 明亮自信品牌 TVC 女声',
    baseRatePct: 2,
    basePitchHz: 0,
  },
  Laomedeia: {
    edgeVoice: 'zh-CN-liaoning-XiaobeiNeural',
    edgeVoiceLabelZh: '晓北 · 东北亲和美食民俗女声',
    baseRatePct: 4,
    basePitchHz: 1,
  },
  Pulcherrima: {
    edgeVoice: 'zh-CN-XiaoyiNeural',
    edgeVoiceLabelZh: '晓伊 · 清脆犀利影视拉片女声',
    baseRatePct: 8,
    basePitchHz: -1,
  },
  Achird: {
    edgeVoice: 'zh-CN-XiaoyiNeural',
    edgeVoiceLabelZh: '晓伊 · 亲切儿童绘本故事女声',
    baseRatePct: 1,
    basePitchHz: 2,
  },
};

const TONE_PROSODY_DELTAS: Record<string, { rateDeltaPct: number; pitchDeltaHz: number }> = {
  bbc_nature_epic: { rateDeltaPct: 0, pitchDeltaHz: -1 },
  cosmos_mystery: { rateDeltaPct: -4, pitchDeltaHz: -2 },
  fast_hardcore_sci: { rateDeltaPct: 7, pitchDeltaHz: 1 },
  history_civilization: { rateDeltaPct: -3, pitchDeltaHz: -2 },
  blockbuster_trailer: { rateDeltaPct: 4, pitchDeltaHz: -1 },
  true_crime_suspense: { rateDeltaPct: -2, pitchDeltaHz: -3 },
  film_commentary: { rateDeltaPct: 5, pitchDeltaHz: 0 },
  late_night_healing: { rateDeltaPct: -6, pitchDeltaHz: -2 },
  travel_poetic: { rateDeltaPct: -3, pitchDeltaHz: 0 },
  guofeng_classic: { rateDeltaPct: -4, pitchDeltaHz: 0 },
  tech_keynote: { rateDeltaPct: 3, pitchDeltaHz: 1 },
  news_anchor: { rateDeltaPct: 6, pitchDeltaHz: 0 },
  tvc_luxury: { rateDeltaPct: -1, pitchDeltaHz: -1 },
  viral_hook: { rateDeltaPct: 9, pitchDeltaHz: 2 },
  lifestyle_review: { rateDeltaPct: 3, pitchDeltaHz: 1 },
  wuxia_fantasy: { rateDeltaPct: 4, pitchDeltaHz: 0 },
  kids_story: { rateDeltaPct: -1, pitchDeltaHz: 2 },
  course_mentor: { rateDeltaPct: 1, pitchDeltaHz: 0 },
  custom_only: { rateDeltaPct: 0, pitchDeltaHz: 0 },
};

let serverClockSkewSec = 0;

export function escapeSsmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function computeSecMsGecToken(nowEpochSec: number): string {
  let ticks = Math.floor(nowEpochSec + serverClockSkewSec) + WIN_EPOCH_OFFSET_SEC;
  ticks -= ticks % 300;
  const strToHash = `${(ticks * 1e7).toFixed(0)}${TRUSTED_CLIENT_TOKEN}`;
  return crypto.createHash('sha256').update(strToHash, 'ascii').digest('hex').toUpperCase();
}

export function resolveEdgeNeuralProsody(params: {
  voiceName: string;
  pace: string;
  tonePresetId?: string;
}): {
  edgeVoice: string;
  edgeVoiceLabelZh: string;
  xmlLang: string;
  rateAttr: string;
  pitchAttr: string;
} {
  const mapping = EDGE_NEURAL_VOICE_MAP[params.voiceName] || EDGE_NEURAL_VOICE_MAP.Charon;
  const toneDelta = TONE_PROSODY_DELTAS[params.tonePresetId || ''] || {
    rateDeltaPct: 0,
    pitchDeltaHz: 0,
  };
  const paceDeltaPct = params.pace === 'brisk' ? 10 : 0;

  const finalRate = Math.max(-25, Math.min(35, mapping.baseRatePct + toneDelta.rateDeltaPct + paceDeltaPct));
  const finalPitch = Math.max(-15, Math.min(15, mapping.basePitchHz + toneDelta.pitchDeltaHz));

  const rateAttr = `${finalRate >= 0 ? '+' : ''}${finalRate}%`;
  const pitchAttr = `${finalPitch >= 0 ? '+' : ''}${finalPitch}Hz`;
  const langParts = mapping.edgeVoice.split('-');
  const xmlLang = langParts.length >= 2 ? `${langParts[0]}-${langParts[1]}` : 'zh-CN';

  return {
    edgeVoice: mapping.edgeVoice,
    edgeVoiceLabelZh: mapping.edgeVoiceLabelZh,
    xmlLang,
    rateAttr,
    pitchAttr,
  };
}

export function buildEdgeNeuralSsml(params: {
  text: string;
  voiceName: string;
  pace: string;
  tonePresetId?: string;
}): { ssml: string; edgeVoice: string; edgeVoiceLabelZh: string } {
  const { edgeVoice, edgeVoiceLabelZh, xmlLang, rateAttr, pitchAttr } = resolveEdgeNeuralProsody(params);
  const safeText = escapeSsmlText(params.text);
  const ssml =
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xmlLang}">` +
    `<voice name="${edgeVoice}">` +
    `<prosody rate="${rateAttr}" pitch="${pitchAttr}">${safeText}</prosody>` +
    `</voice>` +
    `</speak>`;
  return { ssml, edgeVoice, edgeVoiceLabelZh };
}

function encodeMaskedWsTextFrame(str: string): Buffer {
  const payload = Buffer.from(str, 'utf8');
  const mask = crypto.randomBytes(4);
  let header: Buffer;
  if (payload.length < 126) {
    header = Buffer.from([0x81, 0x80 | payload.length]);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  const masked = Buffer.alloc(payload.length);
  for (let i = 0; i < payload.length; i++) {
    masked[i] = payload[i] ^ mask[i & 3];
  }
  return Buffer.concat([header, mask, masked]);
}

function synthesizeEdgeNeuralMp3Once(ssml: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const nowSec = Math.floor(Date.now() / 1000);
    const gec = computeSecMsGecToken(nowSec);
    const connId = crypto.randomUUID().replace(/-/g, '');
    const muid = crypto.randomBytes(16).toString('hex').toUpperCase();
    const wsPath =
      `/tts/cognitiveservices/websocket/v1?Ocp-Apim-Subscription-Key=${TRUSTED_CLIENT_TOKEN}` +
      `&ConnectionId=${connId}&Sec-MS-GEC=${gec}&Sec-MS-GEC-Version=1-${CHROMIUM_FULL_VERSION}`;

    let settled = false;
    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    };
    const finishOk = (buf: Buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(buf);
    };

    const req = https.request({
      hostname: EDGE_WS_HOST,
      port: 443,
      path: wsPath,
      method: 'GET',
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'),
        Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        Cookie: `muid=${muid};`,
        'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/${CHROMIUM_FULL_VERSION}`,
        Pragma: 'no-cache',
        'Cache-Control': 'no-cache',
      },
    });

    const timer = setTimeout(() => {
      req.destroy();
      finishError(new Error('Edge Neural TTS WebSocket 连接超时 (16s)'));
    }, 16_000);

    req.on('error', (err) => {
      finishError(err instanceof Error ? err : new Error(String(err)));
    });

    req.on('response', (res) => {
      if (res.headers.date) {
        const remoteSec = Math.floor(Date.parse(res.headers.date) / 1000);
        if (Number.isFinite(remoteSec) && remoteSec > 0) {
          serverClockSkewSec = remoteSec - Math.floor(Date.now() / 1000);
        }
      }
      res.resume();
      req.destroy();
      finishError(new Error(`Edge Neural TTS 握手受限 (HTTP ${res.statusCode || 502})`));
    });

    req.on('upgrade', (_res, socket) => {
      socket.on('error', (err) => {
        socket.destroy();
        finishError(err instanceof Error ? err : new Error(String(err)));
      });

      const ts = new Date().toUTCString();
      const configMsg =
        `X-Timestamp:${ts}\r\n` +
        `Content-Type:application/json; charset=utf-8\r\n` +
        `Path:speech.config\r\n\r\n` +
        `{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-96kbitrate-mono-mp3"}}}}`;
      socket.write(encodeMaskedWsTextFrame(configMsg));

      const reqId = crypto.randomUUID().replace(/-/g, '');
      const ssmlMsg =
        `X-RequestId:${reqId}\r\n` +
        `Content-Type:application/ssml+xml\r\n` +
        `X-Timestamp:${ts}Z\r\n` +
        `Path:ssml\r\n\r\n` +
        ssml;
      socket.write(encodeMaskedWsTextFrame(ssmlMsg));

      let rxBuf = Buffer.alloc(0);
      const mp3Chunks: Buffer[] = [];
      let fragOpcode = 0;
      let fragBuffers: Buffer[] = [];

      socket.on('close', () => {
        if (!settled) {
          if (mp3Chunks.length > 0) {
            const mp3 = Buffer.concat(mp3Chunks);
            if (mp3.byteLength > 256) {
              finishOk(mp3);
              return;
            }
          }
          finishError(new Error('Edge Neural TTS WebSocket 提前关闭'));
        }
      });

      socket.on('data', (chunk: Buffer) => {
        rxBuf = Buffer.concat([rxBuf, chunk]);
        while (rxBuf.length >= 2) {
          const b0 = rxBuf[0];
          const b1 = rxBuf[1];
          const fin = (b0 & 0x80) !== 0;
          const opcode = b0 & 0x0f;
          const masked = (b1 & 0x80) !== 0;
          let payloadLen = b1 & 0x7f;
          let offset = 2;

          if (payloadLen === 126) {
            if (rxBuf.length < 4) break;
            payloadLen = rxBuf.readUInt16BE(2);
            offset = 4;
          } else if (payloadLen === 127) {
            if (rxBuf.length < 10) break;
            payloadLen = Number(rxBuf.readBigUInt64BE(2));
            offset = 10;
          }
          if (masked) offset += 4;
          if (rxBuf.length < offset + payloadLen) break;

          let payload: Buffer = rxBuf.subarray(offset, offset + payloadLen);
          if (masked) {
            const maskKey = rxBuf.subarray(offset - 4, offset);
            const unmasked = Buffer.from(payload);
            for (let i = 0; i < unmasked.length; i++) {
              unmasked[i] ^= maskKey[i & 3];
            }
            payload = unmasked;
          }
          rxBuf = rxBuf.subarray(offset + payloadLen);

          let fullOp = opcode;
          let fullPayload = payload;
          if (!fin) {
            if (opcode !== 0) fragOpcode = opcode;
            fragBuffers.push(payload);
            continue;
          } else if (opcode === 0) {
            fragBuffers.push(payload);
            fullOp = fragOpcode;
            fullPayload = Buffer.concat(fragBuffers);
            fragBuffers = [];
          }

          if (fullOp === 2 && fullPayload.length >= 2) {
            const hdrLen = fullPayload.readUInt16BE(0);
            if (fullPayload.length >= 2 + hdrLen) {
              const hdrText = fullPayload.subarray(2, 2 + hdrLen).toString('utf8');
              if (hdrText.includes('Path:audio')) {
                mp3Chunks.push(Buffer.from(fullPayload.subarray(2 + hdrLen)));
              }
            }
          } else if (fullOp === 1) {
            const txt = fullPayload.toString('utf8');
            if (txt.includes('Path:turn.end')) {
              const mp3 = Buffer.concat(mp3Chunks);
              socket.destroy();
              if (mp3.byteLength < 256) {
                finishError(new Error('Edge Neural TTS 返回音频为空'));
              } else {
                finishOk(mp3);
              }
              return;
            }
          } else if (fullOp === 8) {
            const code = fullPayload.length >= 2 ? fullPayload.readUInt16BE(0) : 1000;
            socket.destroy();
            finishError(new Error(`Edge Neural TTS 连接关闭 (WS ${code})`));
            return;
          } else if (fullOp === 9) {
            // Reply Pong (0x8A) masked
            const pong = Buffer.from([0x8a, 0x80, 0, 0, 0, 0]);
            socket.write(pong);
          }
        }
      });
    });

    req.end();
  });
}

export async function synthesizeEdgeNeuralMp3WithRetry(params: {
  text: string;
  voiceName: string;
  pace: string;
  tonePresetId?: string;
}): Promise<{ mp3Buffer: Buffer; edgeVoice: string; edgeVoiceLabelZh: string }> {
  const { ssml, edgeVoice, edgeVoiceLabelZh } = buildEdgeNeuralSsml(params);
  const delaysMs = [0, 800, 1800, 3200];
  let lastErr: unknown = null;

  for (let i = 0; i < delaysMs.length; i++) {
    if (delaysMs[i] > 0) {
      await new Promise((r) => setTimeout(r, delaysMs[i]));
    }
    try {
      const mp3Buffer = await synthesizeEdgeNeuralMp3Once(ssml);
      return { mp3Buffer, edgeVoice, edgeVoiceLabelZh };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Edge Neural 免费神经配音请求失败');
}
