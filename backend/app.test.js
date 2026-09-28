import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { startServer } from './app.js';
import { disconnectPrisma } from './db.js';
import config from './config.js';

let server;
let port;

function testToken(userId = 1) {
  return jwt.sign({ userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

async function req(method, path, { body, token, raw } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token !== undefined) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`http://localhost:${port}${path}`, {
    method,
    headers,
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const ct = res.headers.get('content-type');
  let data = null;
  if (ct && ct.includes('application/json')) data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  server = await startServer(0);
  port = server.address().port;
});

after(async () => {
  await disconnectPrisma();
  server.close();
});

describe('Health Check', () => {
  it('should return ok status', async () => {
    const r = await req('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.status, 'ok');
    assert.ok(r.data.timestamp);
  });
});

describe('Auth - Validation', () => {
  it('should return 400 for invalid email', async () => {
    const r = await req('POST', '/register', {
      body: { name: 'Test', email: 'not-an-email', password: 'validPass1' },
    });
    assert.equal(r.status, 400);
    assert.equal(r.data.error, 'Validation failed');
    assert.ok(Array.isArray(r.data.details));
  });

  it('should return 400 for short password', async () => {
    const r = await req('POST', '/register', {
      body: { name: 'Test', email: 'test@example.com', password: '123' },
    });
    assert.equal(r.status, 400);
  });

  it('should return 400 for short name', async () => {
    const r = await req('POST', '/register', {
      body: { name: 'A', email: 'test@example.com', password: 'validPass1' },
    });
    assert.equal(r.status, 400);
  });

  it('should return 400 for missing fields', async () => {
    const r = await req('POST', '/register', { body: {} });
    assert.equal(r.status, 400);
  });

  it('should return 400 for login with invalid email', async () => {
    const r = await req('POST', '/login', {
      body: { email: 'bad', password: 'validPass1' },
    });
    assert.equal(r.status, 400);
  });

  it('should return 400 for login with short password', async () => {
    const r = await req('POST', '/login', {
      body: { email: 'test@example.com', password: '123' },
    });
    assert.equal(r.status, 400);
  });

  it('should return 400 for refresh-token with missing field', async () => {
    const r = await req('POST', '/refresh-token', { body: {} });
    assert.equal(r.status, 400);
  });
});

describe('Todos - Auth Middleware', () => {
  it('should return 401 without Authorization header', async () => {
    const r = await req('GET', '/todos');
    assert.equal(r.status, 401);
    assert.equal(r.data.error, 'Unauthorized');
  });

  it('should return 401 with malformed token', async () => {
    const r = await req('GET', '/todos', { token: 'invalid-token' });
    assert.equal(r.status, 401);
  });

  it('should return 401 with empty Bearer', async () => {
    const r = await req('GET', '/todos', { token: '' });
    assert.equal(r.status, 401);
  });

  it('should return 401 for POST /todos without token', async () => {
    const r = await req('POST', '/todos', { body: { title: 'Test' } });
    assert.equal(r.status, 401);
  });

  it('should return 401 for PUT /todos/:id without token', async () => {
    const r = await req('PUT', '/todos/1', { body: { title: 'Test' } });
    assert.equal(r.status, 401);
  });

  it('should return 401 for DELETE /todos/:id without token', async () => {
    const r = await req('DELETE', '/todos/1');
    assert.equal(r.status, 401);
  });
});

describe('Rate Limiter', () => {
  it('should return rate limit headers', async () => {
    const r = await fetch(`http://localhost:${port}/health`);
    assert.ok(r.headers.get('x-ratelimit-limit'));
    assert.ok(r.headers.get('x-ratelimit-remaining') !== null);
  });
});

describe('CORS', () => {
  it('should include CORS headers', async () => {
    const r = await fetch(`http://localhost:${port}/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://example.com', 'Access-Control-Request-Method': 'GET' },
    });
    assert.ok(r.headers.get('access-control-allow-origin'));
  });
});

describe('404 - Unknown Routes', () => {
  it('should return 404 for unknown routes', async () => {
    const r = await req('GET', '/nonexistent');
    assert.equal(r.status, 404);
  });
});

describe('Regression - Query Params Validation', () => {
  const token = testToken();

  for (const [query, field] of [
    ['sortBy=idd', 'sortBy'],
    ['order=up', 'order'],
    ['status=archive', 'status'],
    ['limit=abc', 'limit'],
    ['page=abc', 'page'],
    ['page=0', 'page'],
    ['page=-1', 'page'],
    ['page=1.5', 'page'],
    ['limit=0', 'limit'],
    ['limit=-5', 'limit'],
    ['limit=101', 'limit'],
    ['limit=99999999', 'limit'],
  ]) {
    it(`should return 400 for ?${query}`, async () => {
      const r = await req('GET', `/todos?${query}`, { token });
      assert.equal(r.status, 400);
      assert.equal(r.data.error, 'Validation failed');
      assert.equal(r.data.details[0].path[0], field);
    });
  }
});

describe('Regression - Path Param Validation', () => {
  const token = testToken();

  for (const [method, id] of [
    ['PUT', 'abc'],
    ['DELETE', 'abc'],
    ['PUT', '-1'],
    ['DELETE', '-1'],
    ['PUT', '1.5'],
  ]) {
    it(`should return 400 for ${method} /todos/${id}`, async () => {
      const r = await req(method, `/todos/${id}`, { token, body: { title: 'x' } });
      assert.equal(r.status, 400);
      assert.equal(r.data.error, 'Validation failed');
      assert.deepEqual(r.data.details[0].path, ['id']);
    });
  }
});

describe('Regression - Malformed JSON', () => {
  for (const [method, path] of [
    ['POST', '/register'],
    ['POST', '/login'],
    ['POST', '/refresh-token'],
  ]) {
    it(`should return 400 for broken JSON on ${path}`, async () => {
      const r = await req(method, path, { raw: '{"name":' });
      assert.equal(r.status, 400);
      assert.equal(r.data.error, 'Invalid JSON body');
    });
  }
});

describe('Regression - Email Normalization', () => {
  it('should trim surrounding whitespace before validating the email', async () => {
    const r = await req('POST', '/login', {
      body: { email: '  ana@example.com  ', password: 'short' },
    });
    // Si el email no se normalizara, fallaria por formato con "Invalid email format";
    // normalizado, el unico error posible es la longitud del password.
    assert.equal(r.status, 400);
    assert.deepEqual(r.data.details.map((d) => d.path[0]), ['password']);
  });
});
