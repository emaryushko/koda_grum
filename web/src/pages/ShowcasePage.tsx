import { useEffect, useMemo, useState } from 'react';
import { publicApi } from '../api/endpoints';
import { formatDuration, formatPrice, WEEKDAY_NAMES } from '../api/client';
import type { Appointment, PublicMaster, PublicService, Slot } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { ErrorBox, Loading } from '../components/ui';

type Step = 'service' | 'master' | 'date' | 'slot' | 'form' | 'done';

const STEPS: { key: Step; label: string }[] = [
  { key: 'service', label: 'Услуга' },
  { key: 'master', label: 'Мастер' },
  { key: 'date', label: 'Дата' },
  { key: 'slot', label: 'Время' },
  { key: 'form', label: 'Контакты' },
  { key: 'done', label: 'Готово' },
];

export function ShowcasePage() {
  const { user } = useAuth();

  const [step, setStep] = useState<Step>('service');
  const [services, setServices] = useState<PublicService[]>([]);
  const [masters, setMasters] = useState<PublicMaster[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [service, setService] = useState<PublicService | null>(null);
  const [master, setMaster] = useState<PublicMaster | null>(null);
  const [days, setDays] = useState<{ date: string; weekday: number }[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slot, setSlot] = useState<Slot | null>(null);

  const [form, setForm] = useState({
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    email: user?.email ?? '',
    petName: '',
    petBreed: '',
    comment: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [appointment, setAppointment] = useState<Appointment | null>(null);

  useEffect(() => {
    Promise.all([publicApi.services(), publicApi.masters()])
      .then(([servicesRes, mastersRes]) => {
        setServices(servicesRes.services);
        setMasters(mastersRes.masters);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      name: prev.name || user.name,
      phone: prev.phone || user.phone,
      email: prev.email || user.email,
    }));
  }, [user]);

  const eligibleMasters = useMemo(
    () => (service ? masters.filter((m) => m.services.some((s) => s.id === service.id)) : []),
    [masters, service],
  );

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  function chooseService(next: PublicService): void {
    setService(next);
    setMaster(null);
    setDate(null);
    setSlot(null);
    setStep('master');
  }

  async function chooseMaster(next: PublicMaster): Promise<void> {
    setMaster(next);
    setDate(null);
    setSlot(null);
    setError(null);
    try {
      const res = await publicApi.days(next.id);
      setDays(res.days);
      setStep('date');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить рабочие дни');
    }
  }

  async function chooseDate(nextDate: string): Promise<void> {
    if (!master || !service) return;
    setDate(nextDate);
    setSlot(null);
    setError(null);
    setSlotsLoading(true);
    try {
      const res = await publicApi.slots(master.id, service.id, nextDate);
      setSlots(res.slots);
      setStep('slot');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить свободное время');
    } finally {
      setSlotsLoading(false);
    }
  }

  function chooseSlot(next: Slot): void {
    setSlot(next);
    setStep('form');
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!master || !service || !slot) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await publicApi.book({
        masterId: master.id,
        serviceId: service.id,
        startsAt: slot.startsAt,
        name: form.name,
        phone: form.phone,
        email: form.email,
        petName: form.petName,
        petBreed: form.petBreed || undefined,
        comment: form.comment || undefined,
      });
      setAppointment(res.appointment);
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать запись');
    } finally {
      setSubmitting(false);
    }
  }

  function reset(): void {
    setStep('service');
    setService(null);
    setMaster(null);
    setDate(null);
    setSlot(null);
    setSlots([]);
    setAppointment(null);
    setError(null);
    setForm((prev) => ({ ...prev, petName: '', petBreed: '', comment: '' }));
  }

  if (loading) return <Loading />;

  return (
    <div>
      <div className="page-header">
        <h1>Запись на груминг</h1>
        <p className="muted">Выберите услугу, мастера и удобное время</p>
      </div>

      <div className="steps">
        {STEPS.map((s, index) => (
          <span
            key={s.key}
            className={`step ${s.key === step ? 'active' : ''} ${index < stepIndex ? 'done' : ''}`}
          >
            {index + 1}. {s.label}
          </span>
        ))}
      </div>

      <ErrorBox message={error} />

      {step === 'service' && (
        <>
          {services.length === 0 && <p className="muted">Услуги пока не заданы</p>}
          <div className="option-grid">
            {services.map((item) => (
              <button key={item.id} type="button" className="option" onClick={() => chooseService(item)}>
                <div className="option-title">{item.name}</div>
                <div className="option-meta">
                  {formatPrice(item.priceCents)} · {formatDuration(item.durationMin)}
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'master' && service && (
        <>
          <p className="muted">Услуга: {service.name}</p>
          {eligibleMasters.length === 0 && <p className="muted">Нет мастеров, которые оказывают эту услугу</p>}
          <div className="option-grid">
            {eligibleMasters.map((item) => (
              <button
                key={item.id}
                type="button"
                className="option"
                onClick={() => void chooseMaster(item)}
              >
                <div className="option-title">{item.name}</div>
                <div className="option-meta">{item.bio ?? 'Мастер груминга'}</div>
              </button>
            ))}
          </div>
          <div className="inline-actions" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setStep('service')}>
              ← Назад
            </button>
          </div>
        </>
      )}

      {step === 'date' && master && (
        <>
          <p className="muted">Мастер: {master.name}</p>
          {days.length === 0 && <p className="muted">У мастера нет рабочих дней в ближайший месяц</p>}
          <div className="day-list">
            {days.map((day) => (
              <button
                key={day.date}
                type="button"
                className="slot"
                onClick={() => void chooseDate(day.date)}
              >
                {WEEKDAY_NAMES[day.weekday]},{' '}
                {new Date(`${day.date}T00:00:00`).toLocaleDateString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                })}
              </button>
            ))}
          </div>
          <div className="inline-actions" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setStep('master')}>
              ← Назад
            </button>
          </div>
        </>
      )}

      {step === 'slot' && (
        <>
          <p className="muted">
            {master?.name} · {date}
          </p>
          {slotsLoading && <Loading>Загрузка свободного времени…</Loading>}
          {!slotsLoading && slots.length === 0 && <p className="muted">На эту дату нет свободных слотов</p>}
          <div className="slot-grid">
            {slots.map((item) => (
              <button key={item.startsAt} type="button" className="slot" onClick={() => chooseSlot(item)}>
                {item.start}
              </button>
            ))}
          </div>
          <div className="inline-actions" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setStep('date')}>
              ← Назад
            </button>
          </div>
        </>
      )}

      {step === 'form' && service && master && slot && (
        <div className="card">
          <h2>Ваши данные</h2>
          <dl className="summary">
            <dt>Услуга</dt>
            <dd>
              {service.name} · {formatPrice(service.priceCents)} · {formatDuration(service.durationMin)}
            </dd>
            <dt>Мастер</dt>
            <dd>{master.name}</dd>
            <dt>Время</dt>
            <dd>
              {date}, {slot.start}–{slot.end}
            </dd>
          </dl>

          <form onSubmit={(e) => void submit(e)}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="name">Имя</label>
                <input
                  id="name"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="phone">Телефон</label>
                <input
                  id="phone"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="petName">Кличка питомца</label>
                <input
                  id="petName"
                  required
                  value={form.petName}
                  onChange={(e) => setForm({ ...form, petName: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="petBreed">Порода</label>
                <input
                  id="petBreed"
                  value={form.petBreed}
                  onChange={(e) => setForm({ ...form, petBreed: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="comment">Комментарий</label>
              <textarea
                id="comment"
                rows={3}
                value={form.comment}
                onChange={(e) => setForm({ ...form, comment: e.target.value })}
              />
            </div>

            <div className="inline-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setStep('slot')}>
                ← Назад
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Отправляем…' : 'Записаться'}
              </button>
            </div>
          </form>
        </div>
      )}

      {step === 'done' && appointment && (
        <div className="card">
          <h2>Запись создана</h2>
          <div className="alert alert-success">
            Ждём вас{' '}
            {new Date(appointment.startsAt).toLocaleString('ru-RU', {
              day: '2-digit',
              month: 'long',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
          <dl className="summary">
            <dt>Услуга</dt>
            <dd>{appointment.service.name}</dd>
            <dt>Мастер</dt>
            <dd>{appointment.master.name}</dd>
            <dt>Питомец</dt>
            <dd>{appointment.petName ?? '—'}</dd>
            <dt>Статус</dt>
            <dd>{appointment.status === 'PENDING' ? 'Ожидает подтверждения' : appointment.status}</dd>
          </dl>
          <button type="button" className="btn btn-primary" onClick={reset}>
            Записаться ещё раз
          </button>
        </div>
      )}
    </div>
  );
}