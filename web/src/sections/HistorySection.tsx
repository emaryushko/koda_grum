import { useMemo, useState } from 'react';
import { meApi } from '../api/endpoints';
import { formatDateTime, formatPrice } from '../api/client';
import type { Appointment, AppointmentStatus, Slot } from '../api/types';
import { ErrorBox, StatusBadge, STATUS_LABELS } from '../components/ui';

type Props = {
  appointments: Appointment[];
  statuses: AppointmentStatus[];
  onCancel: (id: number) => void;
  onReschedule: (id: number, startsAt: string) => void;
};

export function HistorySection({ appointments, statuses, onCancel, onReschedule }: Props) {
  const [filter, setFilter] = useState<AppointmentStatus | 'ALL'>('ALL');
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null);

  const visible = useMemo(
    () =>
      appointments
        .filter((a) => filter === 'ALL' || a.status === filter)
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    [appointments, filter],
  );

  return (
    <>
      <div className="filters">
        <div>
          <label htmlFor="status-filter">Статус</label>
          <select
            id="status-filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value as AppointmentStatus | 'ALL')}
          >
            <option value="ALL">Все</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visible.length === 0 && <p className="muted">Записей нет</p>}

      <ul className="list-plain">
        {visible.map((appointment) => (
          <AppointmentRow
            key={appointment.id}
            appointment={appointment}
            onCancel={onCancel}
            onRescheduleClick={() => setRescheduling(appointment)}
          />
        ))}
      </ul>

      {rescheduling && (
        <RescheduleDialog
          appointment={rescheduling}
          onClose={() => setRescheduling(null)}
          onReschedule={onReschedule}
        />
      )}
    </>
  );
}

function canManage(appointment: Appointment): boolean {
  return (
    appointment.status !== 'CANCELLED' &&
    appointment.status !== 'COMPLETED' &&
    new Date(appointment.startsAt).getTime() > Date.now()
  );
}

function AppointmentRow({
  appointment,
  onCancel,
  onRescheduleClick,
}: {
  appointment: Appointment;
  onCancel: (id: number) => void;
  onRescheduleClick: () => void;
}) {
  const manageable = canManage(appointment);

  return (
    <li>
      <div>
        <div className="option-title">
          {appointment.service.name} · {formatPrice(appointment.service.priceCents)}
        </div>
        <div className="option-meta">
          {formatDateTime(appointment.startsAt)} · {appointment.master.name}
          {appointment.petName ? ` · ${appointment.petName}` : ''}
        </div>
        {appointment.comment && <div className="option-meta">{appointment.comment}</div>}
      </div>

      <div className="inline-actions">
        <StatusBadge status={appointment.status} />
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={!manageable}
          onClick={onRescheduleClick}
        >
          Перенести
        </button>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={!manageable}
          onClick={() => onCancel(appointment.id)}
        >
          Отменить
        </button>
      </div>
    </li>
  );
}

function RescheduleDialog({
  appointment,
  onClose,
  onReschedule,
}: {
  appointment: Appointment;
  onClose: () => void;
  onReschedule: (id: number, startsAt: string) => void;
}) {
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selected, setSelected] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadSlots(): Promise<void> {
    if (!date) return;
    setLoading(true);
    setError(null);
    setSelected(null);
    try {
      const res = await meApi.rescheduleSlots(appointment.id, appointment.service.id, date);
      setSlots(res.slots);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить слоты');
      setSlots([]);
    } finally {
      setLoading(false);
    }
  }

  function submit(): void {
    if (!selected) return;
    onReschedule(appointment.id, selected.startsAt);
    onClose();
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h2>Перенос записи</h2>
      <p className="muted">
        Сейчас: {formatDateTime(appointment.startsAt)} · {appointment.master.name}
      </p>

      <ErrorBox message={error} />

      <div className="filters">
        <div>
          <label htmlFor="reschedule-date">Новая дата</label>
          <input
            id="reschedule-date"
            type="date"
            value={date}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={!date || loading}
          onClick={() => void loadSlots()}
        >
          Показать слоты
        </button>
      </div>

      {loading && <p className="muted">Загрузка…</p>}
      {!loading && date && slots.length === 0 && <p className="muted">Свободных слотов нет</p>}

      {slots.length > 0 && (
        <div className="slot-grid">
          {slots.map((slot) => (
            <button
              key={slot.startsAt}
              type="button"
              className={`slot ${selected?.startsAt === slot.startsAt ? 'selected' : ''}`}
              onClick={() => setSelected(slot)}
            >
              {slot.start}
            </button>
          ))}
        </div>
      )}

      <div className="inline-actions" style={{ marginTop: 14 }}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Отмена
        </button>
        <button type="button" className="btn btn-primary" disabled={!selected} onClick={submit}>
          Перенести
        </button>
      </div>
    </div>
  );
}