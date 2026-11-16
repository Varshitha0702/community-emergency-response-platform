let describeFn: any;
let itFn: any;
let expectFn: any;

try {
  // @ts-ignore
  const v = await import('vitest');
  describeFn = v.describe;
  itFn = v.it;
  expectFn = v.expect;
} catch {
  let queue: Array<{ name: string; fn: Function }> = [];
  let running = false;

  async function flush() {
    if (running) return;
    running = true;
    while (queue.length > 0) {
      const { name, fn } = queue.shift()!;
      try {
        await fn();
        console.log(`  ✓ ${name}`);
      } catch (err: any) {
        console.error(`  ✗ ${name}:`, err.message);
        process.exitCode = 1;
      }
    }
    running = false;
  }

  describeFn = (name: string, fn: Function) => {
    console.log(`\n--- ${name} ---`);
    fn();
    return flush();
  };

  itFn = (name: string, fn: Function) => {
    queue.push({ name, fn });
  };

  expectFn = (actual: any) => ({
    toBe: (exp: any) => {
      if (actual !== exp) throw new Error(`Expected ${exp} but got ${actual}`);
    },
    toEqual: (exp: any) => {
      if (JSON.stringify(actual) !== JSON.stringify(exp)) throw new Error(`Expected ${JSON.stringify(exp)} but got ${JSON.stringify(actual)}`);
    },
    toBeNull: () => {
      if (actual !== null) throw new Error(`Expected null but got ${actual}`);
    },
    toBeTruthy: () => {
      if (!actual) throw new Error(`Expected truthy but got ${actual}`);
    },
    toBeFalsy: () => {
      if (actual) throw new Error(`Expected falsy but got ${actual}`);
    },
    toMatch: (reg: RegExp) => {
      if (!reg.test(String(actual))) throw new Error(`"${actual}" does not match ${reg}`);
    },
    not: {
      toBe: (exp: any) => {
        if (actual === exp) throw new Error(`Expected not ${exp}`);
      },
      toBeNull: () => {
        if (actual === null) throw new Error(`Expected not null`);
      },
    },
  });
}

export const describe = describeFn;
export const it = itFn;
export const expect = expectFn;
