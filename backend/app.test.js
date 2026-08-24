import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './app.js';
import { disconnectPrisma } from './db.js';

let server;
let port;

async function req(method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token !== undefined) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`http://localhost:${port}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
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
