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
});
