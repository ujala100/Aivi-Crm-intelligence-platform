import assert from "node:assert/strict";

export async function captureExpectedApiErrors(expectedMessages, action) {
  const remaining = [...expectedMessages];
  const originalError = console.error;

  console.error = (...args) => {
    const [label, error] = args;
    if (
      args.length === 2 &&
      typeof label === "string" &&
      /^\[[^\r\n]+\] Unhandled API error:$/.test(label) &&
      error instanceof Error
    ) {
      const index = remaining.indexOf(error.message);
      if (index !== -1) {
        remaining.splice(index, 1);
        return;
      }
    }

    originalError.apply(console, args);
  };

  try {
    await action();
  } finally {
    console.error = originalError;
  }

  assert.deepEqual(remaining, [], "expected controlled API error logs were not observed");
}
