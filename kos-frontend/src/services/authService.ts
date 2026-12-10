import axios from "axios";
import api from "./api";

export interface AkunStaffItem {
  id: number;
  username: string;
  no_wa: string;
  nama_lengkap: string;
  role: "pemilik" | "pengurus";
  date_joined: string;
}

export interface KelolaAkunResponse {
  target_role: "pemilik" | "pengurus";
  akun: AkunStaffItem[];
}

export const gantiPassword = (password_lama: string, password_baru: string) =>
  api.post("/ganti-password/", { password_lama, password_baru });

export const getAkunStaff = () => api.get<KelolaAkunResponse>("/kelola-akun/");

export const createAkunStaff = (payload: {
  nama_lengkap: string;
  no_wa: string;
  password: string;
}) => api.post<AkunStaffItem>("/kelola-akun/", payload);

export const updateAkunStaff = (
  userId: number,
  payload: {
    nama_lengkap: string;
    no_wa: string;
    password?: string;
  },
) => {
  if (!Number.isInteger(userId) || userId <= 0) {
    return Promise.reject(new Error("ID akun tidak valid."));
  }
  return api.patch<AkunStaffItem>(`/kelola-akun/${userId}/`, payload);
};

export const deleteAkunStaff = (userId: number) => {
  if (!Number.isInteger(userId) || userId <= 0) {
    return Promise.reject(new Error("ID akun tidak valid."));
  }
  return api.delete(`/kelola-akun/${userId}/`);
};

export const requestPasswordReset = (no_wa: string) =>
  api.post("/password-reset/", { no_wa });

export const verifyPasswordResetOtp = (no_wa: string, otp: string) =>
  api.post("/password-reset/verify-otp/", { no_wa, otp });

export const confirmPasswordReset = (
  no_wa: string,
  otp: string,
  password: string,
) => api.post("/password-reset/confirm/", { no_wa, otp, password });

/**
- Ambil pesan error dari respons Django REST Framework.
- Mendukung bentuk { detail }, { errors: [] }, dan { field: [pesan] }.
 */
export function extractMessages(err: unknown, fallback: string): string[] {
  if (!axios.isAxiosError(err)) return [fallback];
  if (!err.response)
    return ["Tidak dapat terhubung. Periksa koneksi internetmu lalu coba lagi."];

  const data = err.response.data;
  if (!data || typeof data !== "object") return [fallback];

  const out: string[] = [];
  const collect = (v: unknown, depth = 0) => {
    if (depth > 4) return;
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach((item) => collect(item, depth + 1));
    else if (v && typeof v === "object") Object.values(v).forEach((val) => collect(val, depth + 1));
  };
  collect(data);
  return out.length ? out : [fallback];
}
