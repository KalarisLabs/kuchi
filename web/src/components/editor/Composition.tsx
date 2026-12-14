import {
  AbsoluteFill,
  Img,
  Sequence,
  useCurrentFrame,
  interpolate,
} from "remotion";
import { Audio } from "@remotion/media";
import type { Clip, Project } from "../../lib/editor/project.mjs";
import { TextReveal } from "./source/text-reveal";
import { TextBuild } from "./source/text-build";
import { TextSwell } from "./source/text-swell";
import { TextHighlight } from "./source/text-highlight";

function ClipContent({
  clip,
  assets,
}: {
  clip: Clip;
  assets: Record<string, string>;
}) {
  const props = { ...clip.props, fontFamily: clip.font, mode: "dark" as const };
  if (clip.component === "text-reveal") return <TextReveal {...props} />;
  if (clip.component === "text-build")
    return <TextBuild text={String(clip.props.text ?? "")} {...props} />;
  if (clip.component === "text-swell") return <TextSwell {...props} />;
  if (clip.component === "text-highlight")
    return (
      <TextHighlight
        highlight={String(clip.props.highlight ?? "")}
        preset="underline"
        {...props}
      />
    );
  const src = assets[String(clip.props.assetId)];
  if (!src)
    return (
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          fontSize: 32,
          color: "#aaa",
        }}
      >
        Add your image in Edit clip
      </AbsoluteFill>
    );
  return (
    <ImageSlide
      src={src}
      fit={clip.props.fit === "cover" ? "cover" : "contain"}
    />
  );
}
function ImageSlide({ src, fit }: { src: string; fit: "contain" | "cover" }) {
  const frame = useCurrentFrame();
  return (
    <Img
      src={src}
      style={{
        width: "100%",
        height: "100%",
        objectFit: fit,
        opacity: interpolate(frame, [0, 12], [0, 1], {
          extrapolateRight: "clamp",
        }),
      }}
    />
  );
}
export function EditorComposition({
  project,
  assets = {},
}: {
  project: Project;
  assets?: Record<string, string>;
}) {
  let start = 0;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#151515",
        fontFamily: "Inter Variable, sans-serif",
      }}
    >
      {project.clips.map((clip) => {
        const from = start;
        start += clip.durationInFrames;
        return (
          <Sequence
            key={clip.id}
            from={from}
            durationInFrames={clip.durationInFrames}
          >
            <AbsoluteFill style={{ backgroundColor: clip.background }}>
              <Sequence from={-clip.trimBefore}>
                <ClipContent clip={clip} assets={assets} />
              </Sequence>
            </AbsoluteFill>
          </Sequence>
        );
      })}
      {project.audio && assets[project.audio.assetId] && (
        <Audio
          src={assets[project.audio.assetId]}
          volume={project.audio.volume}
          trimBefore={Math.round(project.audio.trimStart * project.fps)}
        />
      )}
    </AbsoluteFill>
  );
}
