export interface Clip {
  id: string;
  component: string;
  props: Record<string, string | number | boolean>;
  durationInFrames: number;
  trimBefore: number;
  background: string;
  font: string;
}
export interface Project {
  version: 1;
  id: string;
  title: string;
  width: number;
  height: number;
  fps: 30;
  clips: Clip[];
  audio?: {
    assetId: string;
    name: string;
    volume: number;
    trimStart: number;
    durationSeconds: number;
  };
}
export const PROJECT_VERSION: 1;
export const FPS: 30;
export const MAX_FRAMES: number;
export const EDITOR_COMPONENTS: Array<{
  name: string;
  title: string;
  category: string;
  durationInFrames: number;
  props: Record<string, string | number | boolean>;
}>;
export function newId(): string;
export function totalFrames(project: Project): number;
export function createProject(): Project;
export function validateProject(value: unknown): Project;
export function moveItem<T>(items: T[], from: number, to: number): T[];
