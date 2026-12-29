import type { User } from '../users/entities/user.entity';

export type SessionUser = Pick<User, 'id' | 'email' | 'role' | 'photoUrl'>;

export interface AuthenticatedRequest {
  user: SessionUser;
}
