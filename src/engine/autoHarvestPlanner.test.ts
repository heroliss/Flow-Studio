import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DiscoveredFlowClipMeta,
  planChronologicalHarvestSelection,
  uint8ToBase64Chunk,
  base64ChunkToUint8,
  reassembleBase64ChunksToBlob,
} from './autoHarvestPlanner';
import { BUILTIN_DEMO_BUNDLES } from '../data/demoProjects';

test('planChronologicalHarvestSelection reverses Google Flow newest-first grid order into chronological Act 1 -> Act 6 mapping', () => {
  const proj = BUILTIN_DEMO_BUNDLES[0].project; // 6 acts, 18 shots
  // Simulate Google Flow Main Canvas grid: Row 1 (top=80) has Act 6, Act 5, Act 4; Row 2 (top=360) has Act 3, Act 2, Act 1
  const gridClips: DiscoveredFlowClipMeta[] = [
    { clipId: 'c6', url: 'https://flow/act6.mp4', cleanUrl: 'https://flow/act6.mp4', durationSec: 23, width: 1280, height: 720, visualTop: 80, visualLeft: 240 },
    { clipId: 'c5', url: 'https://flow/act5.mp4', cleanUrl: 'https://flow/act5.mp4', durationSec: 23, width: 1280, height: 720, visualTop: 82, visualLeft: 710 },
    { clipId: 'c4', url: 'https://flow/act4.mp4', cleanUrl: 'https://flow/act4.mp4', durationSec: 27, width: 1280, height: 720, visualTop: 78, visualLeft: 1180 },
    { clipId: 'c3', url: 'https://flow/act3.mp4', cleanUrl: 'https://flow/act3.mp4', durationSec: 23, width: 1280, height: 720, visualTop: 360, visualLeft: 240 },
    { clipId: 'c2', url: 'https://flow/act2.mp4', cleanUrl: 'https://flow/act2.mp4', durationSec: 23, width: 1280, height: 720, visualTop: 362, visualLeft: 710 },
    { clipId: 'c1', url: 'https://flow/act1.mp4', cleanUrl: 'https://flow/act1.mp4', durationSec: 27, width: 1280, height: 720, visualTop: 358, visualLeft: 1180 },
  ];

  const plan = planChronologicalHarvestSelection(gridClips, proj);
  assert.equal(plan.topology, 'per_act');
  assert.equal(plan.droppedRetryClipCount, 0);
  assert.equal(plan.selectedClips.length, 6);
  assert.deepEqual(
    plan.selectedClips.map((c) => c.clipId),
    ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']
  );
  assert.deepEqual(
    plan.selectedClips.map((c) => c.assignedTargetId),
    ['act-1', 'act-2', 'act-3', 'act-4', 'act-5', 'act-6']
  );
  assert.ok(plan.selectedClips[0].suggestedFileName.startsWith('Act_01_'));
  assert.ok(plan.selectedClips[5].suggestedFileName.startsWith('Act_06_'));
});

test('planChronologicalHarvestSelection drops orphaned 15s retry clip when 7 clips exist on a 6-act canvas while preserving chronological order', () => {
  const proj = BUILTIN_DEMO_BUNDLES[0].project;
  // Suppose Act 2 had an initial 15s orphan retry before the extended 23s Act 2 clip succeeded
  const gridClips: DiscoveredFlowClipMeta[] = [
    { clipId: 'c6', url: 'https://flow/6', cleanUrl: 'https://flow/6', durationSec: 23, width: 1280, height: 720, visualTop: 80, visualLeft: 200 },
    { clipId: 'c5', url: 'https://flow/5', cleanUrl: 'https://flow/5', durationSec: 23, width: 1280, height: 720, visualTop: 80, visualLeft: 650 },
    { clipId: 'c4', url: 'https://flow/4', cleanUrl: 'https://flow/4', durationSec: 23, width: 1280, height: 720, visualTop: 80, visualLeft: 1100 },
    { clipId: 'c3', url: 'https://flow/3', cleanUrl: 'https://flow/3', durationSec: 23, width: 1280, height: 720, visualTop: 350, visualLeft: 200 },
    { clipId: 'c2_good', url: 'https://flow/2g', cleanUrl: 'https://flow/2g', durationSec: 23, width: 1280, height: 720, visualTop: 350, visualLeft: 650 },
    { clipId: 'c2_orphan', url: 'https://flow/2o', cleanUrl: 'https://flow/2o', durationSec: 15, width: 1280, height: 720, visualTop: 350, visualLeft: 1100 },
    { clipId: 'c1', url: 'https://flow/1', cleanUrl: 'https://flow/1', durationSec: 27, width: 1280, height: 720, visualTop: 620, visualLeft: 200 },
  ];

  const plan = planChronologicalHarvestSelection(gridClips, proj);
  assert.equal(plan.topology, 'per_act');
  assert.equal(plan.droppedRetryClipCount, 1);
  assert.deepEqual(
    plan.selectedClips.map((c) => c.clipId),
    ['c1', 'c2_good', 'c3', 'c4', 'c5', 'c6']
  );
});

test('planChronologicalHarvestSelection selects single_full for 1 continuous video and roundtrips binary chunks bit-exactly', async () => {
  const proj = BUILTIN_DEMO_BUNDLES[0].project;
  const single = planChronologicalHarvestSelection(
    [
      {
        clipId: 'full1',
        url: 'https://flow/full.mp4',
        cleanUrl: 'https://flow/full.mp4',
        durationSec: 195,
        width: 1280,
        height: 720,
        visualTop: 80,
        visualLeft: 240,
      },
    ],
    proj
  );
  assert.equal(single.topology, 'single_full');
  assert.equal(single.selectedClips[0].assignedTargetId, 'full');

  const sample = new Uint8Array(4099);
  for (let i = 0; i < sample.length; i++) sample[i] = (i * 73 + 19) & 0xff;
  const c1 = uint8ToBase64Chunk(sample.subarray(0, 2000));
  const c2 = uint8ToBase64Chunk(sample.subarray(2000));
  assert.deepEqual(base64ChunkToUint8(c1), sample.subarray(0, 2000));

  const blob = reassembleBase64ChunksToBlob([c1, c2], 'video/mp4');
  assert.equal(blob.size, 4099);
  const restored = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual(restored, sample);
});
