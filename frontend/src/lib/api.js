export const TOKEN_STORAGE_KEY = "whim_token";

const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

let unauthorizedHandler = null;

/**
 * Error raised for non-2xx API responses with HTTP status and parsed FastAPI detail.
 */
export class ApiError extends Error {
  constructor(message, status, detail = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === "function" ? fn : null;
}

function extractErrorMessage(payload, status) {
  if (payload && typeof payload === "object") {
    if (typeof payload.detail === "string" && payload.detail.trim()) {
      return payload.detail;
    }

    if (Array.isArray(payload.detail)) {
      const messages = payload.detail
        .map((item) => (typeof item === "string" ? item : item?.msg))
        .filter((msg) => typeof msg === "string" && msg.trim());

      if (messages.length > 0) {
        return messages.join("; ");
      }
    }

    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message;
    }
  }

  return `Request failed with status ${status}`;
}

async function parseResponsePayload(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Perform a JSON-aware fetch against the WHIM backend API.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = "GET",
    body,
    headers = {},
    signal,
    token,
    skipAuth = false,
  } = options;

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;
  const requestHeaders = { ...headers };

  const authToken = skipAuth ? null : (token ?? getStoredToken());
  if (authToken) {
    requestHeaders.Authorization = `Bearer ${authToken}`;
  }

  let requestBody = body;
  if (
    body !== undefined &&
    body !== null &&
    typeof body === "object" &&
    !(body instanceof FormData)
  ) {
    requestBody = JSON.stringify(body);
    if (!requestHeaders["Content-Type"]) {
      requestHeaders["Content-Type"] = "application/json";
    }
  }

  const response = await fetch(url, {
    method,
    headers: requestHeaders,
    body: requestBody,
    signal,
  });

  if (response.status === 204) {
    return null;
  }

  const payload = await parseResponsePayload(response);

  if (!response.ok) {
    const detail = payload?.detail ?? payload ?? null;
    const message = extractErrorMessage(payload, response.status);
    const pathname = normalizedPath.split("?")[0];

    if (
      response.status === 401 &&
      pathname !== "/api/auth/login" &&
      pathname !== "/api/auth/register" &&
      unauthorizedHandler
    ) {
      unauthorizedHandler();
    }

    throw new ApiError(message, response.status, detail);
  }

  return payload;
}
