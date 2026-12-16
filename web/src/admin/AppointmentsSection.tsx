import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '../api/endpoints';
import { formatPrice } from '../api/client';
import type { Appointment, AppointmentStatus, Master, Service } from '../api/types';
import { ErrorBox, Loading, StatusBadge, STATUS_LABELS } from '../components/ui';

const STATUSES = Object.keys(STATUS_LABELS) as AppointmentStatus[];

function todayParam(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

export function AppointmentsSection() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [masters, setMasters] = useState<Master[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [filters, setFilters] = useState({
    from: todayParam(-7),
    to: todayParam(30),
    masterId: '',
    status: '' as AppointmentStatus | '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [appointmentsRes, mastersRes, servicesRes] = await Promise.all([
        adminApi.appointments({
          from: new Date(`${filters.from}T00:00:00`).toISOString(),
          to: new Date(`${filters.to}T23:59:59`).toISOString(),
          masterId: filters.masterId ? Number(filters.masterId) : undefined,
          status: filters.status || undefined,
        }),
        adminApi.masters(),
        adminApi.services(),
      ]);
      setAppointments(appointmentsRes.appointments);
      setMasters(mastersRes.masters);
      setServices(servicesRes.services);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить записи');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  async function changeStatus(appointment: Appointment, status: AppointmentStatus): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await adminApi.updateAppointment(appointment.id, { status });
      await load();
      setNotice(`Статус изменён: ${STATUS_LABELS[status]}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось изменить статус');
    }
  }

  async function reschedule(appointment: Appointment): Promise<void> {
    const value = window.prompt(
      'Новое время в формате ГГГГ-ММ-ДД ЧЧ:ММ',
      new Date(appointment.startsAt).toISOString().slice(0, 16).replace('T', ' '),
    );
    if (!value) return;

    const parsed = new Date(value.replace(' ', 'T'));
    if (Number.isNaN(parsed.getTime())) {
      setError('Не удалось разобрать дату');
      return;
    }

    setError(null);
    setNotice(null);
    try {
      await adminApi.updateAppointment(appointment.id, { startsAt: parsed.toISOString() });
      await load();
      setNotice('Запись перенесена');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось перенести запись');
    }
  }

  const grouped = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const appointment of appointments) {
      const key = new Date(appointment.startsAt).toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
      const list = map.get(key) ?? [];
      list.push(appointment);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [appointments]);

  return (
    <>
      <ErrorBox message={error} />
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="filters">
        <div>
          <label htmlFor="filter-from">С</label>
          <input
            id="filter-from"
            type="date"
            value={filters.from}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="filter-to">По</label>
          <input
            id="filter-to"
            type="date"
            value={filters.to}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="filter-master">Мастер</label>
          <select
            id="filter-master"
            value={filters.masterId}
            onChange={(e) => setFilters({ ...filters, masterId: e.target.value })}
          >
            <option value="">Все</option>
            {masters.map((master) => (
              <option key={master.id} value={master.id}>
                {master.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-status">Статус</label>
          <select
            id="filter-status"
            value={filters.status}
            onChange={(e) =>
              setFilters({ ...filters, status: e.target.value as AppointmentStatus | '' })
            }
          >
            <option value="">Все</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <AdminAppointmentForm masters={masters} services={services} onCreated={load} onError={setError} />

      {loading && <Loading />}

      {!loading && appointments.length === 0 && <p className="muted">Записей нет</p>}

      {!loading &&
        grouped.map(([date, list]) => (
          <div className="card" key={date}>
            <h3>{date}</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>Время</th>
                  <th>Клиент</th>
                  <th>Услуга</th>
                  <th>Мастер</th>
                  <th>Статус</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((appointment) => (
                  <tr key={appointment.id}>
                    <td>
                      {new Date(appointment.startsAt).toLocaleTimeString('ru-RU', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td>
                      <div>{appointment.user?.name ?? 'Гость'}</div>
                      <div className="option-meta">
                        {appointment.user?.phone ?? '—'}
                        {appointment.petName ? ` · ${appointment.petName}` : ''}
                      </div>
                    </td>
                    <td>
                      <div>{appointment.service.name}</div>
                      <div className="option-meta">{formatPrice(appointment.service.priceCents)}</div>
                    </td>
                    <td>{appointment.master.name}</td>
                    <td>
                      <StatusBadge status={appointment.status} />
                    </td>
                    <td>
                      <div className="inline-actions">
                        <select
                          aria-label="Сменить статус"
                          value={appointment.status}
                          onChange={(e) =>
                            void changeStatus(appointment, e.target.value as AppointmentStatus)
                          }
                          style={{ width: 150 }}
                        >
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {STATUS_LABELS[status]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void reschedule(appointment)}
                        >
                          Перенести
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </>
  );
}

function AdminAppointmentForm({
  masters,
  services,
  onCreated,
  onError,
}: {
  masters: Master[];
  services: Service[];
  onCreated: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    masterId: '',
    serviceId: '',
    startsAt: '',
    name: '',
    phone: '',
    email: '',
    petName: '',
  });
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    onError(null);
    setSaving(true);
    try {
      await adminApi.createAppointment({
        masterId: Number(form.masterId),
        serviceId: Number(form.serviceId),
        startsAt: new Date(form.startsAt).toISOString(),
        name: form.name.trim() || undefined,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        petName: form.petName.trim() || undefined,
      });
      setForm({ masterId: '', serviceId: '', startsAt: '', name: '', phone: '', email: '', petName: '' });
      setOpen(false);
      await onCreated();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось создать запись');
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <div className="inline-actions" style={{ marginBottom: 14 }}>
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
          Создать запись по телефону
        </button>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Новая запись</h2>
      <form onSubmit={(e) => void submit(e)}>
        <div className="form-row">
          <div className="field">
            <label htmlFor="admin-master">Мастер</label>
            <select
              id="admin-master"
              required
              value={form.masterId}
              onChange={(e) => setForm({ ...form, masterId: e.target.value })}
            >
              <option value="">Выберите</option>
              {masters.map((master) => (
                <option key={master.id} value={master.id}>
                  {master.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="admin-service">Услуга</label>
            <select
              id="admin-service"
              required
              value={form.serviceId}
              onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
            >
              <option value="">Выберите</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="admin-starts">Начало</label>
            <input
              id="admin-starts"
              type="datetime-local"
              required
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="admin-name">Имя клиента</label>
            <input
              id="admin-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-phone">Телефон</label>
            <input
              id="admin-phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-pet">Питомец</label>
            <input
              id="admin-pet"
              value={form.petName}
              onChange={(e) => setForm({ ...form, petName: e.target.value })}
            />
          </div>
        </div>

        <div className="inline-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Создаём…' : 'Создать'}
          </button>
        </div>
      </form>
    </div>
  );
}