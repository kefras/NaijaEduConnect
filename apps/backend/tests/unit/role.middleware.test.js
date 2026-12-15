
import { describe, it, expect, jest } from "@jest/globals";
import { createRequireRole } from "../../src/middleware/role.middleware.js";

describe("Role middleware", () => {
  const createMockPrisma = (user) => ({
    user: {
      findUnique: jest.fn().mockResolvedValue(user),
    },
  });

  const mockResponse = () => ({});

  const mockNext = () => jest.fn();

  const activeLearner = {
    accountStatus: "active",
    role: { name: "learner" },
  };

  it("allows a user with an authorized role", async () => {
    const prismaClient = createMockPrisma(activeLearner);
    const middleware = createRequireRole({
      allowedRoles: ["learner"],
      prismaClient,
    });

    const req = { auth: { userId: "user-123" } };
    const next = mockNext();

    await middleware(req, mockResponse(), next);

    expect(prismaClient.user.findUnique).toHaveBeenCalled();
    expect(req.auth.role).toBe("learner");
    expect(next).toHaveBeenCalledWith();
  });

  it("rejects a user whose role is not authorized", async () => {
    const prismaClient = createMockPrisma(activeLearner);
    const middleware = createRequireRole({
      allowedRoles: ["tutor"],
      prismaClient,
    });

    const next = mockNext();

    await middleware(
      { auth: { userId: "user-123" } },
      mockResponse(),
      next
    );

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "ROLE_ACCESS_DENIED" })
    );
  });

  it("rejects an inactive account", async () => {
    const prismaClient = createMockPrisma({
      accountStatus: "suspended",
      role: { name: "learner" },
    });

    const middleware = createRequireRole({
      allowedRoles: ["learner"],
      prismaClient,
    });

    const next = mockNext();

    await middleware(
      { auth: { userId: "user-123" } },
      mockResponse(),
      next
    );

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "ACCOUNT_ACCESS_DENIED" })
    );
  });

  it("rejects a user who does not exist", async () => {
    const prismaClient = createMockPrisma(null);
    const middleware = createRequireRole({
      allowedRoles: ["learner"],
      prismaClient,
    });

    const next = mockNext();

    await middleware(
      { auth: { userId: "missing-user" } },
      mockResponse(),
      next
    );

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "ACCOUNT_ACCESS_DENIED" })
    );
  });

  it("rejects requests without authentication", async () => {
    const prismaClient = createMockPrisma(activeLearner);
    const middleware = createRequireRole({
      allowedRoles: ["learner"],
      prismaClient,
    });

    const next = mockNext();

    await middleware({}, mockResponse(), next);

    expect(prismaClient.user.findUnique).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "UNAUTHENTICATED" })
    );
  });

  it("forwards database errors to next", async () => {
    const databaseError = new Error("Database unavailable");

    const prismaClient = {
      user: {
        findUnique: jest.fn().mockRejectedValue(databaseError),
      },
    };

    const middleware = createRequireRole({
      allowedRoles: ["learner"],
      prismaClient,
    });

    const next = mockNext();

    await middleware(
      { auth: { userId: "user-123" } },
      mockResponse(),
      next
    );

    expect(next).toHaveBeenCalledWith(databaseError);
  });

  it("rejects invalid role configuration", () => {
    expect(() => createRequireRole({ allowedRoles: [] })).toThrow();

    expect(() =>
      createRequireRole({ allowedRoles: ["superuser"] })
    ).toThrow();
  });


  it("allows an authorized tutor", async () => {
    const prismaClient = createMockPrisma({
      accountStatus: "active",
      role: { name: "tutor" },
    });

    const middleware = createRequireRole({
      allowedRoles: ["tutor"],
      prismaClient,
    });

    const req = { auth: { userId: "tutor-123" } };
    const next = mockNext();

    await middleware(req, mockResponse(), next);

    expect(req.auth.role).toBe("tutor");
    expect(next).toHaveBeenCalledWith();
  });

  it("allows an authorized admin", async () => {
    const prismaClient = createMockPrisma({
      accountStatus: "active",
      role: { name: "admin" },
    });

    const middleware = createRequireRole({
      allowedRoles: ["admin"],
      prismaClient,
    });

    const req = { auth: { userId: "admin-123" } };
    const next = mockNext();

    await middleware(req, mockResponse(), next);

    expect(req.auth.role).toBe("admin");
    expect(next).toHaveBeenCalledWith();
  });

  it("rejects missing role configuration", () => {
    expect(() => createRequireRole({})).toThrow(
      "A valid list of allowed roles is required"
    );
  });

});
