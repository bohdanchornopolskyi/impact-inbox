import { createZodDto } from "nestjs-zod";
import {
  addListMemberSchema,
  updateListMemberStatusSchema,
  executeImportSchema,
  listContactsQuerySchema,
} from "@repo/shared";

export class AddListMemberDto extends createZodDto(addListMemberSchema) {}
export class ListMembersQueryDto extends createZodDto(
  listContactsQuerySchema.omit({ search: true }),
) {}
export class UpdateListMemberStatusDto extends createZodDto(
  updateListMemberStatusSchema,
) {}
export class ExecuteImportDto extends createZodDto(executeImportSchema) {}
