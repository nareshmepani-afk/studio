import https from 'node:https';
import { EventEmitter } from 'node:events';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { planeHttpsRequest, type PlaneConfig } from '@/lib/planeClient';

const TEST_CFG: PlaneConfig = {
  apiKey: 'plane_test_key',
  workspaceSlug: 'memory-weaver-studio',
  projectId: 'proj-1',
};

describe('Plane.so Client Timeout Resilience & Sync Parity', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('retries idempotent GET once after a socket timeout and succeeds on attempt 2', async () => {
    let calls = 0;
    vi.spyOn(https, 'request').mockImplementation(((_opts: any, cb: any) => {
      calls++;
      const req: any = new EventEmitter();
      req.write = vi.fn();
      req.setTimeout = (_ms: number, onTimeout: () => void) => {
        if (calls === 1) {
          setTimeout(onTimeout, 5);
        }
      };
      req.destroy = (err: Error) => {
        req.emit('error', err);
      };
      req.end = () => {
        if (calls === 2) {
          const res: any = new EventEmitter();
          res.statusCode = 200;
          cb(res);
          res.emit('data', JSON.stringify({ id: 'uuid-1', sequence_id: 472 }));
          res.emit('end');
        }
      };
      return req;
    }) as any);

    const res = await planeHttpsRequest(TEST_CFG, 'GET', '/api/v1/workspaces/w/work-items/MW-472/', undefined, 50);
    expect(calls).toBe(2);
    expect(res.status).toBe(200);
    expect(res.data.sequence_id).toBe(472);
  });

  it('does not blindly retry non-idempotent POST on timeout (prevents duplicate Plane issues)', async () => {
    let calls = 0;
    vi.spyOn(https, 'request').mockImplementation((() => {
      calls++;
      const req: any = new EventEmitter();
      req.write = vi.fn();
      req.setTimeout = (_ms: number, onTimeout: () => void) => {
        setTimeout(onTimeout, 5);
      };
      req.destroy = (err: Error) => {
        req.emit('error', err);
      };
      req.end = vi.fn();
      return req;
    }) as any);

    await expect(
      planeHttpsRequest(TEST_CFG, 'POST', '/api/v1/workspaces/w/projects/p/issues/', { name: 'Bug' }, 50)
    ).rejects.toThrow(/timed out/i);
    expect(calls).toBe(1);
  });
});
