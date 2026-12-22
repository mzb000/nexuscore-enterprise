import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { RefreshTokenEntity } from '../../domain/entities/refresh-token.entity';
import { UserEntity, UserRole, UserStatus } from '../../domain/entities/user.entity';
import {
  AccountDisabledException,
  AccountLockedException,
  InvalidCredentialsException,
} from '../../domain/exceptions/domain.exceptions';
import { CryptoService } from '../services/crypto.service';
import { LoginPkceUseCase } from './login-pkce.use-case';
import { LogoutUseCase } from './logout.use-case';
import { RefreshTokenUseCase } from './refresh-token.use-case';

const VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';

// Same fields as UserEntity, but writable so the fakes can update them
type Row = { -readonly [K in keyof UserEntity]?: UserEntity[K] };

function setup(status = UserStatus.ACTIVE) {
  const user = new UserEntity(
    'user-1', 'a@b.co', 'hash', 'A', 'B', UserRole.CUSTOMER, status, true, 0, null, null, new Date(), new Date(),
  );
  const row = user as Row;
  const userRepo = {
    findByEmail: async () => user,
    findById: async () => user,
    updateLoginSuccess: async () => {
      row.failedAttempts = 0;
      row.lockedUntil = null;
    },
    recordFailedAttempt: async (_: string, restart: boolean) => {
      if (restart) row.lockedUntil = null;
      return (row.failedAttempts = restart ? 1 : user.failedAttempts + 1);
    },
    lockUntil: async (_: string, until: Date) => {
      row.lockedUntil = until;
    },
  };

  const tokens: RefreshTokenEntity[] = [];
  const revoke = (t: RefreshTokenEntity) => ((t as { isRevoked: boolean }).isRevoked = true);
  const tokenRepo = {
    create: async (t: any) => {
      const entity = new RefreshTokenEntity(
        randomUUID(), t.tokenFamily, t.hashedToken, false, t.expiresAt, new Date(), t.userId,
      );
      tokens.push(entity);
      return entity;
    },
    findByHash: async (hash: string) => tokens.find((t) => t.hashedToken === hash) ?? null,
    revokeByFamily: async (family: string) => tokens.filter((t) => t.tokenFamily === family).forEach(revoke),
    consume: async (id: string) => {
      const token = tokens.find((t) => t.id === id && !t.isRevoked);
      if (token) revoke(token);
      return !!token;
    },
  };

  const store = new Map<string, string>();
  const redis = {
    set: async (k: string, v: string) => void store.set(k, v),
    get: async (k: string) => store.get(k) ?? null,
    del: async (k: string) => Number(store.delete(k)),
    blacklistJti: async (jti: string) => void store.set(`blacklist:${jti}`, '1'),
  };

  const crypto = new CryptoService({ get: (_: string, fallback?: string) => fallback } as unknown as ConfigService);
  jest.spyOn(crypto, 'verifyPassword').mockImplementation(async (password) => password === 'right');

  const login = new LoginPkceUseCase(userRepo as any, tokenRepo as any, crypto, redis as any);
  const attempt = (password: string) =>
    login.execute({ email: 'a@b.co', password, codeVerifier: VERIFIER, codeChallenge: CHALLENGE });

  return {
    row, tokens, store, attempt,
    refresh: new RefreshTokenUseCase(tokenRepo as any, userRepo as any, crypto, redis as any),
    logout: new LogoutUseCase(tokenRepo as any, crypto, redis as any),
  };
}

describe('login', () => {
  it('locks after five wrong passwords and unlocks once the lock expires', async () => {
    const { attempt, row } = setup();
    for (let i = 0; i < 5; i++) {
      await expect(attempt('wrong')).rejects.toThrow(InvalidCredentialsException);
    }
    await expect(attempt('right')).rejects.toThrow(AccountLockedException);

    row.lockedUntil = new Date(Date.now() - 1000);
    // One more mistake after the lock must not lock the account again
    await expect(attempt('wrong')).rejects.toThrow(InvalidCredentialsException);
    await expect(attempt('right')).resolves.toMatchObject({ tokenType: 'Bearer' });
  });

  it.each([UserStatus.SUSPENDED, UserStatus.PENDING_VERIFICATION])('refuses %s accounts', async (status) => {
    await expect(setup(status).attempt('right')).rejects.toThrow(AccountDisabledException);
  });
});

describe('refresh token rotation', () => {
  it('rotates the token and revokes the whole family when an old one is reused', async () => {
    const { attempt, refresh, tokens, store } = setup();
    const first = await attempt('right');
    const second = await refresh.execute(first.refreshToken);

    await expect(refresh.execute(first.refreshToken)).rejects.toThrow('Token reuse detected');
    await expect(refresh.execute(second.refreshToken)).rejects.toThrow('Token reuse detected');
    expect(tokens.every((t) => t.isRevoked)).toBe(true);
    expect([...store.keys()].some((k) => k.startsWith('blacklist:'))).toBe(true);
  });

  it('does not let a stolen token escape into a different family', async () => {
    const { attempt, refresh, tokens } = setup();
    const { refreshToken } = await attempt('right');
    const forged = `${randomUUID()}.${refreshToken.split('.')[1]}`;

    await expect(refresh.execute(forged)).rejects.toThrow('Token reuse detected');
    expect(tokens).toHaveLength(1);
    expect(tokens[0].isRevoked).toBe(true);
  });

  it('issues only one new token when the same token is used in parallel', async () => {
    const { attempt, refresh } = setup();
    const { refreshToken } = await attempt('right');
    const results = await Promise.allSettled([refresh.execute(refreshToken), refresh.execute(refreshToken)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('rejects refresh after the account is suspended', async () => {
    const { attempt, refresh, row } = setup();
    const { refreshToken } = await attempt('right');
    row.status = UserStatus.SUSPENDED;
    await expect(refresh.execute(refreshToken)).rejects.toThrow('inactive or locked');
  });
});

describe('logout', () => {
  it("cannot end another user's session", async () => {
    const { attempt, logout, tokens } = setup();
    const { refreshToken } = await attempt('right');

    await logout.execute(refreshToken, 'someone-else');
    expect(tokens[0].isRevoked).toBe(false);

    await logout.execute(refreshToken, 'user-1');
    expect(tokens[0].isRevoked).toBe(true);
  });
});
