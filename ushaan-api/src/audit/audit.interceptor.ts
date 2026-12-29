import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { concatMap } from 'rxjs';
import { Repository } from 'typeorm';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { AuditEntry } from './audit-entry.entity';

type StaffRequest = AuthenticatedRequest & {
  method: string;
  route: { path: string };
  params: { id?: string };
  body: { isSuspended?: boolean; isApproved?: boolean; role?: string };
};

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(AuditEntry)
    private readonly entries: Repository<AuditEntry>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    const roles = this.reflector.getAllAndOverride<string[]>('roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || !['POST', 'PATCH', 'DELETE'].includes(request.method))
      return next.handle();

    // Record only successful staff actions. Never store submitted fields or headers.
    return next.handle().pipe(
      concatMap(async (result: unknown) => {
        try {
          let action = request.method + ' ' + request.route.path;
          if (action === 'PATCH /users/:id') {
            if (request.body.isSuspended !== undefined)
              action = request.body.isSuspended ? 'suspend' : 'restore';
            else if (request.body.isApproved) action = 'approve';
            else if (request.body.role) action = 'change-role';
          }
          await this.entries.insert({
            actorId: request.user.id,
            role: request.user.role,
            action,
            targetId: request.params.id ? Number(request.params.id) : null,
          });
        } catch {
          // The write already succeeded. Returning a failure could cause a duplicate payment.
          Logger.error(
            'Unable to record staff activity',
            AuditInterceptor.name,
          );
        }
        return result;
      }),
    );
  }
}
