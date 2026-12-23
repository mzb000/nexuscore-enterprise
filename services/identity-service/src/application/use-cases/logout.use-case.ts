import { Injectable, Inject } from '@nestjs/common';
import { ITokenRepository, TOKEN_REPOSITORY_TOKEN } from '../../domain/interfaces/token.repository.interface';
import { CryptoService } from '../services/crypto.service';
import { RedisService } from '../../infrastructure/redis/redis.service';

@Injectable()
export class LogoutUseCase {
  constructor(
    @Inject(TOKEN_REPOSITORY_TOKEN) private readonly tokenRepo: ITokenRepository,
    private readonly crypto: CryptoService,
    private readonly redis: RedisService,
  ) {}

  public async execute(compositeToken: string, userId: string, jti?: string): Promise<void> {
    // Look the token up instead of trusting its family prefix, so that a caller can only
    // end their own session
    const [, rawToken] = compositeToken.split('.');
    const token = rawToken ? await this.tokenRepo.findByHash(this.crypto.hashToken(rawToken)) : null;
    if (token && token.userId === userId) {
      await this.tokenRepo.revokeByFamily(token.tokenFamily);
      await this.redis.del(`session:${userId}:${token.tokenFamily}`);
    }

    if (jti) {
      // Blacklist JTI in Redis for the remainder of its 15-minute access token lifespan
      await this.redis.blacklistJti(jti, 900);
    }
  }
}
