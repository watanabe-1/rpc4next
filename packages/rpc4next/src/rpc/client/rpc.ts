import { isDynamic, isOptionalCatchAll } from "./client-utils";
import type { PathParamsInput, RpcClientCreationOptions, RpcProxyHandler } from "./types";

type ProxyState = {
  parent: ProxyState | undefined;
  segment: string;
  dynamicKey: string | undefined;
  params: PathParamsInput;
  resolved?: { paths: string[]; dynamicKeys: string[] };
};

const resolvePath = (state: ProxyState) => {
  if (state.resolved) return state.resolved;

  const paths: string[] = [];
  const dynamicKeys: string[] = [];
  for (let current: ProxyState | undefined = state; current; current = current.parent) {
    paths.push(current.segment);
    if (current.dynamicKey) dynamicKeys.push(current.dynamicKey);
  }

  state.resolved = { paths: paths.reverse(), dynamicKeys: dynamicKeys.reverse() };

  return state.resolved;
};

const extendState = (state: ProxyState, segment: string): ProxyState => ({
  parent: state,
  segment,
  dynamicKey: isDynamic(segment) ? segment : undefined,
  params: state.params,
});

const createProxy = <T>(
  handler: RpcProxyHandler,
  options: RpcClientCreationOptions,
  state: ProxyState,
): T => {
  // We keep a callable target but route all calls through the `apply` trap.
  /* c8 ignore start */ // intentionally unreachable (apply trap intercepts calls)
  const target = function noop() {}; // required to make the proxy callable
  /* c8 ignore stop */

  const proxy = new Proxy(target, {
    // Calling the proxy supplies a value for the most recent dynamic segment.
    apply(_t, _thisArg, argArray: [value?: string | number | string[] | undefined, ...unknown[]]) {
      const value = argArray[0];
      const lastPath = state.segment;
      const lastKey = state.dynamicKey;

      if (!lastPath || !isDynamic(lastPath)) {
        // Guard: someone called the proxy when the tail isn't dynamic.
        throw new Error(`Cannot apply a value: "${lastPath ?? ""}" is not a dynamic segment.`);
      }
      if (value === undefined && !isOptionalCatchAll(lastPath)) {
        const label = lastKey ?? lastPath;
        throw new Error(`Missing value for dynamic parameter: ${String(label)}`);
      }

      // Note: we keep the dynamic placeholder in `paths`.
      // The `handler` should substitute using `params`.
      const nextParams: PathParamsInput = Object.assign(Object.create(null), state.params, {
        [lastKey ?? lastPath]: Array.isArray(value) ? [...value] : value,
      });

      return createProxy(handler, options, {
        ...state,
        params: nextParams,
      });
    },

    // Property access either:
    // 1) lets `handler` short-circuit and return something, or
    // 2) appends a dynamic or static path segment and returns another proxy.
    get(_t, key: string | symbol) {
      // Avoid Promise-thenable pitfalls and handle symbols gracefully.
      if (key === "then" || typeof key === "symbol") {
        // Returning undefined prevents accidental thenable behavior and
        // satisfies introspection (e.g., util.inspect).
        return undefined as unknown as T;
      }

      // Give the handler a chance to produce a terminal value or a method.
      const handled = handler(key, {
        get paths() {
          return resolvePath(state).paths;
        },
        params: state.params,
        get dynamicKeys() {
          return resolvePath(state).dynamicKeys;
        },
        options,
      });
      if (handled !== undefined) {
        return handled as T;
      }

      // Extend the chain with either a dynamic or static segment.
      return createProxy(handler, options, extendState(state, key));
    },
  });

  return proxy as unknown as T;
};

export const makeCreateRpc =
  (handler: RpcProxyHandler) =>
  <T extends object>(base: string = "/", options: RpcClientCreationOptions = {}) =>
    createProxy<T>(handler, options, {
      parent: undefined,
      segment: base,
      dynamicKey: undefined,
      params: Object.create(null),
    });
