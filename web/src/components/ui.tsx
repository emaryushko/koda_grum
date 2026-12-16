import type { AppointmentStatus } from '../api/types';

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDING: 'Ожидает',
  CONFIRMED: 'Подтверждена',
  CANCELLED: 'Отменена',
  COMPLETED: 'Завершена',
  NO_SHOW: 'Не пришёл',
};

export const STATUS_CLASS: Record<AppointmentStatus, string> = {
  PENDING: 'badge badge-pending',
  CONFIRMED: 'badge badge-confirmed',
  CANCELLED: 'badge badge-cancelled',
  COMPLETED: 'badge badge-completed',
  NO_SHOW: 'badge badge-noshow',
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return <span className={STATUS_CLASS[status]}>{STATUS_LABELS[status]}</span>;
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return <div className="alert alert-error">{message}</div>;
}

export function Loading({ children = 'Загрузка…' }: { children?: React.ReactNode }) {
  return <p className="muted">{children}</p>;
}