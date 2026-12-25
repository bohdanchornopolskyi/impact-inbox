import { createZodDto } from "nestjs-zod";
import { createNewsletterSchema, updateNewsletterSchema } from "@repo/shared";

export class CreateNewsletterDto extends createZodDto(createNewsletterSchema) {}
export class UpdateNewsletterDto extends createZodDto(updateNewsletterSchema) {}
