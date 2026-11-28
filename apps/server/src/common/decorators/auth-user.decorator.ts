import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';

export const AuthUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    if (!request?.user?.user) {
      throw new BadRequestException('Invalid User');
    }

    // Stamp auth metadata onto the user so hub-gate / ACL callers can tell
    // interactive sessions from API-key (agent) or OAuth credentials.
    const auth = request.user;
    return {
      ...auth.user,
      authType: auth.authType,
      apiKey: auth.apiKey,
      oauth: auth.oauth,
    };
  },
);
