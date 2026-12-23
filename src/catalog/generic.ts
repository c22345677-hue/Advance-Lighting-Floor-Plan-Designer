// Catalogue IDs of generic library items used by templates (see src/library/items.ts).
export const GENERIC = {
  person: 'generic.person',
  camera: 'generic.camera',
  prompterCamera: 'generic.camera.teleprompter',
  ledPanel: 'generic.light.led-panel',
  cob: 'generic.light.cob',
  tube: 'generic.light.tube',
  flag: 'generic.grip.flag',
  frame: 'generic.grip.frame-4x4',
  greenScreen: 'generic.set.green-screen',
  chair: 'generic.prop.chair',
} as const;

/** A camera with a teleprompter in front of it (the same camera otherwise). */
export const hasPrompter = (i: { catalogId?: string }): boolean => i.catalogId === GENERIC.prompterCamera;
