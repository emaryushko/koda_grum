import { useState } from 'react';
import { meApi } from '../api/endpoints';
import type { User } from '../api/types';
import { ErrorBox } from '../components/ui';

export function ProfileSection({ user, onSaved }: { user: User; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({ name: user.name, email: user.email, phone: user.phone });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await meApi.updateMe({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      });
      setSaved(true);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить профиль');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 460 }}>
      <h2>Профиль</h2>

      <ErrorBox message={error} />
      {saved && <div className="alert alert-success">Профиль сохранён</div>}

      <form onSubmit={(e) => void submit(e)}>
        <div className="field">
          <label htmlFor="profile-name">Имя</label>
          <input
            id="profile-name"
            required
            minLength={2}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="profile-email">Email</label>
          <input
            id="profile-email"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="profile-phone">Телефон</label>
          <input
            id="profile-phone"
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        <p className="muted" style={{ marginBottom: 12 }}>
          Роль: {user.role === 'ADMIN' ? 'администратор' : 'клиент'}
        </p>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Сохраняем…' : 'Сохранить'}
        </button>
      </form>
    </div>
  );
}