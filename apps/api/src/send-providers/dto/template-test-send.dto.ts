import { createZodDto } from "nestjs-zod";
import { templateTestSendSchema } from "@repo/shared";

export class TemplateTestSendDto extends createZodDto(templateTestSendSchema) {}
