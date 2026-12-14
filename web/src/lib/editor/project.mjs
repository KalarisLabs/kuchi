// Shared with MCP. Only data crosses this boundary. Components are registered locally.
export const PROJECT_VERSION = 1;
export const FPS = 30;
export const MAX_FRAMES = FPS * 180;
export const EDITOR_COMPONENTS = [
  {
    name: "text-reveal",
    title: "Text reveal",
    category: "Text",
    durationInFrames: 90,
    props: { text: "Your next idea", fontSize: 72, color: "#ffffff" },
  },
  {
    name: "text-build",
    title: "Text build",
    category: "Text",
    durationInFrames: 120,
    props: { text: "Made for what comes next", fontSize: 64, color: "#ffffff" },
  },
  {
    name: "text-swell",
    title: "Text swell",
    category: "Text",
    durationInFrames: 150,
    props: { text: "Bring your idea to life", fontSize: 72, color: "#ffffff" },
  },
  {
    name: "text-highlight",
    title: "Text highlight",
    category: "Text",
    durationInFrames: 90,
    props: {
      before: "Make it ",
      highlight: "yours",
      after: ".",
      fontSize: 72,
      baseColor: "#ffffff",
      accentColor: "#bba6ff",
    },
  },
  {
    name: "kuchi-image-slide",
    title: "Image",
    category: "Media",
    durationInFrames: 90,
    props: { assetId: "", fit: "contain" },
  },
];
export const newId = () => globalThis.crypto.randomUUID();
export const totalFrames = (project) =>
  project.clips.reduce((sum, clip) => sum + clip.durationInFrames, 0);
export function createProject() {
  return {
    version: PROJECT_VERSION,
    id: newId(),
    title: "Untitled video",
    width: 1280,
    height: 720,
    fps: FPS,
    clips: [],
  };
}
const plain = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;
const text = (value, max = 200) =>
  typeof value === "string" && value.length <= max;
const bounded = (value, min, max) =>
  Number.isFinite(value) && value >= min && value <= max;
function checkProps(props, component) {
  const defaults = EDITOR_COMPONENTS.find(
    (entry) => entry.name === component,
  ).props;
  const allowed = Object.keys(defaults);
  if (!plain(props) || Object.keys(props).length > 40)
    throw new Error("Clip properties must be a small object.");
  for (const [key, value] of Object.entries(props)) {
    if (typeof value !== typeof defaults[key])
      throw new Error("Clip property type does not match this component.");
    if (key === "fontSize" && !bounded(value, 12, 160))
      throw new Error("Font size must be 12–160 pixels.");
    if (key.toLowerCase().includes("color") && !/^#[a-fA-F0-9]{6}$/.test(value))
      throw new Error("Choose a six-digit text color.");
    if (key === "fit" && !["contain", "cover"].includes(value))
      throw new Error("Unsupported image fit.");
    if (
      !allowed.includes(key) ||
      !/^[a-zA-Z][a-zA-Z0-9_]{0,59}$/.test(key) ||
      ["constructor", "prototype", "__proto__"].includes(key)
    )
      throw new Error("Invalid clip property.");
    if (!(
      text(value, 4000) ||
      typeof value === "boolean" ||
      bounded(value, -10000, 10000)
    ))
      throw new Error("Clip properties support text, numbers, and booleans.");
  }
}
export function validateProject(value) {
  if (
    !plain(value) ||
    value.version !== PROJECT_VERSION ||
    !text(value.id, 100) ||
    !value.id ||
    !text(value.title) ||
    !value.title.trim()
  )
    throw new Error("Choose a Kuchi version 1 project with a title.");
  if (
    value.fps !== FPS ||
    ![
      [1280, 720],
      [1920, 1080],
      [1080, 1920],
    ].some(([w, h]) => value.width === w && value.height === h)
  )
    throw new Error("Unsupported canvas. Use a Kuchi 30 fps preset.");
  if (!Array.isArray(value.clips) || value.clips.length > 100)
    throw new Error("A project supports up to 100 clips.");
  const ids = new Set();
  const clips = value.clips.map((clip) => {
    if (!plain(clip) || !text(clip.id, 100) || !clip.id || ids.has(clip.id))
      throw new Error("Each clip needs a unique ID.");
    ids.add(clip.id);
    if (!EDITOR_COMPONENTS.some((entry) => entry.name === clip.component))
      throw new Error(
        `This editor does not yet support ${String(clip.component).slice(0, 80)}.`,
      );
    if (
      !Number.isInteger(clip.durationInFrames) ||
      !bounded(clip.durationInFrames, 1, MAX_FRAMES)
    )
      throw new Error("Clip duration must be 1–5400 frames.");
    if (
      clip.trimBefore !== undefined &&
      (!Number.isInteger(clip.trimBefore) ||
        !bounded(clip.trimBefore, 0, MAX_FRAMES))
    )
      throw new Error("Invalid clip trim.");
    if (
      clip.background !== undefined &&
      !/^#[a-fA-F0-9]{6}$/.test(clip.background)
    )
      throw new Error("Choose a six-digit background color.");
    if (
      clip.font !== undefined &&
      !["Inter", "Georgia", "Courier New"].includes(clip.font)
    )
      throw new Error("Unsupported font.");
    checkProps(clip.props, clip.component);
    return {
      id: clip.id,
      component: clip.component,
      props: {
        ...EDITOR_COMPONENTS.find((entry) => entry.name === clip.component)
          .props,
        ...clip.props,
      },
      durationInFrames: clip.durationInFrames,
      trimBefore: clip.trimBefore ?? 0,
      background: clip.background ?? "#151515",
      font: clip.font ?? "Inter",
    };
  });
  const project = {
    version: PROJECT_VERSION,
    id: value.id,
    title: value.title,
    width: value.width,
    height: value.height,
    fps: FPS,
    clips,
  };
  if (totalFrames(project) > MAX_FRAMES)
    throw new Error("The timeline can be up to three minutes long.");
  if (value.audio !== undefined && value.audio !== null) {
    const audio = value.audio;
    if (
      !plain(audio) ||
      !text(audio.assetId, 100) ||
      !audio.assetId ||
      !text(audio.name, 200) ||
      !bounded(audio.volume, 0, 1) ||
      !bounded(audio.trimStart, 0, 86400) ||
      !bounded(audio.durationSeconds, 0.01, 86400) ||
      audio.trimStart >= audio.durationSeconds
    )
      throw new Error("Invalid soundtrack settings.");
    project.audio = {
      assetId: audio.assetId,
      name: audio.name,
      volume: audio.volume,
      trimStart: audio.trimStart,
      durationSeconds: audio.durationSeconds,
    };
  }
  return project;
}
// Reordering semantics adapted from snapcn's MIT video-editor/reorder.ts.
export function moveItem(items, from, to) {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  )
    return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
