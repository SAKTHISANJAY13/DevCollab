import { beforeEach, describe, expect, it } from "vitest";
import { call, makeUser, makeWorkspace, params, request, resetDatabase, signIn, type TestUser } from "./helpers";

import * as byToken from "@/app/api/invitations/[token]/route";
import * as invite from "@/app/api/workspaces/[workspaceId]/invite/route";
import { InvitationModel, WorkspaceModel } from "@/lib/db/models";

let owner: TestUser, guest: TestUser, thief: TestUser, acme: string, token: string;

beforeEach(async () => {
  await resetDatabase();
  [owner, guest, thief] = await Promise.all(["olive", "gus", "theo"].map(makeUser));
  acme = await makeWorkspace("Acme", owner);
  signIn(owner);
  token = (await call(invite.POST, request({ email: "GUS@example.test" }), params({ workspaceId: acme }))).body.invitation.token;
});

const accept = () => call(byToken.POST, request({}), params({ token }));
const roles = async () => (await WorkspaceModel.findById(acme))!.members.map((m) => `${m.userId}:${m.role}`);

describe("invitations", () => {
  it("can be previewed without signing in, without leaking ids", async () => {
    signIn(null);
    const { body } = await call(byToken.GET, request(), params({ token }));
    expect(body.invitation).toEqual({ email: guest.email, role: "member", workspaceName: "Acme" });
  });

  it("cannot be used by someone with a different email", async () => {
    signIn(thief);
    expect((await accept()).status).toBe(403);
    expect(await roles()).toHaveLength(1);
  });

  it("requires the email to be verified", async () => {
    signIn(guest, false);
    expect((await accept()).status).toBe(403);
  });

  it("adds the invited person once, and only once", async () => {
    signIn(guest);
    const results = await Promise.all([accept(), accept()]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await roles()).toEqual([`${owner.id}:owner`, `${guest.id}:member`]);
    expect((await accept()).status).toBe(404);
  });

  it("stops working when expired or revoked", async () => {
    await InvitationModel.updateOne({ token }, { expiresAt: new Date(Date.now() - 1000) });
    signIn(guest);
    expect((await accept()).status).toBe(404);

    await InvitationModel.updateOne({ token }, { expiresAt: new Date(Date.now() + 60_000) });
    signIn(thief);
    expect((await call(byToken.DELETE, request(), params({ token }))).status).toBe(404);
    signIn(owner);
    expect((await call(byToken.DELETE, request(), params({ token }))).status).toBe(200);
    signIn(guest);
    expect((await accept()).status).toBe(404);
  });
});
