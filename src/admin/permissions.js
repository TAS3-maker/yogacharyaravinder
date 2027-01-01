import { CMS_PAGES } from '../data/cms.js';

export const PAGE_LABELS = {
  posts: 'Blog Posts', categories: 'Categories',
  ...Object.fromEntries(Object.entries(CMS_PAGES).map(([key, p]) => ['landing:' + key, p.label])),
  razorpay: 'Razorpay settings', referrals: 'Referral winners', users: 'Users', permissions: 'Permissions',
};
export const EDITOR_DEFAULTS = { posts: 1, categories: 1 };
export function pagePermissions(role, stored) {
  if (role === 'admin') return Object.fromEntries(Object.keys(PAGE_LABELS).map((key) => [key, 1]));
  if (role !== 'editor') return {};
  const source = stored == null ? EDITOR_DEFAULTS : stored;
  return Object.fromEntries(Object.keys(PAGE_LABELS).map((key) => [key, source[key] === 1 ? 1 : 0]));
}
export function canAccess(user, key) {
  if (!user) return false;
  const permissions = pagePermissions(user.role, user.permissions);
  if (key === 'landing-index') return Object.keys(permissions).some((k) => k.startsWith('landing:') && permissions[k] === 1);
  return permissions[key] === 1;
}

export function canVisitAdminPath(user, path) {
  if (!user) return false;
  if (path === '/account') return true;
  if (path === '/' || /^\/posts\/[^/]+$/.test(path)) return canAccess(user, 'posts');
  if (path === '/categories') return canAccess(user, 'categories');
  if (path === '/landing') return canAccess(user, 'landing-index');
  if (['/razorpay-settings', '/razorpay-keywords', '/landing/_payments'].includes(path)) return canAccess(user, 'razorpay');
  if (path.startsWith('/landing/')) return canAccess(user, 'landing:' + path.slice(9));
  const key = { '/referrals': 'referrals', '/users': 'users', '/permissions': 'permissions' }[path];
  return !!key && canAccess(user, key);
}
