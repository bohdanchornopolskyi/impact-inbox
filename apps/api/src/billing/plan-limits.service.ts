import { Injectable } from "@nestjs/common";

@Injectable()
export class PlanLimitsService {
  /**
   * Enforces the monthly export cap for an organization.
   *
   * Contract:
   * - Throws `ForbiddenException` (HTTP 403) when the organization is over its
   *   export cap.
   * - Returns/resolves (void) when the export is allowed.
   *
   * Callers should treat a normal resolution as "allowed" and need not inspect
   * a return value.
   *
   * NOTE: this is a stub that currently allows all exports. Real metering wires
   * in once billing meters ship (Phase 6); behavior here must not change until
   * then.
   */
  canExport(_organizationId: string): Promise<void> {
    return Promise.resolve();
  }

  assertCanCreateContact(_organizationId: string): Promise<void> {
    return Promise.resolve();
  }

  assertCanImport(
    _organizationId: string,
    _rowCount: number,
  ): Promise<void> {
    return Promise.resolve();
  }

  assertCanInviteAdmin(
    _organizationId: string,
    _role: string,
  ): Promise<void> {
    return Promise.resolve();
  }

  assertCanSend(
    _organizationId: string,
    _recipientCount: number,
  ): Promise<void> {
    return Promise.resolve();
  }
}
