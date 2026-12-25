import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { type Database, Transaction, users } from "@repo/db";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { CreateUserDto } from "src/users/dto/create-user.dto";
import { UpdateProfileDto } from "src/users/dto/update-profile.dto";
import { GetUserByEmailDto } from "src/users/dto/user-email.dto";

// ponytail: scans the table, a unique index on lower(email) would make it fast and rule out duplicates.
const hasEmail = (email: string) =>
  eq(sql`lower(${users.email})`, email.toLowerCase());

@Injectable()
export class UsersService {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Database) {}
  async getUserById(id: string) {
    const [user] = await this.db.select().from(users).where(eq(users.id, id));

    if (!user) throw new NotFoundException(`User #${id} not found`);

    return user;
  }

  /** Older accounts can differ only by case, so an exact match goes first. */
  async findUserByEmail({ email }: GetUserByEmailDto) {
    const [user] = await this.db
      .select()
      .from(users)
      .where(hasEmail(email))
      .orderBy(
        desc(eq(users.email, email)),
        desc(eq(users.email, email.toLowerCase())),
        users.id,
      )
      .limit(1);

    return user;
  }

  async createUser(user: CreateUserDto, tx?: Transaction) {
    const [createdUser] = await (tx ?? this.db)
      .insert(users)
      .values({ ...user, email: user.email.toLowerCase() })
      .onConflictDoNothing({ target: users.email })
      .returning();
    if (!createdUser) {
      throw new ConflictException("User already exists");
    }
    return createdUser;
  }

  async updateUser(userId: string, dto: UpdateProfileDto, tx?: Transaction) {
    if (dto.email) {
      const [existing] = await (tx ?? this.db)
        .select({ id: users.id })
        .from(users)
        .where(and(hasEmail(dto.email), ne(users.id, userId)));

      if (existing) {
        throw new ConflictException("Email already in use");
      }
    }

    const updates: {
      name?: string;
      email?: string;
      emailVerifiedAt?: Date | null;
    } = {};

    if (dto.name !== undefined) {
      updates.name = dto.name;
    }

    if (dto.email !== undefined) {
      updates.email = dto.email.toLowerCase();
      updates.emailVerifiedAt = null;
    }

    const [updatedUser] = await (tx ?? this.db)
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();

    if (!updatedUser) {
      throw new NotFoundException(`User #${userId} not found`);
    }

    return updatedUser;
  }

  async verifyEmail(userId: string) {
    const [updatedUser] = await this.db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();

    if (!updatedUser) {
      throw new NotFoundException(`User #${userId} not found`);
    }

    return updatedUser;
  }

  async deleteUser(userId: string) {
    const [deletedUser] = await this.db
      .delete(users)
      .where(eq(users.id, userId))
      .returning();

    if (!deletedUser) {
      throw new NotFoundException(`User #${userId} not found`);
    }

    return deletedUser;
  }
}
