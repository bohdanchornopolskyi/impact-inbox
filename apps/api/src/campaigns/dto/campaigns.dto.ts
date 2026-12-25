import { createZodDto } from "nestjs-zod";
import {
  createCampaignSchema,
  listCampaignsQuerySchema,
  scheduleCampaignSchema,
  testSendSchema,
  updateCampaignSchema,
} from "@repo/shared";

export class CreateCampaignDto extends createZodDto(createCampaignSchema) {}
export class UpdateCampaignDto extends createZodDto(updateCampaignSchema) {}
export class ScheduleCampaignDto extends createZodDto(scheduleCampaignSchema) {}
export class CampaignTestSendDto extends createZodDto(testSendSchema) {}
export class ListCampaignsQueryDto extends createZodDto(
  listCampaignsQuerySchema,
) {}
