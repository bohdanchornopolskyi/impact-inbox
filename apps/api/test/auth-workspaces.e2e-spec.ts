import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import { eq, and } from "drizzle-orm";
import {
  authTokens,
  db,
  organizations,
  users,
  type AuthTokenType,
} from "@repo/db";
import {
  type AuthTokenData,
  type OrganizationListItemData,
  type UserProfileData,
  type WorkspaceListItemData,
} from "@repo/shared";
import request from "supertest";
import { App } from "supertest/types";
import {
  callApi,
  dataOf,
  signUp,
  TEST_PASSWORD,
  type TestUser,
} from "./helpers/api";
import { createE2eApp } from "./helpers/create-e2e-app";

describe("Auth and workspaces (e2e)", () => {
  let app: INestApplication<App>;
  let user: TestUser;
  let workspaceSlug: string;

  const signIn = (email: string) =>
    request(app.getHttpServer())
      .post("/api/auth/sign-in")
      .send({ email, password: TEST_PASSWORD })
      .expect(201);

  const newPassword = "OtherPass2!";
  const isSignedIn = async (token: string) =>
    (await callApi(app, "get", "/users/me", token)).status === 200;

  async function findVerificationToken(userId: string) {
    const [verificationToken] = await db
      .select({ token: authTokens.token })
      .from(authTokens)
      .where(
        and(
          eq(authTokens.type, "email_verification"),
          eq(authTokens.userId, userId),
        ),
      )
      .limit(1);
    expect(verificationToken).toBeDefined();
    return verificationToken!.token;
  }

  async function createToken(userId: string, type: AuthTokenType) {
    const token = randomUUID();
    await db.insert(authTokens).values({
      userId,
      token,
      type,
      expiresAt: new Date(Date.now() + 60_000),
    });
    return token;
  }

  async function findTrialEnd(organizationId: string) {
    const [organization] = await db
      .select({ trialEndsAt: organizations.trialEndsAt })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    expect(organization).toBeDefined();
    return organization!.trialEndsAt;
  }

  beforeAll(async () => {
    app = await createE2eApp();
    user = await signUp(app, "E2E User");
    const response = await signIn(user.email);
    expect(dataOf<AuthTokenData>(response).token).toEqual(expect.any(String));
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /api/users/me returns the session user", async () => {
    const response = await callApi(app, "get", "/users/me", user.token).expect(
      200,
    );
    expect(dataOf(response)).toMatchObject({
      email: user.email,
      name: "E2E User",
    });
  });

  it("GET /api/organizations lists the default organization from sign-up", async () => {
    const response = await callApi(
      app,
      "get",
      "/organizations",
      user.token,
    ).expect(200);

    const list = dataOf<OrganizationListItemData[]>(response);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: user.organizationId,
      name: "E2E User's Organization",
      role: "owner",
      trialEndsAt: null,
    });
  });

  it("GET /api/organizations/:orgId returns organization details", async () => {
    const response = await callApi(
      app,
      "get",
      `/organizations/${user.organizationId}`,
      user.token,
    ).expect(200);
    expect(dataOf(response)).toMatchObject({
      id: user.organizationId,
      role: "owner",
    });
  });

  it("GET /api/workspaces lists the default workspace from sign-up", async () => {
    const response = await callApi(
      app,
      "get",
      "/workspaces",
      user.token,
    ).expect(200);

    const list = dataOf<WorkspaceListItemData[]>(response);
    expect(list).toHaveLength(1);
    expect(list[0]!.name).toBeTruthy();
    expect(list[0]!.slug).toBeTruthy();
    expect(list[0]!.organizationId).toBe(user.organizationId);

    workspaceSlug = list[0]!.slug;
  });

  it("GET /api/workspaces/by-slug/:slug resolves the workspace", async () => {
    const response = await callApi(
      app,
      "get",
      `/workspaces/by-slug/${workspaceSlug}`,
      user.token,
    ).expect(200);
    expect(dataOf(response)).toMatchObject({
      id: user.workspaceId,
      slug: workspaceSlug,
    });
  });

  it("GET /api/workspaces/:id returns workspace details", async () => {
    const response = await callApi(
      app,
      "get",
      `/workspaces/${user.workspaceId}`,
      user.token,
    ).expect(200);
    expect(dataOf(response)).toMatchObject({
      id: user.workspaceId,
      role: "owner",
    });
  });

  it("starts the trial when email is confirmed while signed in", async () => {
    await callApi(app, "post", "/auth/confirm-email", user.token)
      .send({ token: await findVerificationToken(user.userId) })
      .expect(201);

    expect(await findTrialEnd(user.organizationId)).not.toBeNull();
  });

  it("does not start the trial on confirm-email without an active session", async () => {
    const { email, token, userId, organizationId } = await signUp(app);
    await callApi(app, "post", "/auth/sign-out", token).expect(201);

    await request(app.getHttpServer())
      .post("/api/auth/confirm-email")
      .send({ token: await findVerificationToken(userId) })
      .expect(201);
    expect(await findTrialEnd(organizationId)).toBeNull();

    await signIn(email);
    expect(await findTrialEnd(organizationId)).not.toBeNull();
  });

  it("starts the trial on sign-in when the owner is already verified", async () => {
    const { email, token, userId, organizationId } = await signUp(app);
    expect(await findTrialEnd(organizationId)).toBeNull();
    await callApi(app, "post", "/auth/sign-out", token).expect(201);

    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.id, userId));

    await signIn(email);
    expect(await findTrialEnd(organizationId)).not.toBeNull();
  });

  it("signs out the other sessions when the password changes", async () => {
    const { email, token } = await signUp(app);
    const other = dataOf<AuthTokenData>(await signIn(email)).token;

    await callApi(app, "post", "/auth/change-password", token)
      .send({
        currentPassword: TEST_PASSWORD,
        newPassword,
        confirmNewPassword: newPassword,
      })
      .expect(201);

    expect(await isSignedIn(token)).toBe(true);
    expect(await isSignedIn(other)).toBe(false);
    expect(await isSignedIn(user.token)).toBe(true);
  });

  it("signs out every session when the password is reset", async () => {
    const { email, token, userId } = await signUp(app);
    const other = dataOf<AuthTokenData>(await signIn(email)).token;

    await request(app.getHttpServer())
      .post("/api/auth/reset-password")
      .send({
        token: await createToken(userId, "password_reset"),
        newPassword,
        confirmNewPassword: newPassword,
      })
      .expect(201);

    expect(await isSignedIn(token)).toBe(false);
    expect(await isSignedIn(other)).toBe(false);
    expect(await isSignedIn(user.token)).toBe(true);
  });

  it("gives parallel sign-ups and workspaces with one name their own slugs", async () => {
    const name = `Same name ${randomUUID()}`;
    const [first] = await Promise.all(
      Array.from({ length: 5 }, () => signUp(app, name)),
    );

    const created = await Promise.all(
      Array.from({ length: 5 }, () =>
        callApi(app, "post", "/workspaces", first!.token)
          .send({ organizationId: first!.organizationId, name })
          .expect(201),
      ),
    );
    const slugs = created.map(
      (response) => dataOf<WorkspaceListItemData>(response).slug,
    );
    expect(new Set(slugs).size).toBe(5);

    await callApi(app, "post", "/workspaces", first!.token)
      .send({ organizationId: first!.organizationId, name, slug: slugs[0] })
      .expect(409);
  });

  it("lets a workspace take back its old slug, but no other workspace", async () => {
    const { token, workspaceId } = await signUp(app);
    const slugs = [`old-${randomUUID()}`, `new-${randomUUID()}`];
    const rename = (slug: string, id = workspaceId, as = token) =>
      callApi(app, "patch", `/workspaces/${id}`, as).send({ slug });

    await rename(slugs[0]!).expect(200);
    await rename(slugs[1]!).expect(200);
    await rename(slugs[0]!, user.workspaceId, user.token).expect(409);
    await rename(slugs[0]!).expect(200);

    for (const slug of slugs) {
      const response = await callApi(
        app,
        "get",
        `/workspaces/by-slug/${slug}`,
        token,
      ).expect(200);
      expect(dataOf(response)).toMatchObject({
        id: workspaceId,
        slug: slugs[0],
      });
    }
  });

  it("answers 400 to ids and tokens that can't be read", async () => {
    const workspace = `/workspaces/${user.workspaceId}`;
    for (const path of [
      "/workspaces/nope",
      "/workspaces/%00",
      "/organizations/nope",
      `${workspace}/templates/nope`,
      `${workspace}/templates/nope/revisions`,
      `${workspace}/assets/nope/usage`,
      "/invites/preview",
      "/invites/preview?token=x",
      "/list-confirm/preview",
    ]) {
      const { status } = await callApi(app, "get", path, user.token);
      expect({ path, status }).toEqual({ path, status: 400 });
    }

    for (const path of [
      "/auth/sessions/nope",
      `${workspace}/members/nope`,
      `${workspace}/invites/nope`,
      `${workspace}/modules/nope`,
      `/organizations/${user.organizationId}/members/nope`,
      `/organizations/${user.organizationId}/invites/nope`,
    ]) {
      const { status } = await callApi(app, "delete", path, user.token);
      expect({ path, status }).toEqual({ path, status: 400 });
    }

    await callApi(
      app,
      "get",
      `/invites/preview?token=${randomUUID()}`,
      user.token,
    ).expect(404);
  });

  describe("with emails in a different case", () => {
    const setStoredEmail = (id: string, email: string) =>
      db.update(users).set({ email }).where(eq(users.id, id));
    const newEmail = () => `case-${randomUUID()}@example.com`;
    const signedInAs = async (email: string) => {
      const { token } = dataOf<AuthTokenData>(await signIn(email));
      return dataOf(await callApi(app, "get", "/users/me", token)).id;
    };

    it("treats them as one account at sign-up, sign-in and email change", async () => {
      const { email, userId } = await signUp(app);
      const upper = email.toUpperCase();

      expect(await signedInAs(upper)).toBe(userId);
      await request(app.getHttpServer())
        .post("/api/auth/sign-up")
        .send({
          email: upper,
          name: "Again",
          password: TEST_PASSWORD,
          confirmPassword: TEST_PASSWORD,
        })
        .expect(409);

      const other = await signUp(app);
      const changeEmail = (to: string) =>
        callApi(app, "patch", "/users/me", other.token).send({ email: to });
      await changeEmail(upper).expect(409);
      const fresh = newEmail();
      const changed = await changeEmail(fresh.toUpperCase()).expect(200);
      expect(dataOf<UserProfileData>(changed).email).toBe(fresh);
    });

    it("finds older accounts stored with capital letters", async () => {
      const { userId } = await signUp(app);
      const email = newEmail();
      await setStoredEmail(userId, email.toUpperCase());

      expect(await signedInAs(email.toUpperCase())).toBe(userId);
      expect(await signedInAs(email)).toBe(userId);

      await request(app.getHttpServer())
        .post("/api/auth/forgot-password")
        .send({ email })
        .expect(201);
      const resets = await db
        .select()
        .from(authTokens)
        .where(
          and(
            eq(authTokens.userId, userId),
            eq(authTokens.type, "password_reset"),
          ),
        );
      expect(resets).toHaveLength(1);

      const added = await callApi(
        app,
        "post",
        `/workspaces/${user.workspaceId}/members`,
        user.token,
      )
        .send({ email })
        .expect(201);
      expect(dataOf(added)).toMatchObject({ status: "member" });
    });

    it("keeps two older accounts that differ only by case apart", async () => {
      const [capital, lower] = [await signUp(app), await signUp(app)];
      const email = newEmail();
      const capitalised = email.replace("case", "Case");
      await setStoredEmail(capital.userId, capitalised);
      await setStoredEmail(lower.userId, email);

      expect(await signedInAs(capitalised)).toBe(capital.userId);
      expect(await signedInAs(email)).toBe(lower.userId);
      expect(await signedInAs(email.toUpperCase())).toBe(lower.userId);
    });
  });

  it("accepts a token once when requests arrive together", async () => {
    const { userId } = await signUp(app);
    const token = await createToken(userId, "password_reset");
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app.getHttpServer())
          .post("/api/auth/reset-password")
          .send({ token, newPassword, confirmNewPassword: newPassword }),
      ),
    );
    expect(responses.map(({ status }) => status).sort()).toEqual([
      201, 400, 400, 400, 400,
    ]);
  });

  it("rejects unauthenticated workspace access", () => {
    return request(app.getHttpServer())
      .get(`/api/workspaces/${user.workspaceId}`)
      .expect(401);
  });
});
