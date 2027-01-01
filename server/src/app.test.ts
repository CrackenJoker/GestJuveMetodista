import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "./app";

describe("HTTP foundation", () => {
  it("returns a healthy status from the health endpoint", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: { service: "gestjuvemetodista-api", status: "healthy" }
    });
  });

  it("returns the standard 404 response for unknown routes", async () => {
    const response = await request(app).get("/api/v1/route-that-does-not-exist");
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: "NOT_FOUND" }
    });
  });

  it("protects the executive API", async () => {
    const response = await request(app).get("/api/v1/executive");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("AUTHENTICATION_REQUIRED");
  });

  it("protects the projects API", async () => {
    const response = await request(app).get("/api/v1/projects");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("AUTHENTICATION_REQUIRED");
  });

  it("protects the current-session endpoint", async () => {
    const response = await request(app).get("/api/v1/auth/me");
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: "AUTHENTICATION_REQUIRED" }
    });
  });

  it("rejects malformed login data before accessing the database", async () => {
    const response = await request(app).post("/api/v1/auth/login").send({
      email: "not-an-email",
      password: "",
      organizationSlug: "JIMU CAN"
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" }
    });
  });

  it("rejects malformed refresh requests", async () => {
    const response = await request(app).post("/api/v1/auth/refresh").send({
      refreshToken: "short",
      organizationSlug: "jimu-can"
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" }
    });
  });
});
