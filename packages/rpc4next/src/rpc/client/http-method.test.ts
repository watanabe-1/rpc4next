import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { httpMethod } from "./http-method";

// Type for capturing init (explicitly indicating presence of method and headers properties)
type CapturedInit = RequestInit & {
  method?: string;
  headers?: Record<string, string>;
};

describe("httpMethod (integration test without excessive mocks)", () => {
  let originalFetch: typeof fetch;
  let originalDocumentDescriptor: PropertyDescriptor | undefined;
  let originalWindowDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalFetch = global.fetch;
    originalDocumentDescriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
    originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.unstubAllGlobals();

    if (originalDocumentDescriptor) {
      Object.defineProperty(globalThis, "document", originalDocumentDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, "document");
    }

    if (originalWindowDescriptor) {
      Object.defineProperty(globalThis, "window", originalWindowDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  });

  const simulateBrowserRuntime = () => {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {},
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {},
    });
  };

  it("uses $get with url options (query/hash) and merges init correctly", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "users"];
    const params = { id: "123" };
    const dynamicKeys: string[] = [];

    let calledUrl: RequestInfo | URL | null = null;
    let calledInit: CapturedInit | undefined = {};
    const customFetch: typeof fetch = (_input, _init) => {
      calledUrl = _input;
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    };

    const defaultOptions = {
      fetch: customFetch,
      init: { headers: { "Content-Type": "application/json" } },
    };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    const urlOptions = { query: { foo: "bar", baz: "qux" }, hash: "section1" };
    const clientOptions = {
      init: { headers: { Authorization: "Bearer token" } },
    };

    await requestFn({ url: urlOptions }, clientOptions);

    const expectedBase = paths.join("/");
    const searchParams = new URLSearchParams(urlOptions.query).toString();
    const expectedUrl =
      expectedBase +
      (searchParams ? `?${searchParams}` : "") +
      (urlOptions.hash ? `#${urlOptions.hash}` : "");
    expect(calledUrl).toBe(expectedUrl);

    expect(calledInit?.method).toBe("GET");
    expect(calledInit?.headers).toEqual({
      "content-type": "application/json",
      authorization: "Bearer token",
    });
  });

  it("serializes array query values as repeated keys and omits undefined values", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "users"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledUrl: RequestInfo | URL | null = null;
    const customFetch: typeof fetch = (_input) => {
      calledUrl = _input;

      return Promise.resolve(new Response(null, { status: 200 }));
    };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, {
      fetch: customFetch,
      init: {},
    });

    await requestFn({
      url: { query: { tag: ["a", "b"], q: "term", empty: undefined } },
    });

    expect(calledUrl).toBe("http://example.com/api/users?tag=a&tag=b&q=term");
  });

  it("uses $post with body.json and sets inferred content-type when none provided", async () => {
    const key = "$post";
    const paths = ["http://example.com", "api", "posts"];
    const params = { postId: "456" };
    const dynamicKeys: string[] = [];

    let calledUrl: RequestInfo | URL | null = null;
    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledUrl = _input;
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 201 }));
    }) as typeof fetch;

    const defaultOptions = {
      // No default content-type here to test inference
      init: {},
    };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);
    await requestFn({ body: { json: params } });

    const expectedUrl = paths.join("/");
    expect(calledUrl).toBe(expectedUrl);
    expect(calledInit?.method).toBe("POST");
    expect(calledInit?.headers).toEqual({ "content-type": "application/json" });
    expect(calledInit?.body).toBe(JSON.stringify(params));
  });

  it("isolates body, typed headers, and cookies across calls to the same method", async () => {
    const calls: RequestInit[] = [];
    const post = httpMethod("$post", ["http://example.com"], {}, [], {
      cookieMode: "explicit",
      init: { headersInit: new Headers({ Cookie: "session=default" }) },
      fetch: async (_input, init) => {
        calls.push(init ?? {});

        return new Response(null);
      },
    });

    await post({
      body: { json: { id: 1 } },
      requestHeaders: { headers: { "X-Once": "first" }, cookies: { extra: "1" } },
    });
    await post();

    expect(calls[0].headers).toEqual({
      cookie: "session=default; extra=1",
      "content-type": "application/json",
      "x-once": "first",
    });
    expect(calls[1]).toEqual({ method: "POST", headers: { cookie: "session=default" } });
  });

  it("prefers options.fetch over defaultOptions.fetch and global fetch", async () => {
    const key = "$put";
    const paths = ["http://example.com", "api", "update"];
    const params = { item: "789" };
    const dynamicKeys: string[] = [];

    let defaultFetchCalled = false;
    const defaultFetch: typeof fetch = (_input, _init) => {
      defaultFetchCalled = true;

      return Promise.resolve(new Response(null, { status: 200 }));
    };

    const defaultOptions = {
      fetch: defaultFetch,
      init: { headers: { "Content-Type": "application/json" } },
    };

    let optionsFetchCalled = false;
    let calledUrl: RequestInfo | URL | null = null;
    let calledInit: CapturedInit | undefined = {};
    const optionsFetch: typeof fetch = (_input, _init) => {
      optionsFetchCalled = true;
      calledUrl = _input;
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 204 }));
    };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    const clientOptions = {
      fetch: optionsFetch,
      init: { headers: { "X-Custom": "custom-value" } },
    };

    await requestFn({ body: { json: params } }, clientOptions);

    expect(optionsFetchCalled).toBe(true);
    expect(defaultFetchCalled).toBe(false);
    const expectedUrl = paths.join("/");
    expect(calledUrl).toBe(expectedUrl);
    expect(calledInit?.method).toBe("PUT");
    expect(calledInit?.headers).toEqual({
      "content-type": "application/json",
      "x-custom": "custom-value",
    });
    expect(calledInit?.body).toBe(JSON.stringify(params));
  });

  it("allows empty clientOptions and URL options, using defaults", async () => {
    const key = "$delete";
    const paths = ["http://example.com", "api", "delete"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledUrl: RequestInfo | URL | null = null;
    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledUrl = _input;
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = {
      init: { headers: { Accept: "application/json" } },
    };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);
    await requestFn({ body: { json: params } });

    const expectedUrl = paths.join("/");
    expect(calledUrl).toBe(expectedUrl);
    expect(calledInit?.method).toBe("DELETE");
    expect(calledInit?.headers).toEqual({
      accept: "application/json",
      "content-type": "application/json",
    });
    expect(calledInit?.body).toBe(JSON.stringify(params));
  });

  it("replaces dynamic keys in URL", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "users", "_id"];
    const params = { _id: "123" };
    const dynamicKeys = ["_id"];

    let calledUrl: RequestInfo | URL | null = null;
    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledUrl = _input;
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = {
      init: { headers: { Accept: "application/json" } },
    };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);
    await requestFn();

    const expectedUrl = "http://example.com/api/users/123";
    expect(calledUrl).toBe(expectedUrl);
    expect(calledInit?.method).toBe("GET");
  });

  it("works with method key without $ prefix", async () => {
    const key = "patch";
    const paths = ["http://example.com", "api", "patchTest"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledUrl: RequestInfo | URL | null = null;
    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledUrl = _input;
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = { init: { headers: {} } };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);
    await requestFn({ body: { json: params } });

    const expectedUrl = paths.join("/");
    expect(calledUrl).toBe(expectedUrl);
    expect(calledInit?.method).toBe("PATCH");
    expect(calledInit?.body).toBe(JSON.stringify(params));
  });

  it("propagates errors from fetch (with helpful message)", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "error"];
    const params = {};
    const dynamicKeys: string[] = [];
    const error = new Error("Fetch failed");

    global.fetch = ((_input, _init) => {
      return Promise.reject(error);
    }) as typeof fetch;

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await expect(requestFn()).rejects.toMatchObject({
      message: "[httpMethod] GET http://example.com/api/error failed: Fetch failed",
      cause: error,
    });
  });

  it("wraps a null rejection from a custom fetch", async () => {
    const fetch: typeof globalThis.fetch = () => Promise.reject(null);
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], { fetch });

    await expect(request()).rejects.toMatchObject({
      message: "[httpMethod] GET http://example.com/api failed: null",
      cause: null,
    });
  });

  it("preserves an AbortError from a custom fetch without a signal", async () => {
    const reason = { name: "AbortError" };
    const fetch: typeof globalThis.fetch = () => Promise.reject(reason);
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], { fetch });

    await expect(request()).rejects.toBe(reason);
  });

  it("preserves AbortController cancellation errors", async () => {
    const controller = new AbortController();
    controller.abort();
    const requestFn = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      init: { signal: controller.signal },
    });

    await expect(requestFn()).rejects.toBe(controller.signal.reason);
    expect(controller.signal.reason.name).toBe("AbortError");
  });

  it("preserves a custom abort reason", async () => {
    const controller = new AbortController();
    const reason = new Error("Cancelled by caller");
    controller.abort(reason);
    const requestFn = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      init: { signal: controller.signal },
    });

    await expect(requestFn()).rejects.toBe(reason);
  });

  it("wraps an unrelated fetch error even when the signal is aborted", async () => {
    const controller = new AbortController();
    controller.abort(new Error("Cancelled by caller"));
    const error = new Error("Fetch failed independently");
    const fetch: typeof globalThis.fetch = () => Promise.reject(error);
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      fetch,
      init: { signal: controller.signal },
    });

    await expect(request()).rejects.toMatchObject({
      message: "[httpMethod] GET http://example.com/api failed: Fetch failed independently",
      cause: error,
    });
  });

  it("merges default Headers instance with client headers object", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "headersTest"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultHeaders = new Headers();
    defaultHeaders.append("X-Default", "defaultValue");
    const clientHeaders = { "x-custom": "customValue" };

    const defaultOptions = { init: { headersInit: defaultHeaders } };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    const clientOptions = { init: { headers: clientHeaders } };
    await requestFn(undefined, clientOptions);

    expect(calledInit?.headers).toEqual({
      "x-default": "defaultValue",
      "x-custom": "customValue",
    });
  });

  it("merges default headers object with client Headers instance", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "headersTest"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const clientHeaders = new Headers();
    clientHeaders.append("X-Default", "defaultValue");
    const defaultHeaders = { "x-custom": "customValue" };

    const defaultOptions = { init: { headersInit: clientHeaders } };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    const clientOptions = { init: { headers: defaultHeaders } };
    await requestFn(undefined, clientOptions);

    expect(calledInit?.headers).toEqual({
      "x-default": "defaultValue",
      "x-custom": "customValue",
    });
  });

  it("merges Headers passed as a Headers instance and an array", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "headersTest"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultHeaders = new Headers();
    defaultHeaders.append("X-Default", "defaultValue");
    const clientHeaders: [string, string][] = [["X-Custom", "customValue"]];

    const defaultOptions = { init: { headersInit: defaultHeaders } };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    const clientOptions = { init: { headersInit: clientHeaders } };
    await requestFn(undefined, clientOptions);

    expect(calledInit?.headers).toEqual({
      "x-default": "defaultValue",
      "x-custom": "customValue",
    });
  });

  it("overrides default headers with client headers when keys overlap using different HeadersInit forms", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "headersOverride"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultHeaders: [string, string][] = [["X-Test", "default"]];
    const clientHeaders = new Headers();
    clientHeaders.append("X-Test", "client");

    const defaultOptions = { init: { headersInit: defaultHeaders } };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    const clientOptions = { init: { headersInit: clientHeaders } };
    await requestFn(undefined, clientOptions);

    expect(calledInit?.headers).toEqual({ "x-test": "client" });
  });

  it("does NOT override user-provided content-type even when body.json is present (defaultOptions provided)", async () => {
    const key = "$post";
    const paths = ["http://example.com", "api", "priority"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = {
      init: {
        headers: { "Content-Type": "custom/type" },
        body: "default-body",
      },
    };

    const clientOptions = {
      init: {
        headers: { Authorization: "Bearer xyz" },
        body: "client-body",
      },
    };

    const jsonBody = { hello: "world" };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);
    await requestFn({ body: { json: jsonBody } }, clientOptions);

    // Body should use JSON string
    expect(calledInit?.body).toBe(JSON.stringify(jsonBody));
    // content-type should remain user-provided ("custom/type"), not forced to application/json
    expect(calledInit?.headers).toEqual({
      "content-type": "custom/type",
      authorization: "Bearer xyz",
    });
  });

  it("sets inferred content-type when body.json is present and user has NOT provided content-type", async () => {
    const key = "$post";
    const paths = ["http://example.com", "api", "priority"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = {
      init: {
        // No content-type here
        headers: { Accept: "application/json" },
      },
    };

    const clientOptions = {
      init: {
        // Still no content-type
        headers: { Authorization: "Bearer xyz" },
      },
    };

    const jsonBody = { hello: "world" };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);
    await requestFn({ body: { json: jsonBody } }, clientOptions);

    expect(calledInit?.body).toBe(JSON.stringify(jsonBody));
    expect(calledInit?.headers).toEqual({
      accept: "application/json",
      authorization: "Bearer xyz",
      "content-type": "application/json",
    });
  });

  it.each(["managed", "explicit"] as const)(
    "omits undefined typed headers before merging in %s mode",
    async (cookieMode) => {
      let calledInit: CapturedInit | undefined;
      const request = httpMethod("$get", ["http://example.com"], {}, [], {
        cookieMode,
        init: { headers: { "X-Default": "default", "X-Inner": "default" } },
        fetch: async (_input, init) => {
          calledInit = init as CapturedInit;

          return new Response(null);
        },
      });
      const headers = {
        "x-default": undefined,
        "X-Inner": undefined,
        "X-Omitted": undefined,
        "X-Empty": "",
        "X-Literal": "undefined",
        "X-Concrete": "value",
      };

      await request(
        { requestHeaders: { headers, cookies: undefined } },
        { init: { headers: { "x-inner": "inner" } } },
      );

      expect(calledInit?.headers).toEqual({
        "x-default": "default",
        "x-inner": "inner",
        "x-empty": "",
        "x-literal": "undefined",
        "x-concrete": "value",
      });
      expect(Object.hasOwn(headers, "X-Omitted")).toBe(true);
      expect(headers["X-Omitted"]).toBeUndefined();
    },
  );

  it.each([undefined, "existing=1"])(
    "omits undefined cookies while preserving existing Cookie %s",
    async (existingCookie) => {
      let calledInit: CapturedInit | undefined;
      const request = httpMethod("$get", ["http://example.com"], {}, [], {
        cookieMode: "explicit",
        init: existingCookie ? { headers: { Cookie: existingCookie } } : {},
        fetch: async (_input, init) => {
          calledInit = init as CapturedInit;

          return new Response(null);
        },
      });
      const cookies = { omitted: undefined };

      await request({ requestHeaders: { cookies, headers: undefined } });
      expect(calledInit?.headers).toEqual(existingCookie ? { cookie: existingCookie } : undefined);

      await request({
        requestHeaders: {
          cookies: { ...cookies, empty: "", literal: "undefined", concrete: "value" },
          headers: undefined,
        },
      });
      const serialized = "empty=; literal=undefined; concrete=value";
      expect(calledInit?.headers).toEqual({
        cookie: existingCookie ? `${existingCookie}; ${serialized}` : serialized,
      });
      expect(cookies).toEqual({ omitted: undefined });
    },
  );

  it("merges existing Cookie header with requestHeaders.cookies", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "withCookies"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = {
      cookieMode: "explicit" as const,
      init: { headers: { Cookie: "a=1" } },
    };

    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    const methodParam = {
      requestHeaders: {
        cookies: { b: "2" },
        headers: undefined,
      },
    } as const;

    await requestFn(methodParam);

    expect(calledInit?.headers).toEqual({
      cookie: "a=1; b=2",
    });
  });

  it("keeps an existing Cookie header unchanged when the cookie map is empty", async () => {
    let calledInit: CapturedInit | undefined;
    const fetch: typeof globalThis.fetch = (_input, init) => {
      calledInit = init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    };
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      fetch,
      cookieMode: "explicit",
      init: { headers: { Cookie: "a=1" } },
    });

    await request({ requestHeaders: { cookies: {}, headers: undefined } });

    expect(calledInit?.headers).toEqual({ cookie: "a=1" });
  });

  it("defaults to managed mode while retaining transport headers", async () => {
    let calledInit: CapturedInit | undefined;
    const fetch: typeof globalThis.fetch = (_input, init) => {
      calledInit = init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    };
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      fetch,
      init: { headers: { Cookie: "transport=1" } },
    });

    await request();
    expect(calledInit?.headers).toEqual({ cookie: "transport=1" });
  });

  it.each([undefined, "managed"] as const)(
    "rejects cookie arguments before fetch when cookieMode is %s",
    async (cookieMode) => {
      const fetch = vi.fn<typeof globalThis.fetch>();
      const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
        cookieMode,
        fetch,
      });

      await expect(
        request({ requestHeaders: { cookies: {}, headers: undefined } }),
      ).rejects.toThrow('Cookie arguments are not supported in "managed" mode');
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("retains managed Cookie headers for browser custom transports only", async () => {
    simulateBrowserRuntime();
    let calledInit: CapturedInit | undefined;
    const customFetch: typeof globalThis.fetch = (_input, init) => {
      calledInit = init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    };
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      cookieMode: "managed",
      fetch: customFetch,
      init: { headers: { Cookie: "transport=1" } },
    });
    await request();
    expect(calledInit?.headers).toEqual({ cookie: "transport=1" });

    const overrideRequest = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      cookieMode: "managed",
      init: { headers: { Cookie: "transport=1" } },
    });
    await overrideRequest(undefined, { fetch: customFetch });
    expect(calledInit?.headers).toEqual({ cookie: "transport=1" });

    global.fetch = customFetch;
    await overrideRequest();
    expect(calledInit?.headers).toBeUndefined();
  });

  it("does not attach body for GET/HEAD even if body.json is provided", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "nobody"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await requestFn({ body: { json: { should: "be-ignored" } } });

    expect(calledInit?.method).toBe("GET");
    expect(calledInit?.body).toBeUndefined();
  });

  it("removes defaultOptions.init.body for GET requests", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "nobody"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = {
      init: {
        headers: { Accept: "application/json" },
        body: "default-body",
      },
    };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await requestFn();

    expect(calledInit?.method).toBe("GET");
    expect(calledInit?.headers).toEqual({ accept: "application/json" });
    expect(calledInit?.body).toBeUndefined();
  });

  it("does not set content-type for FormData (let the browser set multipart boundary)", async () => {
    const key = "$post";
    const paths = ["http://example.com", "api", "upload"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const fd = new FormData();
    fd.append("file", new Blob(["abc"]), "a.txt");

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await requestFn({ body: { formData: fd, json: undefined } });

    expect(calledInit?.method).toBe("POST");
    // No explicit content-type here
    expect(calledInit?.headers).toEqual(undefined);
    // Body is the FormData object (opaque to equality, but presence is enough)
    expect(calledInit?.body).toBeDefined();
  });

  it("includes cookies from requestHeaders.cookies into the Cookie header", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "withCookies"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = { init: {}, cookieMode: "explicit" as const };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    const methodParam = {
      requestHeaders: {
        cookies: {
          sessionId: "abc123",
          theme: "dark",
        },
        headers: undefined,
      },
    };

    await requestFn(methodParam);

    expect(calledInit?.headers).toEqual({
      cookie: "sessionId=abc123; theme=dark",
    });
  });

  it("rejects cookie map entries that cannot be safely serialized", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "withCookies"];
    const params = {};
    const dynamicKeys: string[] = [];

    let fetchCalled = false;
    global.fetch = ((_input, _init) => {
      fetchCalled = true;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const requestFn = httpMethod(key, paths, params, dynamicKeys, { cookieMode: "explicit" });

    await expect(
      requestFn({
        requestHeaders: {
          cookies: {
            sessionId: "abc123; injected=true",
          },
          headers: undefined,
        },
      }),
    ).rejects.toThrow('Invalid cookie value for "sessionId".');
    await expect(
      requestFn({
        requestHeaders: {
          cookies: {
            "bad name": "abc123",
          },
          headers: undefined,
        },
      }),
    ).rejects.toThrow("Invalid cookie name: bad name");
    expect(fetchCalled).toBe(false);
  });

  it.each(["window", "document"])(
    "allows explicit cookies on a server with only a %s shim",
    async (shim) => {
      vi.stubGlobal("window", undefined);
      vi.stubGlobal("document", undefined);
      vi.stubGlobal(shim, {});
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response());
      const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
        cookieMode: "explicit",
        fetch,
      });

      await request({ requestHeaders: { cookies: { session: "abc" }, headers: undefined } });

      expect(fetch).toHaveBeenCalledOnce();
      expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({ cookie: "session=abc" });
    },
  );

  it.each(["window", "document"])(
    "retains managed transport cookies on a server with only a %s shim",
    async (shim) => {
      vi.stubGlobal("window", undefined);
      vi.stubGlobal("document", undefined);
      vi.stubGlobal(shim, {});
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response());
      global.fetch = fetch;
      const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
        init: { headers: { Cookie: "transport=1" } },
      });

      await request();

      expect(fetch).toHaveBeenCalledOnce();
      expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({ cookie: "transport=1" });
    },
  );

  it("rejects explicit mode in browser runtimes before calling fetch", async () => {
    simulateBrowserRuntime();
    const fetch = vi.fn<typeof globalThis.fetch>();
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      cookieMode: "explicit",
      fetch,
    });

    await expect(
      request({ requestHeaders: { cookies: { session: "abc" }, headers: undefined } }),
    ).rejects.toThrow('cookieMode "explicit" is not supported in browser runtimes');
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects explicit mode in Web Workers before calling fetch", async () => {
    class WorkerGlobalScope {
      navigator = { product: "Gecko" };
    }
    vi.stubGlobal("WorkerGlobalScope", WorkerGlobalScope);
    vi.stubGlobal("self", new WorkerGlobalScope());
    const fetch = vi.fn<typeof globalThis.fetch>();
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      cookieMode: "explicit",
      fetch,
    });

    await expect(request()).rejects.toThrow('cookieMode "explicit" is not supported');
    expect(fetch).not.toHaveBeenCalled();
  });

  it("omits Cookie headers for native fetch in Web Workers", async () => {
    class WorkerGlobalScope {
      navigator = { product: "Gecko" };
    }
    vi.stubGlobal("WorkerGlobalScope", WorkerGlobalScope);
    vi.stubGlobal("self", new WorkerGlobalScope());
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response());
    global.fetch = fetch;
    const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
      init: { headers: { Cookie: "secret=1" } },
    });

    await request();
    expect(fetch.mock.calls[0]?.[1]?.headers).toBeUndefined();
  });

  it.each(["Cloudflare-Workers", undefined])(
    "allows explicit cookie arguments in server workers with user agent %s",
    async (userAgent) => {
      class WorkerGlobalScope {
        navigator = userAgent ? { userAgent } : undefined;
      }
      vi.stubGlobal("WorkerGlobalScope", WorkerGlobalScope);
      vi.stubGlobal("self", new WorkerGlobalScope());
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response());
      const request = httpMethod("$get", ["http://example.com", "api"], {}, [], {
        cookieMode: "explicit",
        fetch,
      });

      await request({ requestHeaders: { cookies: { session: "abc" }, headers: undefined } });
      expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({ cookie: "session=abc" });
    },
  );

  it("sets inferred content-type for text body when user has NOT provided one", async () => {
    const key = "$post";
    const paths = ["http://example.com", "api", "textBody"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await requestFn({ body: { text: "hello", json: undefined } });

    expect(calledInit?.method).toBe("POST");
    expect(calledInit?.body).toBe("hello");
    expect(calledInit?.headers).toEqual({
      "content-type": "text/plain; charset=utf-8",
    });
  });

  it("sets inferred content-type for URLSearchParams body", async () => {
    const key = "$post";
    const paths = ["http://example.com", "api", "urlencoded"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const usp = new URLSearchParams();
    usp.set("a", "1");
    usp.set("b", "2");

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await requestFn({ body: { urlencoded: usp, json: undefined } });

    expect(calledInit?.method).toBe("POST");
    // Body instance identity is kept
    expect(calledInit?.body).toBe(usp);
    expect(calledInit?.headers).toEqual({
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
    });
  });

  it("does not set content-type for raw body", async () => {
    const key = "$put";
    const paths = ["http://example.com", "api", "raw"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 204 }));
    }) as typeof fetch;

    const payload = new Uint8Array([1, 2, 3]).buffer;

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await requestFn({ body: { raw: payload, json: undefined } });

    expect(calledInit?.method).toBe("PUT");
    expect(calledInit?.body).toBe(payload);
    expect(calledInit?.headers ?? {}).not.toHaveProperty("content-type");
  });

  it("does not attach body for HEAD even if body is provided", async () => {
    const key = "$head";
    const paths = ["http://example.com", "api", "head"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await requestFn({ body: { json: { will: "be-ignored" } } });

    expect(calledInit?.method).toBe("HEAD");
    expect(calledInit?.body).toBeUndefined();
  });

  it("removes options.init.body for HEAD requests", async () => {
    const key = "$head";
    const paths = ["http://example.com", "api", "head"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await requestFn(undefined, {
      init: {
        headers: { Accept: "application/json" },
        body: "client-body",
      },
    });

    expect(calledInit?.method).toBe("HEAD");
    expect(calledInit?.headers).toEqual({ accept: "application/json" });
    expect(calledInit?.body).toBeUndefined();
  });

  it("keeps init.body for POST when no methodParam.body is provided", async () => {
    const key = "$post";
    const paths = ["http://example.com", "api", "priority"];
    const params = {};
    const dynamicKeys: string[] = [];

    let calledInit: CapturedInit | undefined = {};
    global.fetch = ((_input, _init) => {
      calledInit = _init as CapturedInit | undefined;

      return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const requestFn = httpMethod(key, paths, params, dynamicKeys, {
      init: {
        headers: { Accept: "application/json" },
        body: "default-body",
      },
    });

    await requestFn(undefined, {
      init: {
        body: "client-body",
      },
    });

    expect(calledInit?.method).toBe("POST");
    expect(calledInit?.headers).toEqual({ accept: "application/json" });
    expect(calledInit?.body).toBe("client-body");
  });

  it("wraps non-Error rejections with helpful message", async () => {
    const key = "$get";
    const paths = ["http://example.com", "api", "boom"];
    const params = {};
    const dynamicKeys: string[] = [];

    global.fetch = ((_input, _init) => {
      return Promise.reject("string-failure"); // not an Error
    }) as typeof fetch;

    const defaultOptions = { init: {} };
    const requestFn = httpMethod(key, paths, params, dynamicKeys, defaultOptions);

    await expect(requestFn()).rejects.toThrow(
      "[httpMethod] GET http://example.com/api/boom failed: string-failure",
    );
  });
});
