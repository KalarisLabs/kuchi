// The editor uses locally loaded fonts so previews and exported frames share a face.
export {
  defaultDarkTheme,
  defaultLightTheme,
  useKuchiTheme,
} from "../../registry/files/lib/kuchi-ui/theme";
export type { KuchiTheme } from "../../registry/files/lib/kuchi-ui/theme";
export {
  mixOklch,
  withAlpha,
  parseColor,
  rgbToOklch,
} from "../../registry/files/lib/kuchi-ui/color";
export function resolveFont(font?: string) {
  if (!font) return undefined;
  return font === "Inter" ? "Inter Variable, sans-serif" : font;
}
