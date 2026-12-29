import type { SessionUser } from './authenticated-request';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly users: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(
    payload: SessionUser & { sessionVersion?: number },
  ): Promise<SessionUser> {
    // A seven-day token must not retain revoked access or gain a new role.
    const current = await this.users.findSessionUser(
      payload.id,
      payload.sessionVersion ?? 0,
    );
    if (
      !current ||
      current.role !== payload.role ||
      current.email !== payload.email
    ) {
      throw new UnauthorizedException();
    }
    return current;
  }
}
