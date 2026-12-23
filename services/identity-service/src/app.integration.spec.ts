import { INestApplication } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { createApp } from './app.factory';

// Needs PostgreSQL and Redis: docker compose up -d postgres redis && npx prisma migrate deploy
const describeIntegration = process.env.RUN_INTEGRATION_TESTS ? describe : describe.skip;

describeIntegration('Identity API (PostgreSQL + Redis)', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    app = await createApp();
    await app.listen(0);
    baseUrl = (await app.getUrl()).replace('[::1]', 'localhost');
  }, 30_000);

  afterAll(() => app?.close());

  const post = (path: string, body: object, token?: string) =>
    fetch(`${baseUrl}/api/v1/auth/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
    });

  it('serves /health without the API prefix', async () => {
    expect((await fetch(`${baseUrl}/health`)).status).toBe(200);
  });

  it('registers, logs in, rotates the refresh token and logs out', async () => {
    const email = `user-${randomBytes(6).toString('hex')}@example.com`;
    const password = `Xyz-1${randomBytes(12).toString('hex')}`; // letters after d used to be rejected
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const profile = { email, password, firstName: 'Test', lastName: 'User' };

    expect((await post('register', profile)).status).toBe(201);
    expect((await post('register', profile)).status).toBe(409);
    expect((await post('login', { email, password: 'wrong', codeVerifier, codeChallenge })).status).toBe(401);

    const login = await post('login', { email, password, codeVerifier, codeChallenge });
    expect(login.status).toBe(200);
    const first = await login.json();

    const refreshed = await post('refresh', { refreshToken: first.refreshToken });
    expect(refreshed.status).toBe(200);
    const second = await refreshed.json();

    expect((await post('logout', { refreshToken: second.refreshToken }, second.accessToken)).status).toBe(204);
    expect((await post('refresh', { refreshToken: second.refreshToken })).status).toBe(401);
    expect((await post('logout', { refreshToken: second.refreshToken }, second.accessToken)).status).toBe(401);
  }, 30_000);

  it('returns 401, not 500, for a refresh token with a malformed family', async () => {
    const response = await post('refresh', { refreshToken: 'not-a-uuid.garbage' });
    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
  });
});
