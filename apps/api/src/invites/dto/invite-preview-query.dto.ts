import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export class InvitePreviewQueryDto extends createZodDto(
  z.object({ token: z.string().uuid() }),
) {}
