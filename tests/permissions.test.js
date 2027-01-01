import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createApp } from '../server/app.js';
import { User, Category, Post, LoginAttempt } from '../server/db.js';
import { PAGE_LABELS, pagePermissions, canAccess, canVisitAdminPath } from '../src/admin/permissions.js';

test('page permissions default safely', () => {
  assert.equal(canAccess({ role: 'admin' }, 'landing:home'), true);
  assert.equal(canAccess({ role: 'editor' }, 'posts'), true);
  assert.equal(canAccess({ role: 'editor' }, 'categories'), true);
  assert.equal(canAccess({ role: 'editor' }, 'razorpay'), false);
  assert.equal(canAccess({ role: 'editor', permissions: {} }, 'posts'), false);
  assert.equal(canAccess({ role: 'unknown' }, 'posts'), false);
  assert.equal(canAccess({ role: 'admin' }, 'unknown'), false);
  const editor = { role: 'editor' };
  for (const path of ['/', '/posts/new', '/posts/123', '/categories', '/account']) assert.equal(canVisitAdminPath(editor, path), true, path);
  for (const path of ['/landing', '/landing/home', '/landing/_payments', '/razorpay-settings', '/referrals', '/users', '/permissions']) {
    assert.equal(canVisitAdminPath(editor, path), false, path);
    assert.equal(canVisitAdminPath({ role: 'admin' }, path), true, path);
  }
  assert.equal(canVisitAdminPath({ role: 'editor', permissions: { 'landing:home': 1 } }, '/landing/home'), true);
  assert.equal(canVisitAdminPath({ role: 'editor', permissions: { 'landing:home': 1 } }, '/landing/discount-pricing'), false);
});

test('existing sessions and API enforce per-page permissions', async (t) => {
  process.env.JWT_SECRET = 'test-secret-at-least-32-characters-long';
  process.env.MONGODB_URI = 'mongodb://unused';
  const hash = await bcrypt.hash('password1234', 4);
  const users = [
    { _id: 'admin', email: 'admin@example.com', role: 'admin', tokenVersion: 0, passwordHash: hash },
    { _id: 'editor', email: 'editor@example.com', role: 'editor', tokenVersion: 0, passwordHash: hash },
  ].map((u) => ({ ...u, async save() { return this; } }));
  t.mock.method(mongoose, 'connect', async () => mongoose);
  t.mock.method(User, 'findById', async (id) => users.find((u) => u._id === id));
  t.mock.method(User, 'findOne', async ({ email }) => users.find((u) => u.email === email));
  t.mock.method(User, 'estimatedDocumentCount', async () => users.length);
  t.mock.method(User, 'find', () => ({ sort: async () => users }));
  t.mock.method(LoginAttempt, 'countDocuments', async () => 0);
  t.mock.method(LoginAttempt, 'deleteMany', async () => ({}));
  t.mock.method(Category, 'find', () => ({ select() { return this; }, sort() { return this; }, lean: async () => [] }));
  t.mock.method(Post, 'findById', () => ({ lean: async () => ({ title: 'Test' }) }));
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = (path, cookie, method = 'GET', body) => fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'yr-admin', ...(cookie && { Cookie: cookie }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  const login = async (email) => {
    const r = await request('/auth/login', '', 'POST', { email, password: 'password1234' });
    assert.equal(r.status, 200);
    return r.headers.get('set-cookie').split(';')[0];
  };
  const admin = await login('admin@example.com');
  const editor = await login('editor@example.com');
  assert.equal((await request('/auth/me', editor)).status, 200);
  assert.equal((await request('/post-categories', editor)).status, 200);
  assert.equal((await request('/posts/test', editor)).status, 200);
  for (const path of ['/permissions', '/users', '/admin-landing', '/admin-landing/home', '/admin-landing/_payments', '/referrals/customers']) {
    assert.equal((await request(path, editor)).status, 403, path);
    assert.equal((await request(path)).status, 401, path);
  }
  assert.equal((await request('/permissions', admin)).status, 200);
  assert.equal((await request('/admin-landing', admin)).status, 200);
  const permissions = { ...pagePermissions('editor'), 'landing:home': 1 };
  assert.equal((await request('/permissions', admin, 'PUT', { email: 'admin@example.com', role: 'editor', permissions })).status, 403);
  assert.equal((await request('/permissions', admin, 'PUT', { email: 'editor@example.com', role: 'editor', permissions })).status, 200);
  const list = await (await request('/admin-landing', editor)).json();
  assert.deepEqual(list.pages.map((p) => p.key), ['home']);
  assert.equal((await request('/admin-landing/_payments', editor, 'PUT', { data: {} })).status, 403);
  assert.equal((await request('/permissions', editor, 'PUT', { email: 'admin@example.com', role: 'admin', permissions })).status, 403);
  assert.equal((await request('/auth/me', editor)).status, 200);
  assert.equal(Object.keys(PAGE_LABELS).length > 5, true);
});
