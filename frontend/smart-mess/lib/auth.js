const K = { token: 'sm_token', user: 'sm_user', messes: 'sm_messes', mess: 'sm_mess' };

const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

const read = (k) => {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// Shell ei duto diye login-er bodol dhore
export function subscribeAuth(cb) {
  listeners.add(cb);
  window.addEventListener('storage', cb); // onno tab-e login/logout hole
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', cb);
  };
}
export const authSnapshot = () =>
  [K.token, K.user, K.mess].map((k) => localStorage.getItem(k) || '').join('|');

export const getToken = () => read(K.token);
export const getUser = () => read(K.user);
export const getMesses = () => read(K.messes) || [];
export const getMess = () => read(K.mess);

export function saveLogin({ token, user, messes }) {
  write(K.token, token);
  write(K.user, user);
  write(K.messes, messes || []);
  localStorage.removeItem(K.mess);
  emit();
}
export const saveMesses = (m) => write(K.messes, m);
export function saveMess({ token, tenant, role }) {
  write(K.token, token);
  write(K.mess, { id: tenant.id, name: tenant.name, role });
  emit();
}
export function clearAuth() {
  Object.values(K).forEach((k) => localStorage.removeItem(k));
  emit();
}