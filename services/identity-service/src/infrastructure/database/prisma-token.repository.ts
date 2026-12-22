import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import {
  CreateRefreshTokenInput,
  ITokenRepository,
} from '../../domain/interfaces/token.repository.interface';
import { RefreshTokenEntity } from '../../domain/entities/refresh-token.entity';

@Injectable()
export class PrismaTokenRepository implements ITokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  public async create(data: CreateRefreshTokenInput): Promise<RefreshTokenEntity> {
    const record = await this.prisma.refreshToken.create({
      data: {
        tokenFamily: data.tokenFamily,
        hashedToken: data.hashedToken,
        isRevoked: data.isRevoked,
        expiresAt: data.expiresAt,
        userId: data.userId,
      },
    });
    return this.mapToDomain(record);
  }

  public async findByHash(hashedToken: string): Promise<RefreshTokenEntity | null> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { hashedToken },
    });
    return record ? this.mapToDomain(record) : null;
  }

  public async revokeByFamily(tokenFamily: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenFamily },
      data: { isRevoked: true },
    });
  }

  public async consume(id: string): Promise<boolean> {
    // The isRevoked filter makes this atomic: of two parallel refreshes only one wins
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id, isRevoked: false },
      data: { isRevoked: true },
    });
    return count === 1;
  }

  public async deleteExpired(): Promise<number> {
    const deleted = await this.prisma.refreshToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return deleted.count;
  }

  private mapToDomain(r: any): RefreshTokenEntity {
    return new RefreshTokenEntity(
      r.id,
      r.tokenFamily,
      r.hashedToken,
      r.isRevoked,
      r.expiresAt,
      r.createdAt,
      r.userId,
    );
  }
}
