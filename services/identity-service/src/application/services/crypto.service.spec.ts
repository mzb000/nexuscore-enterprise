import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.service';

describe('CryptoService', () => {
  let service: CryptoService;

  beforeEach(() => {
    const mockConfig = {
      get: jest.fn((key: string, defaultValue?: string) => defaultValue),
    } as unknown as ConfigService;
    service = new CryptoService(mockConfig);
  });

  it('hashes and verifies passwords with bcrypt', async () => {
    const hash = await service.hashPassword('NexusCore#2026');
    expect(await service.verifyPassword('NexusCore#2026', hash)).toBe(true);
    expect(await service.verifyPassword('wrong-password', hash)).toBe(false);
  });

  it('validates PKCE S256 challenges safely including mismatched lengths', () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

    expect(service.verifyPkce(verifier, challenge)).toBe(true);
    expect(service.verifyPkce(verifier, 'short')).toBe(false);
    expect(service.verifyPkce('', challenge)).toBe(false);
  });

  it('signs and verifies RS256 access tokens', async () => {
    const token = await service.signAccessToken({
      sub: 'user-123',
      email: 'dev@nexuscore.io',
      role: 'CUSTOMER',
      jti: 'jti-123',
    });

    const payload = await service.verifyAccessToken(token);
    expect(payload.sub).toBe('user-123');
    expect(payload.email).toBe('dev@nexuscore.io');
    expect(payload.role).toBe('CUSTOMER');
  });

  it('hashes tokens deterministically with SHA-256', () => {
    const first = service.hashToken('sample-token');
    const second = service.hashToken('sample-token');
    expect(first).toHaveLength(64);
    expect(first).toBe(second);
  });
});
