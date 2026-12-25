import { createZodDto } from "nestjs-zod";
import { unsubscribeSchema } from "@repo/shared";

export class UnsubscribeDto extends createZodDto(unsubscribeSchema) {}
