import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  TOKEN_STORAGE_KEY,
  apiRequest,
  setUnauthorizedHandler,
} from "../api";

describe("apiRequest", () => {
  let fetchMock;

  beforeEach(() => {
    localStorage.clear();
    setUnauthorizedHandler(null);
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setUnauthorizedHandler(null);
  });

  it("attaches Authorization Bearer header from stored token and Content-Type for JSON body", async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "jwt-secret-token");
    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      json: vi.fn().mockResolvedValue({ id: 42 }),
    });

    const data = await apiRequest("/api/events", {
      method: "POST",
      body: { name: "Late Night Jazz" },
    });

    expect(data).toEqual({ id: 42 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/events$/);
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ name: "Late Night Jazz" }));
    expect(init.headers.Authorization).toBe("Bearer jwt-secret-token");
    expect(init.headers["Content-Type"]).toBe("application/json");
  });

  it("handles 204 No Content cleanly without calling response.json()", async () => {
    const jsonSpy = vi.fn();
    fetchMock.mockResolvedValue({
      ok: true,
      status: 204,
      json: jsonSpy,
    });

    const result = await apiRequest("/api/events/1", { method: "DELETE" });

    expect(result).toBeNull();
    expect(jsonSpy).not.toHaveBeenCalled();
  });

  it("parses FastAPI string detail errors (400, 403, 409, 422) into ApiError", async () => {
    for (const [status, detail] of [
      [400, "start_date cannot be after end_date"],
      [403, "Admin privileges required"],
      [409, "Not enough seats available"],
      [422, "Total booking price exceeds maximum limit"],
    ]) {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status,
        json: vi.fn().mockResolvedValue({ detail }),
      });

      await expect(apiRequest("/api/events/1/book", { method: "POST" })).rejects.toMatchObject({
        name: "ApiError",
        status,
        message: detail,
      });
    }
  });

  it("formats FastAPI Pydantic list-style 422 detail errors into a readable string", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: vi.fn().mockResolvedValue({
        detail: [
          { loc: ["body", "tickets"], msg: "Input should be greater than or equal to 1" },
          { loc: ["body", "name"], msg: "Field required" },
        ],
      }),
    });

    let caught;
    try {
      await apiRequest("/api/events", { method: "POST", body: {} });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(caught.status).toBe(422);
    expect(caught.message).toContain("Input should be greater than or equal to 1");
    expect(caught.message).toContain("Field required");
  });

  it("invokes onUnauthorized once on 401 from protected endpoints and throws ApiError(401)", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: vi.fn().mockResolvedValue({ detail: "Token expired" }),
    });

    await expect(apiRequest("/api/events")).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      message: "Token expired",
    });

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("does NOT invoke onUnauthorized on 401 from /api/auth/login", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: vi.fn().mockResolvedValue({ detail: "Invalid email or password" }),
    });

    await expect(
      apiRequest("/api/auth/login", {
        method: "POST",
        body: { email: "user@example.com", password: "wrong" },
      })
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      message: "Invalid email or password",
    });

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("forwards AbortSignal to fetch", async () => {
    const controller = new AbortController();
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue([]),
    });

    await apiRequest("/api/events/search?name=jazz", { signal: controller.signal });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/events/search?name=jazz"),
      expect.objectContaining({ signal: controller.signal })
    );
  });
});
