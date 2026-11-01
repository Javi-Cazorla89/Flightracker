// Typed access to the Lucent runtime (bundle.js assigns window.Lucent when imported).
import './bundle.js';

export type LucentTheme = 'auto' | 'light' | 'dark' | 'light-hc' | 'dark-hc';

export interface LucentApi {
  init(opts?: { theme?: LucentTheme | false; glassLevel?: number; adaptive?: boolean; refraction?: boolean | { scale?: number; edge?: number; force?: boolean } }): LucentApi;
  setTheme(mode: LucentTheme): string;
  setGlassLevel(v: number): number;
  refreshTones(): void;
  materialize(el: Element, show?: boolean): void;
  enableRefraction(opts?: { scale?: number; edge?: number; force?: boolean }): boolean;
  disableRefraction(): void;
  isChromium(): boolean;
}

declare global {
  interface Window {
    Lucent: LucentApi;
  }
}

export const Lucent = (): LucentApi => window.Lucent;
