import { Undo2, Redo2, Plus, FolderInput, FileDown, Download, Copy, Trash2, Music2, Clapperboard, ArrowUpRight, TextCursor, ListPlus, Scaling, Highlighter, Image as ImageIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import {
  createProject,
  EDITOR_COMPONENTS,
  MAX_FRAMES,
  moveItem,
  newId,
  totalFrames,
  validateProject,
  type Clip,
  type Project,
} from "../../lib/editor/project.mjs";
import {
  importAssets,
  listProjects,
  portableProject,
  projectAssets,
  saveAsset,
  saveProject,
} from "../../lib/editor/storage";
import { formatTimecode, rulerTicks } from "../../lib/editor/timeline-zoom";
import { EditorComposition } from "./Composition";
import "./editor.css";

type History = { past: Project[]; current: Project; future: Project[] };
const FONT_OPTIONS = ["Inter", "Georgia", "Courier New"];
const filename = (name: string) =>
  name
    .replace(/[^a-z0-9 -]/gi, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80) || "kuchi-video";
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Your current project is still open.";
function buildClip(entry: (typeof EDITOR_COMPONENTS)[number]): Clip {
  return {
    id: newId(),
    component: entry.name,
    props: { ...entry.props },
    durationInFrames: entry.durationInFrames,
    trimBefore: 0,
    background: "#151515",
    font: "Inter",
  };
}
const sceneIcons: Record<string, typeof ImageIcon> = {
  "text-reveal": TextCursor,
  "text-build": ListPlus,
  "text-swell": Scaling,
  "text-highlight": Highlighter,
  "kuchi-image-slide": ImageIcon,
};

export default function VideoEditor({
  publicLicenseKey = "",
}: {
  publicLicenseKey?: string;
}) {
  const [history, setHistory] = useState<History>(() => ({
    past: [],
    current: createProject(),
    future: [],
  }));
  const project = history.current;
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<Project[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [assets, setAssets] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("Opening local projects…");
  const [frame, setFrame] = useState(0);
  const [zoom, setZoom] = useState(48);
  const [progress, setProgress] = useState<number | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [disclosed, setDisclosed] = useState(false);
  const [freeLicense, setFreeLicense] = useState(false);
  const [licenseKey, setLicenseKey] = useState(publicLicenseKey);
  const player = useRef<PlayerRef>(null);
  const pendingSeek = useRef<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  const timeline = useRef<HTMLDivElement>(null);
  const portableInput = useRef<HTMLInputElement>(null);
  const dragged = useRef<number | null>(null);
  const saveQueue = useRef(Promise.resolve());
  const frames = totalFrames(project);
  const clip = project.clips.find((item) => item.id === selected);
  const library = EDITOR_COMPONENTS.filter((item) =>
    (item.title + " " + item.category)
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const inputProps = useMemo(() => ({ project, assets }), [project, assets]);
  const commit = useCallback((next: Project) => {
    if (controller.current) return;
    try {
      const checked = validateProject(next);
      setHistory((previous) => ({
        past: [...previous.past, previous.current].slice(-80),
        current: checked,
        future: [],
      }));
    } catch (error) {
      setNotice(message(error));
    }
  }, []);
  const replace = (next: Project) => {
    if (ready)
      saveQueue.current = saveQueue.current
        .then(async () => {
          await saveProject(project);
          setSaved(await listProjects());
        })
        .catch((error) =>
          setNotice("Could not save the previous project. " + message(error)),
        );
    setHistory({ past: [], current: validateProject(next), future: [] });
    setSelected(next.clips[0]?.id ?? null);
    player.current?.seekTo(0);
  };
  const undo = useCallback(
    () =>
      setHistory((previous) => {
        if (!previous.past.length) return previous;
        return {
          past: previous.past.slice(0, -1),
          current: previous.past.at(-1)!,
          future: [previous.current, ...previous.future],
        };
      }),
    [],
  );
  const redo = useCallback(
    () =>
      setHistory((previous) => {
        if (!previous.future.length) return previous;
        return {
          past: [...previous.past, previous.current],
          current: previous.future[0],
          future: previous.future.slice(1),
        };
      }),
    [],
  );
  useEffect(() => {
    let active = true;
    listProjects()
      .then((projects) => {
        if (!active) return;
        const ordered = projects.sort(
          (a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0),
        );
        setSaved(ordered);
        const requested = new URLSearchParams(location.search).get("component");
        const entry = EDITOR_COMPONENTS.find((item) => item.name === requested);
        if (entry) {
          const fresh = createProject();
          const first = buildClip(entry);
          fresh.clips = [first];
          setHistory({ past: [], current: fresh, future: [] });
          setSelected(first.id);
          pendingSeek.current = Math.min(30, first.durationInFrames - 1);
          window.history.replaceState(null, "", location.pathname);
          setNotice("Opened " + entry.title + " in a new project.");
          return;
        }
        if (ordered[0])
          setHistory({
            past: [],
            current: validateProject(ordered[0]),
            future: [],
          });
        setNotice(
          ordered.length
            ? "Project restored from this browser."
            : "Add a component to start your video.",
        );
      })
      .catch((error) => {
        if (active)
          setNotice("Local storage could not open. " + message(error));
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      saveQueue.current = saveQueue.current
        .then(async () => {
          await saveProject(project);
          setSaved(await listProjects());
        })
        .catch((error) =>
          setNotice(
            "Saving failed. Export the project JSON to keep a copy. " +
              message(error),
          ),
        );
    }, 350);
    return () => clearTimeout(timer);
  }, [ready, project]);
  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    projectAssets(project)
      .then((files) => {
        const mapping = Object.fromEntries(
          files.map((file) => {
            const url = URL.createObjectURL(file.blob);
            urls.push(url);
            return [file.id, url];
          }),
        );
        if (active) setAssets(mapping);
      })
      .catch((error) =>
        setNotice("Could not restore project media. " + message(error)),
      );
    return () => {
      active = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [
    project.id,
    project.audio?.assetId,
    project.clips.map((item) => item.props.assetId ?? "").join("|"),
  ]);
  useEffect(() => {
    const instance = player.current;
    if (!instance) return;
    const onFrame = () => setFrame(instance.getCurrentFrame());
    instance.addEventListener("frameupdate", onFrame);
    return () => instance.removeEventListener("frameupdate", onFrame);
  }, [ready, frames > 0]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.isContentEditable || target.closest("input,textarea,select"))
        return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        event.shiftKey ? redo() : undo();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, redo]);
  useEffect(() => {
    if (pendingSeek.current !== null && player.current) {
      player.current.seekTo(pendingSeek.current);
      pendingSeek.current = null;
    }
  }, [project]);
  const updateClip = (patch: Partial<Clip>) => {
    if (clip)
      commit({
        ...project,
        clips: project.clips.map((item) =>
          item.id === clip.id ? { ...item, ...patch } : item,
        ),
      });
  };
  const setProp = (name: string, value: string | number | boolean) => {
    if (clip) updateClip({ props: { ...clip.props, [name]: value } });
  };
  const add = (name: string) => {
    const entry = EDITOR_COMPONENTS.find((item) => item.name === name)!;
    const next = buildClip(entry);
    if (frames + next.durationInFrames > MAX_FRAMES) {
      setNotice(
        "This clip would exceed the three-minute timeline. Shorten another clip first.",
      );
      return;
    }
    pendingSeek.current = frames + Math.min(30, next.durationInFrames - 1);
    commit({ ...project, clips: [...project.clips, next] });
    setSelected(next.id);
    setNotice(`Added ${entry.title}.`);
  };
  const reorder = (from: number, to: number) =>
    commit({ ...project, clips: moveItem(project.clips, from, to) });
  const upload = async (file: File, kind: "image" | "audio") => {
    try {
      if (file.size > (kind === "image" ? 20 : 50) * 1024 * 1024)
        throw new Error(
          `${kind === "image" ? "Image" : "Audio"} files can be up to ${kind === "image" ? 20 : 50} MB.`,
        );
      if (
        kind === "image" &&
        !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(
          file.type,
        )
      )
        throw new Error("Choose a PNG, JPEG, WebP, or GIF image.");
      if (kind === "audio" && !file.type.startsWith("audio/"))
        throw new Error("Choose an audio file.");
      const id = newId();
      await saveAsset({ id, name: file.name, type: file.type, blob: file });
      if (kind === "image") setProp("assetId", id);
      else {
        const url = URL.createObjectURL(file);
        try {
          const duration = await new Promise<number>((resolve, reject) => {
            const audio = new Audio(url);
            audio.onloadedmetadata = () =>
              Number.isFinite(audio.duration)
                ? resolve(audio.duration)
                : reject(new Error("This audio file has no usable duration."));
            audio.onerror = () =>
              reject(new Error("This browser cannot read that audio format."));
          });
          commit({
            ...project,
            audio: {
              assetId: id,
              name: file.name,
              volume: 0.8,
              trimStart: 0,
              durationSeconds: duration,
            },
          });
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      setNotice(`Saved ${file.name} in this browser.`);
    } catch (error) {
      setNotice(message(error));
    }
  };
  const exportJSON = async () => {
    try {
      download(
        new Blob([JSON.stringify(await portableProject(project), null, 2)], {
          type: "application/json",
        }),
        filename(project.title) + ".kuchi.json",
      );
      setNotice("Project downloaded with its local media.");
    } catch (error) {
      setNotice(message(error));
    }
  };
  const importJSON = async (file: File) => {
    try {
      if (file.size > 100 * 1024 * 1024)
        throw new Error("Project files can be up to 100 MB.");
      const data = JSON.parse(await file.text());
      const checked = validateProject(data);
      const imported = await importAssets(data);
      checked.id = newId();
      for (const item of checked.clips) {
        const asset =
          typeof item.props.assetId === "string"
            ? imported.get(item.props.assetId)
            : undefined;
        if (asset) item.props.assetId = asset;
      }
      if (checked.audio)
        checked.audio.assetId =
          imported.get(checked.audio.assetId) ?? checked.audio.assetId;
      replace(checked);
      setNotice("Project imported.");
    } catch (error) {
      setNotice("Import failed. " + message(error));
    }
  };
  const exportVideo = async () => {
    if (!disclosed || (!freeLicense && !/^rm_pub_/.test(licenseKey))) return;
    const abort = new AbortController();
    controller.current = abort;
    setShowExport(false);
    setProgress(0);
    try {
      const projectSnapshot = validateProject(project);
      if (!frames) throw new Error("Add a clip before exporting.");
      const files = await projectAssets(projectSnapshot);
      const required = new Set(
        projectSnapshot.clips
          .filter((item) => item.component === "kuchi-image-slide")
          .map((item) => String(item.props.assetId)),
      );
      if (projectSnapshot.audio) required.add(projectSnapshot.audio.assetId);
      if ([...required].some((id) => !files.some((file) => file.id === id)))
        throw new Error("Add the missing image or audio before exporting.");
      await document.fonts.ready;
      const { canRenderMediaOnWeb, renderMediaOnWeb } =
        await import("@remotion/web-renderer");
      const options = {
        width: projectSnapshot.width,
        height: projectSnapshot.height,
        container: "mp4" as const,
        videoCodec: "h264" as const,
        muted: !projectSnapshot.audio,
      };
      const support = await canRenderMediaOnWeb(options);
      if (!support.canRender)
        throw new Error(
          support.issues
            .filter((issue) => issue.severity === "error")
            .map((issue) => issue.message)
            .join(" ") +
            " Download the project JSON and render it on a supported browser.",
        );
      player.current?.pause();
      const result = await renderMediaOnWeb({
        composition: {
          id: "KuchiVideo",
          component: EditorComposition,
          width: projectSnapshot.width,
          height: projectSnapshot.height,
          fps: projectSnapshot.fps,
          durationInFrames: frames,
          defaultProps: { project: projectSnapshot, assets },
        },
        inputProps: { project: projectSnapshot, assets },
        ...options,
        licenseKey: freeLicense ? "free-license" : licenseKey,
        isProduction: !["localhost", "127.0.0.1"].includes(location.hostname),
        signal: abort.signal,
        onProgress: ({ progress: next }) => setProgress(next),
      });
      download(
        await result.getBlob(),
        filename(projectSnapshot.title) + ".mp4",
      );
      setNotice("MP4 exported. Your project is saved in this browser.");
    } catch (error) {
      setNotice(
        abort.signal.aborted
          ? "Export cancelled. Your project is still saved."
          : "Export failed. " + message(error),
      );
    } finally {
      setProgress(null);
      controller.current = null;
    }
  };
  const seek = (next: number) => {
    const target = Math.max(0, Math.min(Math.max(0, frames - 1), next));
    player.current?.seekTo(target);
    setFrame(target);
  };
  return (
    <div className="ke" aria-busy={!ready}>
      <header className="ke-toolbar">
        <label className="ke-project-title">
          <span className="ke-sr">Project title</span>
          <input
            value={project.title}
            maxLength={200}
            onChange={(event) =>
              commit({
                ...project,
                title: event.target.value || "Untitled video",
              })
            }
            aria-label="Project title"
          />
        </label>
        <span className="ke-summary">
          {project.clips.length} {project.clips.length === 1 ? "clip" : "clips"} · {(frames / 30).toFixed(1)}s of 180s
        </span>
        <div className="ke-tools">
          <button
            type="button"
            onClick={undo}
            disabled={!history.past.length || progress !== null}
          >
            <Undo2 size={16} aria-hidden="true" /> Undo
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!history.future.length || progress !== null}
          >
            <Redo2 size={16} aria-hidden="true" /> Redo
          </button>
          <button
            type="button"
            onClick={() => {
              replace(createProject());
              setNotice(
                "New project. Earlier projects remain in Open project.",
              );
            }}
            disabled={!ready || progress !== null}
          >
            <Plus size={16} aria-hidden="true" /> New
          </button>
          <label className="ke-sr" htmlFor="ke-open">
            Open project
          </label>
          <select
            id="ke-open"
            value={project.id}
            onChange={(event) => {
              const next = saved.find((item) => item.id === event.target.value);
              if (next) replace(next);
            }}
            disabled={!ready || progress !== null}
          >
            <option value={project.id}>{project.title}</option>
            {saved
              .filter((item) => item.id !== project.id)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
          </select>
          <button
            type="button"
            onClick={() => portableInput.current?.click()}
            disabled={progress !== null}
          >
            <FolderInput size={16} aria-hidden="true" /> Import
          </button>
          <input
            ref={portableInput}
            className="ke-sr"
            type="file"
            accept="application/json,.json"
            aria-label="Import project JSON"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importJSON(file);
              event.target.value = "";
            }}
          />
          <button type="button" onClick={() => void exportJSON()}>
            <FileDown size={16} aria-hidden="true" /> Save JSON
          </button>
          <button
            className="ke-primary"
            type="button"
            onClick={() => setShowExport(true)}
            disabled={!frames || progress !== null}
          >
            <Download size={16} aria-hidden="true" /> Export MP4
          </button>
        </div>
      </header>
      <div className="ke-workspace">
        <aside className="ke-library" aria-label="Component library">
          <h2>Components</h2>
          <label className="ke-sr" htmlFor="ke-search">
            Search editor components
          </label>
          <input
            id="ke-search"
            type="search"
            placeholder="Search components"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />

          <div className="ke-component-list">
            {library.map((entry) => {
              const Icon = sceneIcons[entry.name] ?? ImageIcon;
              return (
              <button
                key={entry.name}
                type="button"
                onClick={() => add(entry.name)}
                disabled={!ready || progress !== null}
              >
                <span
                  className={"ke-component-art ke-art-" + entry.name}
                  aria-hidden="true"
                >
                  <Icon size={19} strokeWidth={1.75} />
                </span>
                <span>{entry.title}</span>
                <small>{(entry.durationInFrames / 30).toFixed(0)}s</small>
              </button>
              );
            })}
          </div>
          {!library.length && <p>No matching editor components.</p>}
          <a className="ke-catalog-link" href="/components">
            All components <ArrowUpRight size={15} aria-hidden="true" />
          </a>
          <p className="ke-muted">
            Only the scenes above support browser export.
          </p>
        </aside>
        <section className="ke-stage" aria-label="Video preview">
          <div
            className="ke-preview-shell"
            style={{ aspectRatio: `${project.width}/${project.height}`, maxWidth: project.height > project.width ? 300 : 1080 }}
          >
            {frames > 0 ? (
              <Player
                key={project.id}
                ref={player}
                component={EditorComposition}
                inputProps={inputProps}
                durationInFrames={frames}
                fps={30}
                compositionWidth={project.width}
                compositionHeight={project.height}
                controls
                style={{ width: "100%", height: "100%" }}
                errorFallback={({ error }) => (
                  <div className="ke-preview-error">
                    Preview unavailable. {error.message}
                  </div>
                )}
              />
            ) : (
              <div className="ke-empty">
                <Clapperboard size={32} strokeWidth={1.5} aria-hidden="true" />
                <p>Add a component to build your video</p>
              </div>
            )}
          </div>
          <div className="ke-preview-controls">
            <span>
              {formatTimecode(frame / 30)} / {formatTimecode(frames / 30)}
            </span>
            <label>
              Canvas{" "}
              <select
                aria-label="Canvas preset"
                value={`${project.width}x${project.height}`}
                onChange={(event) => {
                  const [width, height] = event.target.value
                    .split("x")
                    .map(Number);
                  commit({ ...project, width, height });
                }}
                disabled={progress !== null}
              >
                <option value="1280x720">1280 × 720</option>
                <option value="1920x1080">1920 × 1080</option>
                <option value="1080x1920">1080 × 1920</option>
              </select>
            </label>
          </div>
        </section>
        <aside className="ke-properties" aria-label="Edit clip">
          <h2>Edit clip</h2>
          {clip ? (
            <>
              <p>
                {
                  EDITOR_COMPONENTS.find(
                    (entry) => entry.name === clip.component,
                  )?.title
                }
              </p>
              <label>
                Length in frames
                <input
                  aria-label="Clip length in frames"
                  type="number"
                  min="1"
                  max={MAX_FRAMES}
                  value={clip.durationInFrames}
                  onChange={(event) =>
                    updateClip({ durationInFrames: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                Start component at frame
                <input
                  type="number"
                  min="0"
                  max={MAX_FRAMES}
                  value={clip.trimBefore}
                  onChange={(event) =>
                    updateClip({ trimBefore: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                Background
                <input
                  type="color"
                  value={clip.background}
                  onChange={(event) =>
                    updateClip({ background: event.target.value })
                  }
                />
              </label>
              <label>
                Font
                <select
                  value={clip.font}
                  onChange={(event) => updateClip({ font: event.target.value })}
                >
                  {FONT_OPTIONS.map((font) => (
                    <option key={font}>{font}</option>
                  ))}
                </select>
              </label>
              {Object.entries(clip.props)
                .filter(([key]) => key !== "assetId")
                .map(([key, value]) => (
                  <label key={key}>
                    {key
                      .replace(/([A-Z])/g, " $1")
                      .replace(/^./, (c) => c.toUpperCase())}
                    {typeof value === "number" ? (
                      <input
                        type="number"
                        value={value}
                        min={key === "fontSize" ? 12 : 0}
                        max={key === "fontSize" ? 160 : 10000}
                        onChange={(event) =>
                          setProp(key, Number(event.target.value))
                        }
                      />
                    ) : key.toLowerCase().includes("color") ? (
                      <input
                        type="color"
                        value={String(value)}
                        onChange={(event) => setProp(key, event.target.value)}
                      />
                    ) : key === "fit" ? (
                      <select
                        value={String(value)}
                        onChange={(event) => setProp(key, event.target.value)}
                      >
                        <option value="contain">Fit image</option>
                        <option value="cover">Fill canvas</option>
                      </select>
                    ) : (
                      <textarea
                        value={String(value)}
                        maxLength={4000}
                        rows={3}
                        onChange={(event) => setProp(key, event.target.value)}
                      />
                    )}
                  </label>
                ))}
              {clip.component === "kuchi-image-slide" && (
                <label className="ke-file-label">
                  Your image
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void upload(file, "image");
                      event.target.value = "";
                    }}
                  />
                  {clip.props.assetId &&
                    !assets[String(clip.props.assetId)] && (
                      <span className="ke-muted">
                        Image missing. Attach it again.
                      </span>
                    )}
                </label>
              )}
              <div className="ke-property-actions">
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...clip, id: newId() };
                    pendingSeek.current =
                      frames + Math.min(30, next.durationInFrames - 1);
                    commit({ ...project, clips: [...project.clips, next] });
                    setSelected(next.id);
                  }}
                >
                  <Copy size={16} aria-hidden="true" /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commit({
                      ...project,
                      clips: project.clips.filter(
                        (item) => item.id !== clip.id,
                      ),
                    });
                    setSelected(null);
                  }}
                >
                  <Trash2 size={16} aria-hidden="true" /> Delete
                </button>
              </div>
            </>
          ) : (
            <p className="ke-muted">
              Select a timeline clip to edit its words, colors, images, and
              length.
            </p>
          )}
        </aside>
      </div>
      <section className="ke-timeline-section" aria-label="Timeline">
        <div className="ke-timeline-tools">
          <h2>Timeline</h2>
          <label>
            Zoom
            <input
              aria-label="Timeline zoom"
              type="range"
              min="12"
              max="120"
              step="4"
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
            />
          </label>
          <button
            type="button"
            onClick={() =>
              setZoom(
                Math.min(
                  120,
                  Math.max(
                    12,
                    (timeline.current?.clientWidth ?? 600) /
                      Math.max(1, frames / 30),
                  ),
                ),
              )
            }
          >
            Fit
          </button>
        </div>
        <div className="ke-timeline-scroll" ref={timeline}>
          <div
            className="ke-timeline"
            style={{ width: Math.max(600, (frames / 30) * zoom) }}
          >
            <div
              className="ke-ruler"
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect();
                seek(Math.round(((event.clientX - box.left) / zoom) * 30));
              }}
            >
              {rulerTicks(Math.max(12, frames / 30), zoom).map((tick) => (
                <span key={tick.seconds} style={{ left: tick.x }}>
                  {tick.major ? formatTimecode(tick.seconds) : "·"}
                </span>
              ))}
            </div>
            <div className="ke-clips">
              {project.clips.map((item, index) => (
                <button
                  key={item.id}
                  className={item.id === selected ? "is-selected" : ""}
                  type="button"
                  draggable
                  disabled={progress !== null}
                  style={{
                    width: Math.max(28, (item.durationInFrames / 30) * zoom),
                    backgroundColor: item.background,
                  }}
                  aria-pressed={item.id === selected}
                  onDragStart={() => {
                    dragged.current = index;
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragged.current !== null)
                      reorder(dragged.current, index);
                    dragged.current = null;
                  }}
                  onClick={() => {
                    setSelected(item.id);
                    seek(
                      project.clips
                        .slice(0, index)
                        .reduce(
                          (sum, entry) => sum + entry.durationInFrames,
                          0,
                        ),
                    );
                  }}
                  onKeyDown={(event) => {
                    if (event.altKey && event.key === "ArrowLeft") {
                      event.preventDefault();
                      reorder(index, index - 1);
                    }
                    if (event.altKey && event.key === "ArrowRight") {
                      event.preventDefault();
                      reorder(index, index + 1);
                    }
                  }}
                >
                  <span>
                    {
                      EDITOR_COMPONENTS.find(
                        (entry) => entry.name === item.component,
                      )?.title
                    }
                  </span>
                  <small>{(item.durationInFrames / 30).toFixed(1)}s</small>
                </button>
              ))}
            </div>
            {frames > 0 && (
              <div
                className="ke-playhead"
                style={{ left: (frame / 30) * zoom }}
                aria-hidden="true"
              />
            )}
          </div>
        </div>
        {!frames && (
          <p className="ke-muted ke-timeline-hint">
            Add components from the library to start the timeline.
          </p>
        )}
        {frames > 0 && (
          <label className="ke-scrubber">
            <span className="ke-sr">Playback frame</span>
            <input
              aria-label="Playback frame"
              type="range"
              min="0"
              max={frames - 1}
              value={Math.min(frame, frames - 1)}
              onChange={(event) => seek(Number(event.target.value))}
            />
          </label>
        )}
        <p className="ke-muted ke-timeline-hint">
          Drag clips to reorder, or select a clip and press Alt + Left or Right.
        </p>
      </section>
      <section className="ke-audio" aria-label="Soundtrack">
        <label className="ke-file-label">
          <Music2 size={16} aria-hidden="true" />
          {project.audio ? "Replace audio" : "Add audio"}
          <input
            type="file"
            accept="audio/*"
            disabled={progress !== null}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file, "audio");
              event.target.value = "";
            }}
          />
        </label>
        {project.audio && (
          <>
            <span>{project.audio.name}</span>
            <label>
              Volume
              <input
                aria-label="Audio volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={project.audio.volume}
                onChange={(event) =>
                  commit({
                    ...project,
                    audio: {
                      ...project.audio!,
                      volume: Number(event.target.value),
                    },
                  })
                }
              />
            </label>
            <label>
              Start at seconds
              <input
                aria-label="Audio start in seconds"
                type="number"
                min="0"
                max={project.audio.durationSeconds - 0.01}
                step="0.1"
                value={project.audio.trimStart}
                onChange={(event) =>
                  commit({
                    ...project,
                    audio: {
                      ...project.audio!,
                      trimStart: Number(event.target.value),
                    },
                  })
                }
              />
            </label>
            <button
              type="button"
              onClick={() => {
                const { audio, ...rest } = project;
                commit(rest);
              }}
            >
              Remove audio
            </button>
            {!assets[project.audio.assetId] && (
              <span>Audio missing. Attach it again.</span>
            )}
          </>
        )}
      </section>
      <footer className="ke-status">
        <p role="status" aria-live="polite">
          {notice}
        </p>
        <span>30 fps · Projects saved on this device</span>
      </footer>
      {progress !== null && (
        <div className="ke-export-progress" role="status">
          <label>
            Exporting {Math.round(progress * 100)}%
            <progress value={progress} max="1" />
          </label>
          <button type="button" onClick={() => controller.current?.abort()}>
            Cancel export
          </button>
        </div>
      )}
      {showExport && (
        <dialog
          className="ke-export-dialog"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => setShowExport(false)}
          aria-labelledby="ke-export-title"
        >
          <h2 id="ke-export-title">Export your video</h2>
          <p>
            Frames are rendered and encoded in this browser. Remotion sends
            render telemetry to its licensing service. Your project and media
            stay on this device.
          </p>
          <p>
            <a
              href="https://www.remotion.dev/docs/terms"
              target="_blank"
              rel="noopener"
            >
              Remotion license terms
            </a>{" "}
            ·{" "}
            <a
              href="https://www.remotion.dev/docs/licensing"
              target="_blank"
              rel="noopener"
            >
              Render telemetry
            </a>
          </p>
          <label className="ke-check">
            <input
              type="checkbox"
              checked={disclosed}
              onChange={(event) => setDisclosed(event.target.checked)}
            />
            I understand the render telemetry and applicable Remotion licensing.
          </label>
          {!publicLicenseKey && (
            <>
              <label className="ke-check">
                <input
                  type="checkbox"
                  checked={freeLicense}
                  onChange={(event) => setFreeLicense(event.target.checked)}
                />
                I qualify for Remotion’s free license.
              </label>
              <label>
                Or use a public Remotion license key
                <input
                  value={licenseKey}
                  onChange={(event) => {
                    setLicenseKey(event.target.value);
                    setFreeLicense(false);
                  }}
                  placeholder="rm_pub_…"
                  autoComplete="off"
                />
              </label>
            </>
          )}
          <div className="ke-property-actions">
            <button type="button" onClick={() => setShowExport(false)}>
              Back to editor
            </button>
            <button
              className="ke-primary"
              type="button"
              disabled={
                !disclosed || (!freeLicense && !/^rm_pub_/.test(licenseKey))
              }
              onClick={() => void exportVideo()}
            >
              Render MP4
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
