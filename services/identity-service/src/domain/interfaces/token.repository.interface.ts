import { RefreshTokenEntity } from '../entities/refresh-token.entity';

export const TOKEN_REPOSITORY_TOKEN = Symbol('ITokenRepository');

export type CreateRefreshTokenInput = Omit<
  RefreshTokenEntity,
  'id' | 'createdAt' | 'isExpired' | 'isValid'
>;

export interface ITokenRepository {
  create(token: CreateRefreshTokenInput): Promise<RefreshTokenEntity>;
  findByHash(hashedToken: string): Promise<RefreshTokenEntity | null>;
  revokeByFamily(tokenFamily: string): Promise<void>;
  /** Revokes an unused token. Returns false if it was already revoked. */
  consume(id: string): Promise<boolean>;
  deleteExpired(): Promise<number>;
}
