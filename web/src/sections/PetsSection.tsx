import { useState } from 'react';
import { meApi } from '../api/endpoints';
import type { Pet } from '../api/types';
import { ErrorBox } from '../components/ui';

const CURRENT_YEAR = new Date().getFullYear();

export function PetsSection({ pets, onChanged }: { pets: Pet[]; onChanged: () => Promise<void> }) {
  const [form, setForm] = useState({ name: '', breed: '', birthYear: '' });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function resetForm(): void {
    setForm({ name: '', breed: '', birthYear: '' });
    setEditingId(null);
  }

  function startEdit(pet: Pet): void {
    setEditingId(pet.id);
    setForm({
      name: pet.name,
      breed: pet.breed ?? '',
      birthYear: pet.birthYear ? String(pet.birthYear) : '',
    });
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name: form.name.trim(),
      breed: form.breed.trim() || undefined,
      birthYear: form.birthYear ? Number(form.birthYear) : undefined,
    };

    try {
      if (editingId) await meApi.updatePet(editingId, payload);
      else await meApi.createPet(payload);
      resetForm();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить питомца');
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number): Promise<void> {
    setError(null);
    try {
      await meApi.deletePet(id);
      if (editingId === id) resetForm();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить питомца');
    }
  }

  return (
    <>
      <ErrorBox message={error} />

      {pets.length === 0 && <p className="muted">Питомцев пока нет</p>}

      {pets.length > 0 && (
        <ul className="list-plain" style={{ marginBottom: 18 }}>
          {pets.map((pet) => (
            <li key={pet.id}>
              <div>
                <div className="option-title">{pet.name}</div>
                <div className="option-meta">
                  {pet.breed ?? 'Порода не указана'}
                  {pet.birthYear ? ` · ${pet.birthYear} г.р.` : ''}
                  {pet.notes ? ` · ${pet.notes}` : ''}
                </div>
              </div>
              <div className="inline-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(pet)}>
                  Изменить
                </button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => void remove(pet.id)}>
                  Удалить
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="card">
        <h2>{editingId ? 'Изменить питомца' : 'Добавить питомца'}</h2>
        <form onSubmit={(e) => void submit(e)}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="pet-name">Кличка</label>
              <input
                id="pet-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="pet-breed">Порода</label>
              <input
                id="pet-breed"
                value={form.breed}
                onChange={(e) => setForm({ ...form, breed: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="pet-year">Год рождения</label>
              <input
                id="pet-year"
                type="number"
                min={1990}
                max={CURRENT_YEAR}
                value={form.birthYear}
                onChange={(e) => setForm({ ...form, birthYear: e.target.value })}
              />
            </div>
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