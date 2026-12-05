/**
 * Lightweight runtime polyfills for older browsers (Chrome 55–109, Safari 11–15,
 * Firefox 55–103, Edge Legacy, old Android WebViews & Windows 7 browsers).
 * Imported first in src/main.tsx before React and Firebase initialize.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

const g: any =
  typeof globalThis !== 'undefined'
    ? globalThis
    : typeof window !== 'undefined'
      ? window
      : typeof self !== 'undefined'
        ? self
        : {};

if (typeof g.globalThis === 'undefined') {
  g.globalThis = g;
}

if (typeof Object.hasOwn !== 'function') {
  Object.hasOwn = function hasOwn(obj: object, prop: PropertyKey): boolean {
    if (obj === null || obj === undefined) {
      throw new TypeError('Cannot convert undefined or null to object');
    }
    return Object.prototype.hasOwnProperty.call(Object(obj), prop);
  };
}

if (typeof Object.fromEntries !== 'function') {
  Object.fromEntries = function fromEntries<T = any>(
    iterable: Iterable<readonly [PropertyKey, T]>
  ): { [k: string]: T } {
    const result: Record<PropertyKey, T> = {};
    for (const pair of iterable) {
      if (pair && pair.length >= 2) {
        result[pair[0]] = pair[1];
      }
    }
    return result as { [k: string]: T };
  };
}

if (typeof Array.prototype.at !== 'function') {
  Object.defineProperty(Array.prototype, 'at', {
    value: function at(this: any[], n: number) {
      const len = this.length >>> 0;
      let relativeIndex = Math.trunc(n) || 0;
      if (relativeIndex < 0) relativeIndex += len;
      if (relativeIndex < 0 || relativeIndex >= len) return undefined;
      return this[relativeIndex];
    },
    writable: true,
    enumerable: false,
    configurable: true,
  });
}

if (typeof String.prototype.at !== 'function') {
  Object.defineProperty(String.prototype, 'at', {
    value: function at(this: string, n: number) {
      const str = String(this);
      const len = str.length;
      let relativeIndex = Math.trunc(n) || 0;
      if (relativeIndex < 0) relativeIndex += len;
      if (relativeIndex < 0 || relativeIndex >= len) return undefined;
      return str.charAt(relativeIndex);
    },
    writable: true,
    enumerable: false,
    configurable: true,
  });
}

if (typeof Array.prototype.flat !== 'function') {
  Object.defineProperty(Array.prototype, 'flat', {
    value: function flat(this: any[], depth = 1): any[] {
      const flatten = (arr: any[], d: number): any[] => {
        const out: any[] = [];
        for (let i = 0; i < arr.length; i++) {
          if (!(i in arr)) continue;
          const item = arr[i];
          if (Array.isArray(item) && d > 0) {
            const nested = flatten(item, d - 1);
            for (let j = 0; j < nested.length; j++) out.push(nested[j]);
          } else {
            out.push(item);
          }
        }
        return out;
      };
      return flatten(this, Number(depth));
    },
    writable: true,
    enumerable: false,
    configurable: true,
  });
}

if (typeof Array.prototype.flatMap !== 'function') {
  Object.defineProperty(Array.prototype, 'flatMap', {
    value: function flatMap(this: any[], callback: any, thisArg?: any): any[] {
      const mapped = Array.prototype.map.call(this, callback, thisArg);
      return (mapped as any).flat(1);
    },
    writable: true,
    enumerable: false,
    configurable: true,
  });
}

if (typeof String.prototype.replaceAll !== 'function') {
  Object.defineProperty(String.prototype, 'replaceAll', {
    value: function replaceAll(
      this: string,
      search: string | RegExp,
      replacement: string | ((substring: string, ...args: any[]) => string)
    ): string {
      const str = String(this);
      if (search instanceof RegExp) {
        if (!search.global) {
          throw new TypeError('String.prototype.replaceAll called with a non-global RegExp');
        }
        return str.replace(search, replacement as any);
      }
      const searchStr = String(search);
      if (searchStr === '') {
        const rep = typeof replacement === 'function' ? replacement('', 0, str) : String(replacement);
        return rep + str.split('').join(rep) + rep;
      }
      const parts = str.split(searchStr);
      if (typeof replacement === 'function') {
        let out = parts[0];
        let offset = parts[0].length;
        for (let i = 1; i < parts.length; i++) {
          out += replacement(searchStr, offset, str) + parts[i];
          offset += searchStr.length + parts[i].length;
        }
        return out;
      }
      return parts.join(String(replacement));
    },
    writable: true,
    enumerable: false,
    configurable: true,
  });
}

if (typeof Promise !== 'undefined' && typeof Promise.allSettled !== 'function') {
  Promise.allSettled = function allSettled(promises: Iterable<any>): Promise<any[]> {
    return Promise.all(
      Array.from(promises).map((p) =>
        Promise.resolve(p).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      )
    );
  } as any;
}

if (typeof g.queueMicrotask !== 'function') {
  g.queueMicrotask = function queueMicrotask(callback: () => void) {
    Promise.resolve()
      .then(callback)
      .catch((err) => {
        setTimeout(() => {
          throw err;
        }, 0);
      });
  };
}

if (typeof g.structuredClone !== 'function') {
  g.structuredClone = function structuredClone(value: any): any {
    if (value === null || typeof value !== 'object') return value;
    if (value instanceof Date) return new Date(value.getTime());
    if (Array.isArray(value)) return value.map((item) => g.structuredClone(item));
    const clone: Record<string, any> = {};
    for (const key of Object.keys(value)) {
      clone[key] = g.structuredClone(value[key]);
    }
    return clone;
  };
}

if (typeof g.crypto !== 'undefined' && typeof g.crypto.randomUUID !== 'function') {
  g.crypto.randomUUID = function randomUUID(): string {
    const bytes = new Uint8Array(16);
    if (typeof g.crypto.getRandomValues === 'function') {
      g.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex: string[] = [];
    for (let i = 0; i < 16; i++) {
      hex.push(bytes[i].toString(16).padStart(2, '0'));
    }
    return (
      hex.slice(0, 4).join('') +
      '-' +
      hex.slice(4, 6).join('') +
      '-' +
      hex.slice(6, 8).join('') +
      '-' +
      hex.slice(8, 10).join('') +
      '-' +
      hex.slice(10, 16).join('')
    );
  };
}

if (
  typeof Element !== 'undefined' &&
  typeof Element.prototype.replaceChildren !== 'function'
) {
  Element.prototype.replaceChildren = function replaceChildren(...nodes: (Node | string)[]) {
    while (this.firstChild) {
      this.removeChild(this.firstChild);
    }
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      this.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
    }
  };
}

if (typeof window !== 'undefined') {
  if (typeof (window as any).ResizeObserver === 'undefined') {
    (window as any).ResizeObserver = class ResizeObserverFallback {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (typeof (window as any).IntersectionObserver === 'undefined') {
    (window as any).IntersectionObserver = class IntersectionObserverFallback {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }
}

export {};
