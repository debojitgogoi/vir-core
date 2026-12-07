import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import request from "supertest";
import { app } from "../src/app";
import { closeDb, resetDb } from "./helpers/db";
import { bearerFor, createTestUser } from "./helpers/auth";

beforeEach(async () => {
  await resetDb();
});

after(async () => {
  await closeDb();
});

async function adminAuth() {
  const admin = await createTestUser({ role: "ADMIN" });
  return { admin, auth: bearerFor(admin.id, admin.role) };
}

test("an admin can set a password and the user can log in with it", async () => {
  const { auth } = await adminAuth();
  const created = await request(app)
    .post("/users")
    .set("Authorization", auth)
    .send({ email: "mechanic@test.local", password: "oldpass12", role: "MECHANIC" });
  assert.equal(created.status, 201);

  const set = await request(app)
    .post(`/users/${created.body.id}/password`)
    .set("Authorization", auth)
    .send({ password: "newpass12" });
  assert.equal(set.status, 200);

  const login = await request(app)
    .post("/auth/login")
    .send({ email: "mechanic@test.local", password: "newpass12" });
  assert.equal(login.status, 200);
  assert.ok(login.body.accessToken);
});

test("a password shorter than 8 characters is 400", async () => {
  const { auth } = await adminAuth();
  const created = await request(app)
    .post("/users")
    .set("Authorization", auth)
    .send({ email: "short@test.local", password: "oldpass12", role: "MECHANIC" });

  const set = await request(app)
    .post(`/users/${created.body.id}/password`)
    .set("Authorization", auth)
    .send({ password: "short" });
  assert.equal(set.status, 400);
});

test("disabling a user hides them from the list and blocks login", async () => {
  const { auth } = await adminAuth();
  const created = await request(app)
    .post("/users")
    .set("Authorization", auth)
    .send({ email: "gone@test.local", password: "oldpass12", role: "MECHANIC" });

  const disabled = await request(app)
    .patch(`/users/${created.body.id}`)
    .set("Authorization", auth)
    .send({ is_disabled: true });
  assert.equal(disabled.status, 200);

  const listed = await request(app).get("/users").set("Authorization", auth);
  assert.equal(listed.status, 200);
  assert.equal(
    listed.body.some((u: { email: string }) => u.email === "gone@test.local"),
    false,
  );

  const login = await request(app)
    .post("/auth/login")
    .send({ email: "gone@test.local", password: "oldpass12" });
  assert.equal(login.status, 401);
  assert.equal(login.body.error, "Invalid email or password");
});

test("an admin cannot disable themselves", async () => {
  const { admin, auth } = await adminAuth();
  const res = await request(app)
    .patch(`/users/${admin.id}`)
    .set("Authorization", auth)
    .send({ is_disabled: true });
  assert.equal(res.status, 403);
});

test("assigning a user to a depot still returns 201", async () => {
  const { auth } = await adminAuth();
  const depot = await request(app)
    .post("/depots")
    .set("Authorization", auth)
    .send({ code: "CRN", name: "Cranford" });
  const created = await request(app)
    .post("/users")
    .set("Authorization", auth)
    .send({ email: "member@test.local", password: "oldpass12", role: "MECHANIC" });

  const assigned = await request(app)
    .post(`/depots/${depot.body.id}/members`)
    .set("Authorization", auth)
    .send({ user_id: created.body.id });
  assert.equal(assigned.status, 201);
});
