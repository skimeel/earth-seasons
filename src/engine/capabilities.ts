import type { RenderMode } from '../types';

export interface CapabilitySnapshot {
  webglAvailable: boolean;
  reducedMotion: boolean;
  initialRenderMode: RenderMode;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function detectWebGL(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }

  try {
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') {
      return false;
    }

    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) {
      return false;
    }

    const loseContextExt = gl.getExtension?.('WEBGL_lose_context') as
      | { loseContext?: () => void }
      | null
      | undefined;
    loseContextExt?.loseContext?.();
    return true;
  } catch {
    return false;
  }
}

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return Boolean(window.matchMedia(REDUCED_MOTION_QUERY)?.matches);
  } catch {
    return false;
  }
}

export function detectCapabilities(overrides?: {
  webglAvailable?: boolean;
  reducedMotion?: boolean;
}): CapabilitySnapshot {
  const webglAvailable = overrides?.webglAvailable ?? detectWebGL();
  const reducedMotion = overrides?.reducedMotion ?? detectReducedMotion();
  const initialRenderMode: RenderMode = webglAvailable && !reducedMotion ? '3d' : '2d';

  return {
    webglAvailable,
    reducedMotion,
    initialRenderMode,
  };
}

export function watchReducedMotion(onChange: (reduced: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  let mql: MediaQueryList | undefined;
  try {
    mql = window.matchMedia(REDUCED_MOTION_QUERY);
  } catch {
    return () => {};
  }
  if (!mql) {
    return () => {};
  }

  const listener = (event: MediaQueryListEvent) => {
    onChange(Boolean(event.matches));
  };

  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', listener);
    return () => {
      mql.removeEventListener('change', listener);
    };
  }

  if (typeof mql.addListener === 'function') {
    mql.addListener(listener);
    return () => {
      mql.removeListener(listener);
    };
  }

  return () => {};
}
