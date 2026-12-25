import { createZodDto } from "nestjs-zod";
import { getUserByEmailSchema } from "@repo/shared";

export class GetUserByEmailDto extends createZodDto(getUserByEmailSchema) {}
