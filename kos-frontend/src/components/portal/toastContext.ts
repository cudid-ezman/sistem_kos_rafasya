import { createContext, useContext } from 'react';

export interface ToastAksi {
  label: string;
  onClick: () => void;
}

export interface ToastApi {
  success: (message: string) => void;
  error: (message: string, aksi?: ToastAksi) => void;
}

export const ToastContext = createContext<ToastApi>({ success: () => {}, error: () => {} });

export const useToast = () => useContext(ToastContext);
