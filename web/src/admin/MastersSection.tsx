import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../api/endpoints';
import { minutesToTime, WEEKDAY_NAMES } from '../api/client';
import type { Master, Service, WorkingHours } from '../api/types';
import { ErrorBox, Loading } from '../components/ui';

type Interval = { startMin: number; endMin: number };
type Grid = Record<number, Interval[]>;

function emptyGrid(): Grid {
  return { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
}

function gridFromHours(hours: WorkingHours[]): Grid {
  const grid = emptyGrid();
  for (const hour of hours) {
    grid[hour.weekday]?.push({ startMin: hour.startMin, endMin: hour.endMin });
  }
  for (const key of Object.keys(grid)) {
    const list = grid[Number(key)];
    if (list) list.sort((a, b) => a.startMin - b.startMin);
  }
  return grid;
}

function gridToArray(grid: Grid): Omit<WorkingHours, 'id' | 'masterId'>[] {
  const result: Omit<WorkingHours, 'id' | 'masterId'>[] = [];
  for (const key of Object.keys(grid)) {
    const weekday = Number(key);
    for (const interval of grid[weekday] ?? []) {
      result.push({ weekday, startMin: interval.startMin, endMin: interval.endMin });
    }
  }
  return result;
}

export function MastersSection() {
  const [masters, setMasters] = useState<Master[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mastersRes, servicesRes] = await Promise.all([adminApi.masters(), adminApi.services()]);
      setMasters(mastersRes.masters);
      setServices(servicesRes.services);
      setSelectedId((current) => current ?? mastersRes.masters[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить мастеров');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = masters.find((m) => m.id === selectedId) ?? null;

  async function createMaster(): Promise<void> {
    const name = window.prompt('Имя мастера');
    if (!name?.trim()) return;
    setError(null);
    try {
      await adminApi.createMaster({ name: name.trim() });
      await load();
      setNotice('Мастер создан. Задайте ему рабочие часы.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать мастера');
    }
  }

  async function toggleActive(master: Master): Promise<void> {
    setError(null);
    try {
      await adminApi.updateMaster(master.id, { isActive: !master.isActive });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось изменить мастера');
    }
  }

  async function removeMaster(master: Master): Promise<void> {
    if (!window.confirm(`Удалить мастера ${master.name}?`)) return;
    setError(null);
    setNotice(null);
    try {
      // Deleting a master with appointments deactivates him instead.
      const result = await adminApi.deleteMaster(master.id);
      setSelectedId(null);
      await load();
      setNotice(result?.message ?? 'Мастер удалён');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить мастера');
    }
  }

  async function toggleService(master: Master, serviceId: number): Promise<void> {
    const current = (master.services ?? []).map((ms) => ms.service.id);
    const next = current.includes(serviceId)
      ? current.filter((id) => id !== serviceId)
      : [...current, serviceId];

    setError(null);
    try {
      await adminApi.updateMaster(master.id, { serviceIds: next });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось изменить услуги мастера');
    }
  }

  if (loading) return <Loading />;

  return (
    <>
      <ErrorBox message={error} />
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="inline-actions" style={{ marginBottom: 14 }}>
        <button type="button" className="btn btn-primary" onClick={() => void createMaster()}>
          Добавить мастера
        </button>
      </div>

      {masters.length === 0 && <p className="muted">Мастеров нет</p>}

      {masters.length > 0 && (
        <div className="filters">
          <div>
            <label htmlFor="master-select">Мастер</label>
            <select
              id="master-select"
              value={selectedId ?? ''}
              onChange={(e) => setSelectedId(Number(e.target.value) || null)}
            >
              {masters.map((master) => (
                <option key={master.id} value={master.id}>
                  {master.name}
                  {master.isActive ? '' : ' (неактивен)'}
                </option>
              ))}
            </select>
          </div>
          {selected && (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => void toggleActive(selected)}>
                {selected.isActive ? 'Деактивировать' : 'Активировать'}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void removeMaster(selected)}>
                Удалить
              </button>
            </>
          )}
        </div>
      )}

      {selected && (
        <>
          <div className="card">
            <h2>Услуги мастера</h2>
            <div className="option-grid">
              {services.map((service) => {
                const assigned = (selected.services ?? []).some((ms) => ms.service.id === service.id);
                return (
                  <button
                    key={service.id}
                    type="button"
                    className={`option ${assigned ? 'selected' : ''}`}
                    onClick={() => void toggleService(selected, service.id)}
                  >
                    <div className="option-title">{service.name}</div>
                    <div className="option-meta">{service.durationMin} мин</div>
                  </button>
                );
              })}
            </div>
          </div>

          <WorkingHoursEditor
            key={selected.id}
            master={selected}
            onSaved={load}
            onError={(message) => setError(message || null)}
          />
        </>
      )}
    </>
  );
}

function WorkingHoursEditor({
  master,
  onSaved,
  onError,
}: {
  master: Master;
  onSaved: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const [grid, setGrid] = useState<Grid>(() => gridFromHours(master.hours ?? []));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function updateInterval(weekday: number, index: number, patch: Partial<Interval>): void {
    setGrid((prev) => {
      const list = [...(prev[weekday] ?? [])];
      const current = list[index];
      if (!current) return prev;
      list[index] = { ...current, ...patch };
      return { ...prev, [weekday]: list };
    });
    setSaved(false);
  }

  function addInterval(weekday: number): void {
    setGrid((prev) => ({
      ...prev,
      [weekday]: [...(prev[weekday] ?? []), { startMin: 600, endMin: 720 }],
    }));
    setSaved(false);
  }

  function removeInterval(weekday: number, index: number): void {
    setGrid((prev) => ({
      ...prev,
      [weekday]: (prev[weekday] ?? []).filter((_, i) => i !== index),
    }));
    setSaved(false);
  }

  function fromInputValue(value: string): number {
    const [h, m] = value.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  async function save(): Promise<void> {
    setSaving(true);
    onError(null);
    try {
      await adminApi.saveHours(master.id, gridToArray(grid));
      setSaved(true);
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось сохранить рабочие часы');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Рабочие часы — {master.name}</h2>
      <p className="muted">
        Несколько интервалов в дне задают перерывы. Пустой день — выходной.
      </p>

      {saved && <div className="alert alert-success">Рабочие часы сохранены</div>}

      <div className="hours-grid">
        {[1, 2, 3, 4, 5, 6, 0].map((weekday) => {
          const intervals = grid[weekday] ?? [];
          return (
            <div key={weekday} style={{ marginBottom: 10 }}>
              <strong>{WEEKDAY_NAMES[weekday]}</strong>
              {intervals.length === 0 && <span className="muted"> — выходной</span>}
              {intervals.map((interval, index) => (
                <div className="hours-row" key={`${weekday}-${index}`}>
                  <span />
                  <input
                    type="time"
                    aria-label={`Начало ${WEEKDAY_NAMES[weekday]} интервал ${index + 1}`}
                    value={minutesToTime(interval.startMin)}
                    onChange={(e) =>
                      updateInterval(weekday, index, { startMin: fromInputValue(e.target.value) })
                    }
                  />
                  <input
                    type="time"
                    aria-label={`Конец ${WEEKDAY_NAMES[weekday]} интервал ${index + 1}`}
                    value={minutesToTime(interval.endMin)}
                    onChange={(e) =>
                      updateInterval(weekday, index, { endMin: fromInputValue(e.target.value) })
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => removeInterval(weekday, index)}
                  >
                    Убрать
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ marginTop: 4 }}
                onClick={() => addInterval(weekday)}
              >
                + интервал
              </button>
            </div>
          );
        })}
      </div>

      <div className="inline-actions" style={{ marginTop: 10 }}>
        <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>
          {saving ? 'Сохраняем…' : 'Сохранить часы'}
        </button>
      </div>
    </div>
  );
}