export const VN_PHONE_REGEX = /^(0|\+84)[35789][0-9]{8}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeVnPhone(raw: string): string {
  const cleaned = raw.replace(/[\s.-]/g, '').trim();
  if (cleaned.startsWith('+84')) {
    return `0${cleaned.slice(3)}`;
  }
  return cleaned;
}

export function isValidVnPhone(raw: string): boolean {
  return VN_PHONE_REGEX.test(raw.replace(/[\s.-]/g, '').trim());
}

export function isValidEmail(raw: string): boolean {
  return EMAIL_REGEX.test(raw.trim());
}

export function formatVnd(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '0 ₫';
  return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
}

export function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getHomeRouteForRole(role?: string | null): string {
  if (role === 'CUSTOMER') return '/portal/orders';
  if (role === 'ADMIN' || role === 'DISPATCHER') return '/dashboard';
  return '/';
}

export function isSafePortalRedirect(path: string | null | undefined): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.startsWith('/portal')) return trimmed;
  return null;
}
