import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import {
  type AuthenticatedOrganizationContext,
  type OrganizationData,
} from "@repo/shared";

export const CurrentOrganization = createParamDecorator(
  (
    data: "organization" | undefined,
    context: ExecutionContext,
  ): AuthenticatedOrganizationContext | OrganizationData => {
    const request = context.switchToHttp().getRequest<Request>();
    const organizationContext = request.organizationContext!;
    return data === "organization"
      ? organizationContext.organization
      : organizationContext;
  },
);
