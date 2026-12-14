import assert from "node:assert/strict";
import test from "node:test";
import {
  createProject,
  validateProject,
  EDITOR_COMPONENTS,
  MAX_FRAMES,
  moveItem,
  totalFrames,
  newId,
} from "../src/lib/editor/project.mjs";
const clip = (patch = {}) => ({
  id: newId(),
  component: "text-reveal",
  props: { text: "Hello" },
  durationInFrames: 90,
  ...patch,
});
test("editor project round-trips MCP-compatible data and canonical defaults", () => {
  const project = createProject();
  project.clips = [clip()];
  const checked = validateProject(JSON.parse(JSON.stringify(project)));
  assert.equal(totalFrames(checked), 90);
  assert.equal(checked.clips[0].trimBefore, 0);
  assert.equal(checked.clips[0].font, "Inter");
  assert.equal(checked.clips[0].background, "#151515");
  assert.equal(
    EDITOR_COMPONENTS.some((item) => item.name === checked.clips[0].component),
    true,
  );
});
test("editor rejects untrusted components, unsafe props, duplicate IDs and oversized timelines", () => {
  const project = createProject();
  assert.throws(() =>
    validateProject({
      ...project,
      clips: [clip({ component: "https://bad.test/code.js" })],
    }),
  );
  assert.throws(() =>
    validateProject({
      ...project,
      clips: [clip({ props: JSON.parse('{"__proto__":"bad"}') })],
    }),
  );
  const item = clip();
  assert.throws(() => validateProject({ ...project, clips: [item, item] }));
  assert.throws(() =>
    validateProject({
      ...project,
      clips: [clip({ durationInFrames: MAX_FRAMES }), clip()],
    }),
  );
  assert.throws(() =>
    validateProject({ ...project, clips: [clip({ durationInFrames: 0 })] }),
  );
});
test("audio trims are finite and remain inside the source file", () => {
  const project = createProject();
  const audio = {
    assetId: "asset",
    name: "sound.wav",
    volume: 0.8,
    trimStart: 1,
    durationSeconds: 4,
  };
  assert.deepEqual(validateProject({ ...project, audio }).audio, audio);
  assert.throws(() =>
    validateProject({ ...project, audio: { ...audio, trimStart: 5 } }),
  );
  assert.throws(() =>
    validateProject({ ...project, audio: { ...audio, volume: NaN } }),
  );
});
test("timeline reorders preserve stable identities in both directions", () => {
  const items = [clip(), clip(), clip()];
  assert.deepEqual(
    moveItem(items, 0, 2).map((item) => item.id),
    [items[1].id, items[2].id, items[0].id],
  );
  assert.deepEqual(
    moveItem(items, 2, 0).map((item) => item.id),
    [items[2].id, items[0].id, items[1].id],
  );
  assert.equal(moveItem(items, -1, 0), items);
});
