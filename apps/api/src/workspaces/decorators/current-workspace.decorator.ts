import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import {
  type AuthenticatedWorkspaceContext,
  type WorkspaceData,
} from "@repo/shared";

export const CurrentWorkspace = createParamDecorator(
  (
    data: "workspace" | undefined,
    context: ExecutionContext,
  ): AuthenticatedWorkspaceContext | WorkspaceData => {
    const request = context.switchToHttp().getRequest<Request>();
    const workspaceContext = request.workspaceContext!;
    return data === "workspace" ? workspaceContext.workspace : workspaceContext;
  },
);
