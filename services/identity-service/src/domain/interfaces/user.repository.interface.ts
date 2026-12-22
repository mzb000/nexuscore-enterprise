import { UserEntity, UserStatus } from '../entities/user.entity';

export const USER_REPOSITORY_TOKEN = Symbol('IUserRepository');

export type CreateUserInput = Omit<
  UserEntity,
  | 'id'
  | 'createdAt'
  | 'updatedAt'
  | 'failedAttempts'
  | 'lockedUntil'
  | 'lastLoginAt'
  | 'isAccountLocked'
  | 'isActive'
  | 'isLockExpired'
  | 'getFullName'
>;

export interface IUserRepository {
  findById(id: string): Promise<UserEntity | null>;
  findByEmail(email: string): Promise<UserEntity | null>;
  create(user: CreateUserInput): Promise<UserEntity>;
  updateLoginSuccess(id: string): Promise<void>;
  /** Adds one failed attempt (or restarts at one) and returns the new total. */
  recordFailedAttempt(id: string, restart: boolean): Promise<number>;
  lockUntil(id: string, until: Date): Promise<void>;
  updateStatus(id: string, status: UserStatus): Promise<void>;
}
