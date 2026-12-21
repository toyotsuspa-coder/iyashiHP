import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
const workerModule = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

function createActor() {
  const values = new Map();
  const storage = {
    get: async (key) => values.get(key),
    transaction: async (callback) => callback({
      get: async (key) => values.get(key),
      put: async (key, value) => values.set(key, structuredClone(value))
    })
  };
  return new workerModule.GiftRecords({ storage });
}

function makeRecord(baseCode, confirmationNumber) {
  const recipientCode = 'V7000-' + baseCode + 'A';
  const senderCode = 'V7000-' + baseCode + 'B';
  const recipientShortCode = confirmationNumber + 'A';
  const senderShortCode = confirmationNumber + 'B';
  const recipientUrl = new URL('https://toyotsuspa-coder.github.io/iyashiHP/ticket.html');
  recipientUrl.searchParams.set('code', recipientCode);
  recipientUrl.searchParams.set('shortCode', recipientShortCode);
  const senderCouponUrl = new URL('https://toyotsuspa-coder.github.io/iyashiHP/sender-coupon.html');
  senderCouponUrl.searchParams.set('code', senderCode);
  senderCouponUrl.searchParams.set('shortCode', senderShortCode);
  return {
    purchaserSurname: 'Test',
    purchaserGivenName: 'User',
    amount: '7000',
    purchaseDate: '2026-12-01',
    expirationDate: '2027-02-01',
    baseCode,
    confirmationNumber,
    recipientShortCode,
    senderShortCode,
    recipientCode,
    recipientUrl: recipientUrl.href,
    senderCode,
    senderCouponUrl: senderCouponUrl.href
  };
}

async function post(actor, body) {
  return actor.fetch(new Request('https://gift-history.internal/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }));
}

test('bootstrap merges histories from multiple devices', async () => {
  const actor = createActor();
  const firstRecord = makeRecord('20261201-ABCDEFGH-01', '1234');
  const secondRecord = makeRecord('20261202-IJKLMNOP-01', '5678');

  await post(actor, {
    action: 'bootstrap',
    state: {
      production: { bases: [firstRecord.baseCode], records: [firstRecord] },
      test: { bases: [], records: [] },
      confirmationNumbers: ['1234']
    }
  });
  const response = await post(actor, {
    action: 'bootstrap',
    state: {
      production: { bases: [secondRecord.baseCode], records: [secondRecord] },
      test: { bases: [], records: [] },
      confirmationNumbers: ['5678']
    }
  });
  const { state } = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(state.production.records.map((record) => record.baseCode), [
    firstRecord.baseCode,
    secondRecord.baseCode
  ]);
  assert.deepEqual(new Set(state.confirmationNumbers), new Set(['1234', '5678']));
});

test('deleting records retains issued-code history and prevents reuse', async () => {
  const actor = createActor();
  const record = makeRecord('20261201-ABCDEFGH-01', '1234');
  await post(actor, {
    action: 'bootstrap',
    state: {
      production: { bases: [record.baseCode], records: [record] },
      test: { bases: [], records: [] },
      confirmationNumbers: ['1234']
    }
  });

  const deleted = await post(actor, {
    action: 'deleteSelected',
    dataset: 'production',
    baseCodes: [record.baseCode]
  });
  const deletedState = (await deleted.json()).state;
  assert.equal(deletedState.production.records.length, 0);
  assert.deepEqual(deletedState.production.bases, [record.baseCode]);
  assert.deepEqual(deletedState.confirmationNumbers, ['1234']);

  const reused = await post(actor, {
    action: 'issue',
    isTest: false,
    record
  });
  assert.equal(reused.status, 409);
});

test('rejects gift links outside the published ticket pages', async () => {
  const actor = createActor();
  const record = makeRecord('20261201-ABCDEFGH-01', '1234');
  record.recipientUrl = 'https://example.com/steal';
  const response = await post(actor, {
    action: 'bootstrap',
    state: {
      production: { bases: [record.baseCode], records: [record] },
      test: { bases: [], records: [] },
      confirmationNumbers: ['1234']
    }
  });

  assert.equal(response.status, 400);
});

test('requires the shared password on the public sync API', async () => {
  const actor = createActor();
  const env = {
    ALLOWED_ORIGIN: 'https://toyotsuspa-coder.github.io',
    GIFT_SYNC_PASSWORD: 'a'.repeat(32),
    GIFT_RECORDS: {
      idFromName: () => 'shared',
      get: () => actor
    }
  };
  const request = new Request('https://worker.example/api/gift/records', {
    headers: { Origin: env.ALLOWED_ORIGIN }
  });
  const unauthorized = await workerModule.default.fetch(request, env);
  assert.equal(unauthorized.status, 401);

  const authorized = await workerModule.default.fetch(new Request(request.url, {
    headers: {
      Origin: env.ALLOWED_ORIGIN,
      Authorization: 'Bearer ' + env.GIFT_SYNC_PASSWORD
    }
  }), env);
  assert.equal(authorized.status, 200);
  assert.equal((await authorized.json()).state.production.records.length, 0);

  const preflight = await workerModule.default.fetch(new Request(request.url, {
    method: 'OPTIONS',
    headers: {
      Origin: env.ALLOWED_ORIGIN,
      'Access-Control-Request-Headers': 'authorization,content-type'
    }
  }), env);
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/i);
});
