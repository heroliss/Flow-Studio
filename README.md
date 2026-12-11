# Flow Studio · 全场景 AI 视频制片与自动合成工作台

**Flow Studio** 是一套围绕 **Google Flow (Veo)** 影视工作流打造的端到端无人值守 AI 视频制片与浏览器母带合成工作台。支持从「v2 全案制片蓝图 JSON 规划」到「Google Flow 跨页全自动投喂与收片」、「双引擎高拟真中文神经配音」、「Lyria Pro 多母题回旋穿插电影配乐」直至「1080p 侧链闪避音画对齐成片导出」的全流程自动化出片。

---

## 核心特性

### 1. v2 全案制片蓝图与无人值守总控台（`01. 立项与预设编译`）
- **六维高自由度预设矩阵**：涵盖 11 种专业视觉画风基因（XVIVO 微观电镜、NASA 深空实拍、35mm 历史胶片、实景教学跟练等）、画幅安全区、叙事文风、Flow 镜头编排、限时避让花字标题与声学闪避混音参数。
- **导演特殊红线引擎 (Director Guardrails)**：内置画面具象物理映射、Ingredients 主体跨镜一致性锁定（单镜最多 3 张基准图）、标题限时淡出避让、克制稳定机位与纯净无伪文字水印五大硬性约束。
- **一键粘贴全案蓝图自动出片**：支持一键复制确定性导演编译指令，或直接导入包含 `shots`、`ingredients`、`voicePlan`、`bgmPlan` 的 v2 全案蓝图 JSON，全自动串联配乐、配音、收片与母带导出。

### 2. Google Flow 极速投喂与跨页自动化插件（`02. Flow 极速投喂台`）
- **物理机制严格对齐**：自动规划 Google Flow `15s` 首镜新建 (`NEW_15S`) 与 `≤10s` 无缝尾帧延长 (`EXTEND_10S`) 拓扑，大幅减少导出碎片。
- **一键生成 Chrome Manifest V3 自动化扩展 (.zip)**：工作台内置零依赖 ZIP 编译器，一键打包专属 Chrome/Edge 扩展（v6.8.0），支持在 Google Flow 页面全自动挂图、新建、Omni Extend 续镜、实时刷新防 403 签名链接并跨标签流式回传成片至工作台素材仓。

### 3. 双引擎神经配音与多母题回旋穿插配乐（`03. 素材仓与音画对齐`）
- **双主力中文神经配音引擎**：
  - **Edge 24kHz 免费无限神经语音**：零 API 配额消耗、无每日次数上限，内置 10 大微软中文原声内核（云扬央视男低、云健大片硬核、云希爆款科普、晓晓纪实女中等）× 30 款声线精调 × 18 款专业导演语气 SSML 韵律映射。
  - **Gemini 3.8 Flash / Lite TTS**：支持 30 款官方多模态音色与自然语言导演语气指令，遇到免费层配额上限时支持一键无缝切换 Edge 引擎续配。
- **Lyria Pro 动态多母题穿插配乐 (`bgmPlan`)**：
  - 支持好莱坞 **Leitmotif 多母题回旋穿插**（如 `M1 潜伏脉冲 → M2 紧迫交锋 → M1 变奏重现 → M3 战鼓高潮 → M4 温暖余韵`），每段提示词严格锁定「重低频宽声场、禁人声与 1–4kHz 尖锐独奏」的不抢人声铁律。
  - 支持一键调用 `lyria-3-pro-preview` 生成完整长曲（可直接抵扣 Google Developer Program / Ultra 月度 API 赠金），并在无计费密钥时半秒内无感回退至内置**四乐章立体声程序化交响引擎**，支持单母题、交接点 Crossfade 与全片纯配乐独立试听。
- **智能微变速音画对齐**：自动计算每镜视频 `playbackRate`，让画面切点精准贴合每句旁白呼吸节点。

