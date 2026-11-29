import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import authMiddleware from "../src/middleware/auth.middleware.js";
import errorMiddleware from "../src/middleware/error.middleware.js";
import { getCurrentUser, updateCurrentUser } from "../src/controllers/user.controller.js";
import User from "../src/models/User.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "unit-test-jwt-secret-key-32-chars-min";

function createMockRes() {
  const res = {
    statusCode: 200,
    headersSent: false,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; this.headersSent = true; return this; },
  };
  return res;
}

describe("authMiddleware", () => {
  it("rejects missing Authorization header with 401", () => {
    const req = { headers: {} };
    const res = createMockRes();
    let nextCalled = false;
    authMiddleware(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.success, false);
  });

  it("rejects malformed or expired JWT with 401", () => {
    const expired = jwt.sign({ userId: "u1" }, process.env.JWT_SECRET, { expiresIn: -10 });
    for (const auth of ["Basic abc", "Bearer not-a-jwt", `Bearer ${expired}`]) {
      const res = createMockRes();
      let nextCalled = false;
      authMiddleware({ headers: { authorization: auth } }, res, () => { nextCalled = true; });
      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 401);
    }
  });

  it("attaches req.user.userId and invokes next() for valid JWT", () => {
    const token = jwt.sign({ userId: "507f1f77bcf86cd799439011" }, process.env.JWT_SECRET, { expiresIn: "1h" });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    let nextCalled = false;
    authMiddleware(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(req.user.userId, "507f1f77bcf86cd799439011");
  });
});

describe("errorMiddleware", () => {
  it("returns explicit 4xx status and message", () => {
    const err = new Error("Forbidden origin");
    err.statusCode = 403;
    const res = createMockRes();
    errorMiddleware(err, {}, res, () => {});
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.message, "Forbidden origin");
  });

  it("redacts 500 error details in production", () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const res = createMockRes();
      errorMiddleware(new Error("Internal DB stack detail"), {}, res, () => {});
      assert.equal(res.statusCode, 500);
      assert.equal(res.body.message, "Internal server error");
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});

describe("user.controller validation & lean queries", () => {
  let origFindById;
  let origFindOne;

  beforeEach(() => {
    origFindById = User.findById;
    origFindOne = User.findOne;
  });

  it("getCurrentUser returns 404 when user does not exist", async () => {
    User.findById = () => ({ select: () => ({ lean: async () => null }) });
    try {
      const res = createMockRes();
      await getCurrentUser({ user: { userId: "507f1f77bcf86cd799439011" } }, res);
      assert.equal(res.statusCode, 404);
      assert.equal(res.body.success, false);
    } finally {
      User.findById = origFindById;
    }
  });

  it("updateCurrentUser rejects NoSQL object email payloads with 400", async () => {
    User.findById = async () => ({ _id: "u1", name: "Test", email: "a@b.com", save: async () => {} });
    try {
      const res = createMockRes();
      await updateCurrentUser(
        { user: { userId: "u1" }, body: { email: { $ne: "" } } },
        res
      );
      assert.equal(res.statusCode, 400);
      assert.equal(res.body.success, false);
    } finally {
      User.findById = origFindById;
      User.findOne = origFindOne;
    }
  });
});
