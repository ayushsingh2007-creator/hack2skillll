const test = require('node:test');
const assert = require('node:assert/strict');
const tutor = require('../api/tutor.js');

let originalFetch;
let originalApiKey;
let originalModel;

test.beforeEach(() => {
  originalFetch = global.fetch;
  originalApiKey = process.env.GEMINI_API_KEY;
  originalModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_MODEL;
  global.fetch = async () => {
    throw new Error('Unexpected provider request');
  };
});

test.afterEach(() => {
  global.fetch = originalFetch;
  restoreEnv('GEMINI_API_KEY', originalApiKey);
  restoreEnv('GEMINI_MODEL', originalModel);
});

function restoreEnv(name, value) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

async function callTutor(body, method = 'POST') {
  const res = responseRecorder();
  await tutor({ method, body }, res);
  return res;
}

function providerResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

test('rejects methods other than POST without calling Gemini', async () => {
  const res = await callTutor({}, 'GET');
  assert.equal(res.statusCode, 405);
  assert.match(res.body.error, /POST/);
});

test('reports missing server API key without calling Gemini', async () => {
  delete process.env.GEMINI_API_KEY;
  const res = await callTutor({ message: 'hello' });
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /GEMINI_API_KEY/);
});

test('returns a normalized tutor response for a successful model call', async () => {
  let requestUrl;
  let requestOptions;
  const modelOutput = {
    kind: 'answer',
    fullyCorrect: true,
    feedback: '  Good reasoning.  ',
    hint: 'unused hint',
    clarifyingQuestion: '',
    evidence: 'You traced each midpoint.',
    nextStep: 'Try a missing target.'
  };
  global.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return providerResponse(200, {
      candidates: [{ content: { parts: [{ text: JSON.stringify(modelOutput) }] } }]
    });
  };

  const res = await callTutor({ message: 'I traced it.', turn: 2, hintCount: 1 });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    kind: 'answer',
    fullyCorrect: true,
    feedback: 'Good reasoning.',
    hint: 'unused hint',
    clarifyingQuestion: '',
    evidence: 'You traced each midpoint.',
    nextStep: 'Try a missing target.'
  });
  assert.match(requestUrl, /gemini-3\.8-flash:generateContent$/);
  assert.equal(requestOptions.headers['x-goog-api-key'], 'test-key');
  const sent = JSON.parse(requestOptions.body);
  assert.equal(sent.generationConfig.responseMimeType, 'application/json');
  assert.match(sent.contents[0].parts[0].text, /I traced it\./);
});

test('bounds generated text fields and replaces an unknown response kind', async () => {
  global.fetch = async () => providerResponse(200, {
    candidates: [{ content: { parts: [{ text: JSON.stringify({
      kind: 'unexpected', fullyCorrect: 'yes', feedback: 'x'.repeat(400)
    }) }] } }]
  });

  const res = await callTutor({ message: 'try' });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.kind, 'answer');
  assert.equal(res.body.fullyCorrect, false);
  assert.equal(res.body.feedback.length, 280);
});

test('marks provider rate limits as eligible for fallback guidance', async () => {
  global.fetch = async () => providerResponse(429, { error: { status: 'RESOURCE_EXHAUSTED' } });
  const originalError = console.error;
  console.error = () => {};
  try {
    const res = await callTutor({ message: 'try' });
    assert.equal(res.statusCode, 502);
    assert.equal(res.body.fallbackAllowed, true);
  } finally {
    console.error = originalError;
  }
});

test('does not enable fallback for malformed model JSON', async () => {
  global.fetch = async () => providerResponse(200, {
    candidates: [{ content: { parts: [{ text: '{not json' }] } }]
  });
  const res = await callTutor({ message: 'try' });
  assert.equal(res.statusCode, 502);
  assert.equal(res.body.fallbackAllowed, false);
});

test('handles provider network errors with a retryable server response', async () => {
  global.fetch = async () => { throw new Error('network unavailable'); };
  const originalError = console.error;
  console.error = () => {};
  try {
    const res = await callTutor({ message: 'try' });
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.fallbackAllowed, true);
  } finally {
    console.error = originalError;
  }
});