### 4. 60fps 实时合成监视器与 1080p 母带导出（`04. 合成监视器与导出`）
- **实时多轨混音与侧链闪避 (Sidechain Ducking)**：基于 Web Audio API 实时检测旁白人声包络，有人声时自动平滑压低背景配乐，气口与高潮留白段自动回升推高情绪。
- **全套工业交付物一键导出**：支持浏览器原生导出 **1080p 高码率合成视频 (`.webm` / `.mp4`)**、**48kHz 立体声混音母带 (`.wav`)**、**精准双语/中文时间轴字幕 (`.srt`)** 以及工程归档快照 (`.json`)。

---

## 技术栈

- **前端框架**：React 19 + TypeScript + Vite 8 + Tailwind CSS 4
- **音视频合成引擎**：HTML5 Canvas 2D 60fps 渲染管线 + Web Audio API 离线/实时混音器 + MediaRecorder 高码率录制
- **服务端代理 (`server.ts`)**：Express + `@google/genai` SDK（服务端安全代理 Gemini 蓝图规划、Gemini 3.8 TTS、Lyria Pro 音乐生成及 Edge Neural WebSocket SSML 语音合成，前端零密钥暴露）
- **单元测试**：Node.js 原生 `node:test` + `tsx`（覆盖蓝图解析、镜头排期、配乐穿插编译、Edge SSML 签名、Chrome 扩展打包与 DOM X-Ray 诊断共 46 项断言测试）

---

## 本地快速启动

### 1. 环境要求
- **Node.js** `>= 20.0.0`

### 2. 安装依赖
```bash
npm install
```

### 3. 配置环境变量（可选）
复制 `.env.example` 为 `.env`：
```bash
cp .env.example .env
```
编辑 `.env` 填入你的 Gemini API 密钥（若暂不配置密钥，工作台依然可完整使用 **外部蓝图 JSON 导入 + Edge 免费无限神经配音 + 内置四乐章交响配乐 + Google Flow 插件收片 + 1080p 合成导出** 全套零账单工作流）：
```env
GEMINI_API_KEY="你的_GEMINI_API_KEY"
```
> **提示**：若订阅了 Google AI Ultra，可在 Google Cloud 绑定每月 $100 免费开发者 API 赠金项目的 API Key，即可零自费解锁 `lyria-3-pro-preview` 自动生曲与高频 Gemini TTS 配额。

### 4. 启动开发服务器
```bash
npm run dev
```
启动后浏览器访问 `http://localhost:3000`。

---

## 常用脚本命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run dev` | 启动全栈开发服务器（Express API + Vite 前端，端口 `3000`） |
| `npm test` | 运行全部 46 项核心引擎与服务端协议单元测试 |
| `npm run lint` | 运行 TypeScript 全量严格类型检查 (`tsc --noEmit`) |
| `npm run build` | 编译生产环境前端静态产物至 `dist/` |
| `npm start` | 以生产模式启动全栈服务 |

---

## 目录结构

```text
├── server.ts                         # Express 服务端 API（Edge TTS / Gemini TTS / Lyria Pro / AI 蓝图代理）
├── src/
│   ├── components/
│   │   ├── IdeationMatrixView.tsx    # 01. 立项总控台、六维预设矩阵与零 API 导演指令编译器
│   │   ├── FlowFeederView.tsx        # 02. Google Flow 分镜投喂台与自动化插件/脚本导出舱
│   │   ├── MediaBinAlignmentView.tsx # 03. 多模态素材仓、双引擎配音、多母题配乐与音画对齐矩阵
│   │   └── SynthesizerStudioView.tsx # 04. 60fps 实时合成监视器、侧链闪避混音台与 1080p 导出器
│   ├── data/                         # 默认预设集合、配音语气库与 4 套内置完整演示工程
│   ├── engine/                       # 纯逻辑核心引擎（排期编译、配乐编织、WAV/SRT/ZIP 编码器及测试）
│   ├── server/                       # 服务端 Edge Neural TTS WebSocket SSML 合成器及测试
│   └── types/                        # 全工作台 TypeScript 领域模型定义
└── .env.example                      # 环境变量模板（不含任何真实密钥）
```
