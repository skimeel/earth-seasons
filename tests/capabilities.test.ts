import { describe, expect, it, vi } from 'vitest';
import { detectCapabilities, detectWebGL, watchReducedMotion } from '../src/engine/capabilities';

describe('capabilities', () => {
  it('chooses 3d only when WebGL is available and reducedMotion is false', () => {
    expect(detectCapabilities({ webglAvailable: true, reducedMotion: false }).initialRenderMode).toBe('3d');
    expect(detectCapabilities({ webglAvailable: false, reducedMotion: false }).initialRenderMode).toBe('2d');
    expect(detectCapabilities({ webglAvailable: true, reducedMotion: true }).initialRenderMode).toBe('2d');
  });

  it('detectWebGL returns boolean safely in jsdom without crashing', () => {
    expect(typeof detectWebGL()).toBe('boolean');
  });

  it('detectWebGL releases context when a WebGL context is available', () => {
    const loseContext = vi.fn();
    const getExtension = vi.fn(() => ({ loseContext }));
    const getContext = vi.fn((type: string) => (type === 'webgl2' ? { getExtension } : null));
    const createElementSpy = vi
      .spyOn(document, 'createElement')
      .mockReturnValue({ getContext } as unknown as HTMLCanvasElement);

    expect(detectWebGL()).toBe(true);
    expect(getExtension).toHaveBeenCalledWith('WEBGL_lose_context');
    expect(loseContext).toHaveBeenCalledTimes(1);

    createElementSpy.mockRestore();
  });

  it('notifies listener when prefers-reduced-motion media query changes', () => {
    let handler: ((e: MediaQueryListEvent) => void) | undefined;
    const removeEventListener = vi.fn();
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => {
        handler = fn;
      },
      removeEventListener,
    }));
    const onChange = vi.fn();
    const stop = watchReducedMotion(onChange);
    handler?.({ matches: true } as MediaQueryListEvent);
    expect(onChange).toHaveBeenCalledWith(true);
    stop();
    expect(removeEventListener).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
