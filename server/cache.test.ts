import { describe, expect, it, vi } from 'vitest';
import { cached } from './cache.ts';

describe('cached', () => {
  it('shares one upstream call between callers that ask at the same time', async () => {
    const load = vi.fn(() => new Promise<number>((resolve) => setTimeout(() => resolve(7), 5)));
    expect(await Promise.all([cached('shared', 1000, load), cached('shared', 1000, load)])).toEqual([7, 7]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads again once the time to live has passed', async () => {
    const load = vi.fn(async () => 1);
    await cached('short', 10, load);
    await new Promise((resolve) => setTimeout(resolve, 30));
    await cached('short', 10, load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not remember a failure', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce('up');
    await expect(cached('flaky', 1000, load)).rejects.toThrow('down');
    expect(await cached('flaky', 1000, load)).toBe('up');
  });
});
