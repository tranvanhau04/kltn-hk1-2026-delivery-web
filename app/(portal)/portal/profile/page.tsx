'use client';

import React, { useEffect, useState } from 'react';
import {
  User as UserIcon,
  Phone,
  Mail,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/context/ToastContext';
import { fetchMyProfile, updateMyProfile, ApiError } from '@/lib/customerApi';
import { formatDateTimeVi, isValidEmail, isValidVnPhone } from '@/lib/validators';

export default function CustomerProfilePage() {
  const { updateCurrentUser } = useApp();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [createdAt, setCreatedAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const profile = await fetchMyProfile();
        if (!active) return;
        setFullName(profile.fullName || '');
        setPhone(profile.phone || '');
        setEmail(profile.email || '');
        setCreatedAt(profile.createdAt || null);
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không thể tải thông tin hồ sơ.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSuccessMsg(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Họ và tên không được để trống.');
      return;
    }
    if (!isValidVnPhone(trimmedPhone)) {
      setError('Số điện thoại Việt Nam không hợp lệ (10 số bắt đầu 03/05/07/08/09 hoặc +84).');
      return;
    }
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      setError('Email không đúng định dạng.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateMyProfile({
        fullName: trimmedName,
        phone: trimmedPhone,
        email: trimmedEmail ? trimmedEmail : null,
      });

      setFullName(updated.fullName);
      setPhone(updated.phone || '');
      setEmail(updated.email || '');

      updateCurrentUser({
        id: updated.sub || updated.id,
        fullName: updated.fullName,
        phone: updated.phone,
        email: updated.email ?? null,
        role: updated.role,
        status: updated.status || 'ACTIVE',
        createdAt: updated.createdAt || createdAt || new Date().toISOString(),
        updatedAt: updated.updatedAt,
      });

      setSuccessMsg('Đã cập nhật thông tin tài khoản thành công.');
      toast.success('Cập nhật hồ sơ thành công');
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Không thể cập nhật thông tin tài khoản. Vui lòng thử lại.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="card p-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
        <Loader2 size={18} className="animate-spin text-[#FA7070]" />
        Đang tải hồ sơ tài khoản...
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Hồ sơ tài khoản</h1>
        <p className="text-sm text-slate-500 mt-1">
          Quản lý thông tin liên hệ chính của tài khoản gửi hàng SmartExpress.
        </p>
      </div>

      <div className="card p-6 sm:p-8">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="profile-fullname" className="block text-sm font-medium text-slate-700 mb-1.5">
              Họ và tên / Tên Shop <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <UserIcon
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                id="profile-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                maxLength={100}
                className="input-base pl-10"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
              Số điện thoại <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Phone
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="input-base pl-10"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-email" className="block text-sm font-medium text-slate-700 mb-1.5">
              Email <span className="text-xs font-normal text-slate-400">(tùy chọn)</span>
            </label>
            <div className="relative">
              <Mail
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                id="profile-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="shop@example.com"
                maxLength={150}
                className="input-base pl-10"
              />
            </div>
          </div>

          {createdAt && (
            <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
              <Calendar size={14} />
              <span>Ngày tham gia: {formatDateTimeVi(createdAt)}</span>
            </div>
          )}

          {error && (
            <div
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2"
              role="alert"
            >
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-6 disabled:opacity-60"
              id="btn-save-profile"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Đang lưu...
                </>
              ) : (
                <>
                  <Save size={16} /> Lưu thay đổi
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
