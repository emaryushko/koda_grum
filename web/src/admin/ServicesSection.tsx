import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../api/endpoints';
import { formatDuration, formatPrice } from '../api/client';
import type { Service } from '../api/types';
import { ErrorBox, Loading } from '../components/ui';

type FormState = { name: string; description: string; priceRubles: string; durationMin: string };

const EMPTY_FORM: FormState = { name: '', description: '', priceRubles: '', durationMin: '' };

export function ServicesSection() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.services();
      setServices(res.services);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить услуги');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function startEdit(service: Service): void {
    setEditingId(service.id);
    setForm({
      name: service.name,
      description: service.description ?? '',
      priceRubles: String(service.priceCents / 100),
      durationMin: String(service.durationMin),
    });
  }

  function resetForm(): void {
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      priceCents: Math.round(Number(form.priceRubles) * 100),
      durationMin: Number(form.durationMin),
    };

    try {
      if (editingId) await adminApi.updateService(editingId, payload);
      else await adminApi.createService(payload);
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить услугу');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(service: Service): Promise<void> {
    setError(null);
    try {
      await adminApi.updateService(service.id, { isActive: !service.isActive });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось изменить услугу');
    }
  }

  async function remove(service: Service): Promise<void> {
    if (!window.confirm(`Удалить услугу «${service.name}»?`)) return;
    setError(null);
    try {
      await adminApi.deleteService(service.id);
      if (editingId === service.id) resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить услугу');
    }
  }

  if (loading) return <Loading />;

  return (
    <>
      <ErrorBox message={error} />

      <table className="table">
        <thead>
          <tr>
            <th>Название</th>
            <th>Цена</th>
            <th>Длительность</th>
            <th>Активна</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {services.map((service) => (
            <tr key={service.id}>
              <td>
                <div className="option-title">{service.name}</div>
                {service.description && <div className="option-meta">{service.description}</div>}
              </td>
              <td>{formatPrice(service.priceCents)}</td>
              <td>{formatDuration(service.durationMin)}</td>
              <td>{service.isActive ? 'Да' : 'Нет'}</td>
              <td>
                <div className="inline-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(service)}>
                    Изменить
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggleActive(service)}>
                    {service.isActive ? 'Скрыть' : 'Показать'}
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => void remove(service)}>
                    Удалить
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {services.length === 0 && <p className="muted">Услуг нет</p>}

      <div className="card" style={{ marginTop: 18 }}>
        <h2>{editingId ? 'Изменить услугу' : 'Новая услуга'}</h2>
        <form onSubmit={(e) => void submit(e)}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="service-name">Название</label>
              <input
                id="service-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="service-price">Цена, ₽</label>
              <input
                id="service-price"
                type="number"
                required
                min={1}
                value={form.priceRubles}
                onChange={(e) => setForm({ ...form, priceRubles: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="service-duration">Длительность, мин</label>
              <input
                id="service-duration"
                type="number"
                required
                min={5}
                step={5}
                value={form.durationMin}
                onChange={(e) => setForm({ ...form, durationMin: e.target.value })}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="service-description">Описание</label>
            <textarea
              id="service-description"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="inline-actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Сохраняем…' : editingId ? 'Сохранить' : 'Добавить'}
            </button>
            {editingId && (
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Отменить
              </button>
            )}
          </div>
        </form>
      </div>
    </>
  );
}