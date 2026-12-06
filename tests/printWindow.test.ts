import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPrintWindow } from '../src/lib/printWindow';

test('opens an isolated noopener blob tab, resolves relative image URLs, and injects auto-print', async () => {
  let openedUrl = '';
  let openedTarget = '';
  let openedFeatures = '';
  let capturedBlob: Blob | null = null;

  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  URL.createObjectURL = (blob: Blob) => {
    capturedBlob = blob;
    return 'blob:http://localhost:8080/print-test';
  };
  URL.revokeObjectURL = () => {};

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: { href: 'https://ahrom.ir/executive/all-orders' },
      open: (url: string, target: string, features: string) => {
        openedUrl = url;
        openedTarget = target;
        openedFeatures = features;
        return null; // noopener always returns null
      },
    },
  });

  try {
    let started = 0;
    const ok = openPrintWindow('<html><body><img src="/logo.png" />invoice</body></html>', () => { started++; });
    assert.equal(ok, true);
    assert.equal(started, 1);
    assert.equal(openedUrl, 'blob:http://localhost:8080/print-test');
    assert.equal(openedTarget, '_blank');
    assert.equal(openedFeatures, 'noopener,noreferrer');
    assert.ok(capturedBlob);
    const text = await (capturedBlob as Blob).text();
    assert.match(text, /src="https:\/\/ahrom\.ir\/logo\.png"/);
    assert.match(text, /window\.print\(\)/);
    assert.match(text, /afterprint/);
  } finally {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  }
});

test('returns false and revokes blob URL when window.open throws', () => {
  let revoked = '';
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  URL.createObjectURL = () => 'blob:http://localhost:8080/fail-test';
  URL.revokeObjectURL = (url: string) => { revoked = url; };

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: { href: 'https://ahrom.ir/' },
      open: () => { throw new Error('blocked'); },
    },
  });

  try {
    let started = false;
    assert.equal(openPrintWindow('<html><body>test</body></html>', () => { started = true; }), false);
    assert.equal(started, false);
    assert.equal(revoked, 'blob:http://localhost:8080/fail-test');
  } finally {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  }
});