export type AudioSeekPlayer = { seekTo(seconds: number): Promise<void>; play(): void | Promise<void> };
export type AudioSeekTransition = {
  prepare(): void;
  jump(seconds: number, options?: { play?: boolean; fade?: boolean }): Promise<void>;
  cancel(): void;
  dispose(): void;
};
