import { useState } from 'react';
import { AppointmentsSection } from '../admin/AppointmentsSection';
import { MastersSection } from '../admin/MastersSection';
import { ServicesSection } from '../admin/ServicesSection';
import { UsersSection } from '../admin/UsersSection';

type Tab = 'appointments' | 'masters' | 'services' | 'users';

const TABS: { key: Tab; label: string }[] = [
  { key: 'appointments', label: 'Записи' },
  { key: 'masters', label: 'Мастера' },
  { key: 'services', label: 'Услуги' },
  { key: 'users', label: 'Пользователи' },
];

export function AdminPage() {
  const [tab, setTab] = useState<Tab>('appointments');

  return (
    <div>
      <div className="page-header">
        <h1>Админ-панель</h1>
        <p className="muted">Управление мастерами, расписанием, услугами и записями</p>
      </div>

      <div className="tabs">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`tab ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'appointments' && <AppointmentsSection />}
      {tab === 'masters' && <MastersSection />}
      {tab === 'services' && <ServicesSection />}
      {tab === 'users' && <UsersSection />}
    </div>
  );
}