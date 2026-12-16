import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../api/endpoints';
import type { User } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { ErrorBox, Loading } from '../components/ui';

export function UsersSection() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (query: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.users(query);
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить пользователей');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load('');
  }, [load]);

  async function update(id: number, patch: Partial<{ isBlocked: boolean; role: 'CLIENT' | 'ADMIN' }>): Promise<void> {
    setError(null);
    try {
      await adminApi.updateUser(id, patch);
      await load(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось изменить пользователя');
    }
  }

  return (
    <>
      <ErrorBox message={error} />

      <div className="filters">
        <div style={{ flex: 1 }}>
          <label htmlFor="user-search">Поиск по имени, email или телефону</label>
          <input
            id="user-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Например, Анна"
          />
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => void load(search)}>
          Найти
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setSearch('');
            void load('');
          }}
        >
          Сбросить
        </button>
      </div>

      {loading && <Loading />}

      {!loading && (
        <table className="table">
          <thead>
            <tr>
              <th>Клиент</th>
              <th>Контакты</th>
              <th>Роль</th>
              <th>Записей</th>
              <th>Статус</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((user) => {
              const isSelf = user.id === currentUser?.id;
              return (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>
                    <div>{user.email}</div>
                    <div className="option-meta">{user.phone}</div>
                  </td>
                  <td>{user.role === 'ADMIN' ? 'Админ' : 'Клиент'}</td>
                  <td>{user.appointmentCount ?? 0}</td>
                  <td>{user.isBlocked ? 'Заблокирован' : 'Активен'}</td>
                  <td>
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={isSelf}
                        onClick={() => void update(user.id, { role: user.role === 'ADMIN' ? 'CLIENT' : 'ADMIN' })}
                      >
                        {user.role === 'ADMIN' ? 'Сделать клиентом' : 'Сделать админом'}
                      </button>
                      <button
                        type="button"
                        className={user.isBlocked ? 'btn btn-ghost btn-sm' : 'btn btn-danger btn-sm'}
                        disabled={isSelf}
                        onClick={() => void update(user.id, { isBlocked: !user.isBlocked })}
                      >
                        {user.isBlocked ? 'Разблокировать' : 'Заблокировать'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {!loading && users.length === 0 && <p className="muted">Пользователи не найдены</p>}
    </>
  );
}