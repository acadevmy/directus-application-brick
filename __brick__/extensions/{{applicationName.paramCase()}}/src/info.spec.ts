import { describe, expect, it } from 'vitest';

import info from './info.ts';

type Handler = (request: unknown, response: { json(body: unknown): void }) => void;

describe('info endpoint', () => {
  it('should answer with the environment when it is called', () => {
    // Arrange
    const routes = new Map<string, Handler>();
    const router = {
      get: (path: string, handler: Handler): void => {
        routes.set(path, handler);
      },
    };
    let body: unknown;
    const register = info as unknown as (
      router: unknown,
      context: { env: Record<string, string> },
    ) => void;
    register(router, { env: { DEVMY_ENV: 'staging' } });

    // Act
    routes.get('/')!({}, { json: (sent) => (body = sent) });

    // Assert
    expect(body).toEqual({ status: 'ok', environment: 'staging' });
  });
});
