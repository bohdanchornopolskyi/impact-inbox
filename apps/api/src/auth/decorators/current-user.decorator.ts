import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { type UserProfileData } from "@repo/shared";

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): UserProfileData | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    return request.user;
  },
);
