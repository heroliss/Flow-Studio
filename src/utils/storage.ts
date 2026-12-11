import {
  AllPresetsCollection,
  ActivePresetSelection,
  FlowProject,
} from '../types/studio';
import { INITIAL_PRESETS_COLLECTION } from '../data/defaultPresets';
import { DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE } from '../data/demoProjects';

const STORAGE_KEYS = {
  PRESETS: 'flow_studio_presets_v68',
  V51_MIGRATED: 'flow_studio_selection_v51_migrated',
  V61_MIGRATED: 'flow_studio_selection_v61_migrated',
  SELECTION: 'flow_studio_selection_v2',
  SAFEZONE_CLEAN_MIGRATED: 'flow_studio_safezone_clean_v3',
  PROJECT: 'flow_studio_active_project_v68',
  TOPIC_DRAFT: 'flow_studio_topic_draft_v68',
};

export const DEFAULT_ACTIVE_SELECTION: ActivePresetSelection = {
  visualStyleId: 'vs-medical-xvivo',
  aspectRatioId: 'ar-9-16',
  customWidth: 1080,
  customHeight: 1920,
  showSafeZoneOverlay: false,
  narrativeStyleId: 'ns-bbc-doc',
  targetDurationSec: 167,
  targetCharsPerMinute: 235,
  flowStrategyId: 'fs-independent-fast',
  titleSubtitleId: 'ts-timed-antimask',
  audioMixId: 'am-triple-full-100',
  preferNativeSourceResolution: true,
};

export function loadStoredPresets(): AllPresetsCollection {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRESETS);
    if (!raw) return INITIAL_PRESETS_COLLECTION;
    const parsed = JSON.parse(raw) as Partial<AllPresetsCollection>;
    return {
      visualStyles: parsed.visualStyles?.length ? parsed.visualStyles : INITIAL_PRESETS_COLLECTION.visualStyles,
      aspectRatios: parsed.aspectRatios?.length ? parsed.aspectRatios : INITIAL_PRESETS_COLLECTION.aspectRatios,
      narrativeStyles: parsed.narrativeStyles?.length ? parsed.narrativeStyles : INITIAL_PRESETS_COLLECTION.narrativeStyles,
      flowStrategies: parsed.flowStrategies?.length ? parsed.flowStrategies : INITIAL_PRESETS_COLLECTION.flowStrategies,
      titleSubtitles: parsed.titleSubtitles?.length ? parsed.titleSubtitles : INITIAL_PRESETS_COLLECTION.titleSubtitles,
      audioMixes: parsed.audioMixes?.length ? parsed.audioMixes : INITIAL_PRESETS_COLLECTION.audioMixes,
      guardrails: parsed.guardrails?.length ? parsed.guardrails : INITIAL_PRESETS_COLLECTION.guardrails,
    };
  } catch {
    return INITIAL_PRESETS_COLLECTION;
  }
}

export function saveStoredPresets(presets: AllPresetsCollection): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PRESETS, JSON.stringify(presets));
  } catch {
    // Ignore quota errors in private browsing
  }
}

export function loadStoredSelection(): ActivePresetSelection {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SELECTION);
    const migrated = localStorage.getItem(STORAGE_KEYS.SAFEZONE_CLEAN_MIGRATED) === '1';
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.SAFEZONE_CLEAN_MIGRATED, '1');
      return DEFAULT_ACTIVE_SELECTION;
    }
    const merged: ActivePresetSelection = {
      ...DEFAULT_ACTIVE_SELECTION,
      ...JSON.parse(raw),
    };
    const v51Migrated = localStorage.getItem(STORAGE_KEYS.V51_MIGRATED) === '1';
    if (!v51Migrated) {
      merged.audioMixId = 'am-triple-full-100';
      merged.preferNativeSourceResolution = true;
      localStorage.setItem(STORAGE_KEYS.V51_MIGRATED, '1');
      localStorage.setItem(STORAGE_KEYS.SELECTION, JSON.stringify(merged));
    }
    const v61Migrated = localStorage.getItem(STORAGE_KEYS.V61_MIGRATED) === '1';
    if (!v61Migrated) {
      merged.aspectRatioId = 'ar-9-16';
      merged.audioMixId = 'am-triple-full-100';
      merged.preferNativeSourceResolution = true;
      localStorage.setItem(STORAGE_KEYS.V61_MIGRATED, '1');
      localStorage.setItem(STORAGE_KEYS.SELECTION, JSON.stringify(merged));
    }
    if (!migrated) {
      merged.showSafeZoneOverlay = false;
      localStorage.setItem(STORAGE_KEYS.SAFEZONE_CLEAN_MIGRATED, '1');
      localStorage.setItem(STORAGE_KEYS.SELECTION, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return DEFAULT_ACTIVE_SELECTION;
  }
}

export function saveStoredSelection(selection: ActivePresetSelection): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SELECTION, JSON.stringify(selection));
  } catch {
    // Ignore storage errors
  }
}

export function loadStoredProject(): FlowProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROJECT);
    if (!raw) return DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project;
    const parsed = JSON.parse(raw) as FlowProject;
    if (parsed && Array.isArray(parsed.shots) && parsed.shots.length > 0) {
      return parsed;
    }
    return DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project;
  } catch {
    return DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project;
  }
}

export function saveStoredProject(project: FlowProject): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PROJECT, JSON.stringify(project));
  } catch {
    // Ignore storage errors
  }
}

export function loadTopicDraft(): { topic: string; extraNotes: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TOPIC_DRAFT);
    if (!raw) {
      return {
        topic: DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project.topic,
        extraNotes: '',
      };
    }
    return JSON.parse(raw);
  } catch {
    return {
      topic: DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project.topic,
      extraNotes: '',
    };
  }
}

export function saveTopicDraft(draft: { topic: string; extraNotes: string }): void {
  try {
    localStorage.setItem(STORAGE_KEYS.TOPIC_DRAFT, JSON.stringify(draft));
  } catch {
    // Ignore storage errors
  }
}

export function resetAllCustomPresetsToDefault(): AllPresetsCollection {
  try {
    localStorage.removeItem(STORAGE_KEYS.PRESETS);
    localStorage.removeItem(STORAGE_KEYS.SELECTION);
  } catch {
    // Ignore
  }
  return INITIAL_PRESETS_COLLECTION;
}
