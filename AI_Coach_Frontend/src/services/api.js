const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

// Tracks currently in-flight GET requests keyed by `${url}::${token}` to prevent
// duplicate simultaneous requests on mount. Entries are cleared immediately on settle
// so user data is never cached stale or shared across accounts.
const inFlightGetRequests = new Map();

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest(
  path,
  { method = "GET", token, body, headers = {}, signal, timeoutMs = 60000 } = {}
) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const normalizedMethod = String(method || "GET").toUpperCase();
  const fullUrl = `${API_BASE_URL}${normalizedPath}`;

  // Deduplicate identical concurrent GET requests when no caller-specific AbortSignal is attached
  const dedupeKey =
    normalizedMethod === "GET" && body === undefined && !signal
      ? `${fullUrl}::${token || ""}`
      : null;

  if (dedupeKey && inFlightGetRequests.has(dedupeKey)) {
    return inFlightGetRequests.get(dedupeKey);
  }

  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  if (body !== undefined && !isFormData && !requestHeaders["Content-Type"]) {
    requestHeaders["Content-Type"] = "application/json";
  }

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const executeFetch = async () => {
    const timeoutController =
      typeof AbortController !== "undefined" && timeoutMs > 0
        ? new AbortController()
        : null;

    let timerId = null;
    const onCallerAbort = () => timeoutController?.abort();

    if (timeoutController) {
      if (signal) {
        if (signal.aborted) {
          timeoutController.abort();
        } else {
          signal.addEventListener("abort", onCallerAbort, { once: true });
        }
      }
      timerId = setTimeout(() => timeoutController.abort(), timeoutMs);
    }

    let response;
    try {
      response = await fetch(fullUrl, {
        method: normalizedMethod,
        headers: requestHeaders,
        body:
          body === undefined
            ? undefined
            : isFormData
              ? body
              : JSON.stringify(body),
        signal: timeoutController ? timeoutController.signal : signal,
      });
    } catch (error) {
      if (error.name === "AbortError") {
        if (signal?.aborted) {
          throw error;
        }
        throw new ApiError(
          "Request timed out while contacting the Prepzo server.",
          408
        );
      }

      throw new ApiError(
        "Cannot connect to Prepzo server. Check that the backend is running.",
        0
      );
    } finally {
      if (timerId) clearTimeout(timerId);
      if (signal && timeoutController) {
        signal.removeEventListener("abort", onCallerAbort);
      }
    }

    let data = null;

    try {
      data = await response.json();
    } catch {
      // Some responses, such as empty responses, may not contain JSON.
    }

    if (!response.ok) {
      throw new ApiError(
        data?.message || `Request failed with status ${response.status}`,
        response.status,
        data
      );
    }

    return data;
  };

  if (!dedupeKey) {
    return executeFetch();
  }

  const promise = executeFetch().finally(() => {
    inFlightGetRequests.delete(dedupeKey);
  });
  inFlightGetRequests.set(dedupeKey, promise);
  return promise;
}

export default API_BASE_URL;
