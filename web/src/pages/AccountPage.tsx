import { useCallback, useEffect, useState } from 'react';
import { meApi } from '../api/endpoints';
import type { Appointment, AppointmentStatus, Pet } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { ErrorBox, Loading, STATUS_LABELS } from '../components/ui';
import { ProfileSection } from '../sections/ProfileSection';
import { PetsSection } from '../sections/PetsSection';
import { HistorySection } from '../sections/HistorySection';

type Tab = 'history' | 'pets' | 'profile';

export function AccountPage() {
  const { user, refresh } = useAuth();
  const [tab, setTab] = useState<Tab>('history');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [pets, setPets] = useState<Pet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [appointmentsRes, petsRes] = await Promise.all([meApi.appointments(), meApi.pets()]);
      setAppointments(appointmentsRes.appointments);
      setPets(petsRes.pets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить данные');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCancel(id: number): Promise<void> {
    setError(null);
    try {
      await meApi.cancel(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отменить запись');
    }
  }

  async function handleReschedule(id: number, startsAt: string): Promise<void> {
    setError(null);
    try {
      await meApi.reschedule(id, startsAt);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось перенести запись');
    }
  }

  if (loading) return <Loading />;

  return (
    <div>
      <div className="page-header">
        <h1>Личный кабинет</h1>
        <p className="muted">
          {user?.name} · {user?.email}
        </p>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab ${tab === 'history' ? 'active' : ''}`}
          onClick={() => setTab('history')}
        >
          Записи ({appointments.length})
        </button>
        <button
          type="button"
          className={`tab ${tab === 'pets' ? 'active' : ''}`}
          onClick={() => setTab('pets')}
        >
          Питомцы ({pets.length})
        </button>
        <button
          type="button"
          className={`tab ${tab === 'profile' ? 'active' : ''}`}
          onClick={() => setTab('profile')}
        >
          Профиль
        </button>
      </div>

      <ErrorBox message={error} />

      {tab === 'history' && (
        <HistorySection
          appointments={appointments}
          statuses={Object.keys(STATUS_LABELS) as AppointmentStatus[]}
          onCancel={(id) => void handleCancel(id)}
          onReschedule={(id, startsAt) => void handleReschedule(id, startsAt)}
        />
      )}

      {tab === 'pets' && <PetsSection pets={pets} onChanged={load} />}
      {tab === 'profile' && user && (
        <ProfileSection
          user={user}
          onSaved={async () => {
            await refresh();
          }}
        />
      )}
    </div>
  );
}