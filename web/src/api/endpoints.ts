import { api } from './client';
import type {
  Appointment,
  AppointmentStatus,
  AuthResponse,
  Master,
  Pet,
  PublicMaster,
  PublicService,
  Service,
  Slot,
  User,
  WorkingHours,
} from './types';

export const authApi = {
  register: (body: { email: string; password: string; name: string; phone: string }) =>
    api<AuthResponse>('/auth/register', { method: 'POST', body, auth: false }),

  login: (body: { email: string; password: string }) =>
    api<AuthResponse>('/auth/login', { method: 'POST', body, auth: false }),
};

export const publicApi = {
  services: () => api<{ services: PublicService[] }>('/services', { auth: false }),

  masters: () => api<{ masters: PublicMaster[] }>('/masters', { auth: false }),

  days: (masterId: number) =>
    api<{ days: { date: string; weekday: number }[] }>(`/masters/${masterId}/days`, {
      auth: false,
    }),

  slots: (masterId: number, serviceId: number, date: string) =>
    api<{ slots: Slot[] }>(
      `/masters/${masterId}/slots?serviceId=${serviceId}&date=${date}`,
      { auth: false },
    ),

  book: (body: {
    masterId: number;
    serviceId: number;
    startsAt: string;
    name: string;
    phone: string;
    email: string;
    petName: string;
    petBreed?: string;
    comment?: string;
  }) => api<{ appointment: Appointment }>('/appointments', { method: 'POST', body, auth: false }),
};

export const meApi = {
  me: () => api<{ user: User }>('/me'),

  updateMe: (body: Partial<Pick<User, 'name' | 'phone' | 'email'>>) =>
    api<{ user: User }>('/me', { method: 'PATCH', body }),

  appointments: () => api<{ appointments: Appointment[] }>('/me/appointments'),

  cancel: (id: number) =>
    api<{ appointment: Appointment }>(`/me/appointments/${id}/cancel`, { method: 'PATCH' }),

  reschedule: (id: number, startsAt: string) =>
    api<{ appointment: Appointment }>(`/me/appointments/${id}/reschedule`, {
      method: 'PATCH',
      body: { startsAt },
    }),

  rescheduleSlots: (id: number, serviceId: number, date: string) =>
    api<{ slots: Slot[] }>(`/me/appointments/${id}/slots?serviceId=${serviceId}&date=${date}`),

  pets: () => api<{ pets: Pet[] }>('/me/pets'),

  createPet: (body: { name: string; breed?: string; birthYear?: number }) =>
    api<{ pet: Pet }>('/me/pets', { method: 'POST', body }),

  updatePet: (id: number, body: Partial<{ name: string; breed: string; birthYear: number }>) =>
    api<{ pet: Pet }>(`/me/pets/${id}`, { method: 'PATCH', body }),

  deletePet: (id: number) => api<void>(`/me/pets/${id}`, { method: 'DELETE' }),
};

export const adminApi = {
  masters: () => api<{ masters: Master[] }>('/admin/masters'),

  createMaster: (body: { name: string; phone?: string; bio?: string; serviceIds?: number[] }) =>
    api<{ master: Master }>('/admin/masters', { method: 'POST', body }),

  updateMaster: (
    id: number,
    body: Partial<{ name: string; phone: string; bio: string; isActive: boolean; serviceIds: number[] }>,
  ) => api<{ master: Master }>(`/admin/masters/${id}`, { method: 'PATCH', body }),

  deleteMaster: (id: number) =>
    api<{ deactivated?: boolean; message?: string } | void>(`/admin/masters/${id}`, {
      method: 'DELETE',
    }),

  saveHours: (id: number, hours: Omit<WorkingHours, 'id' | 'masterId'>[]) =>
    api<{ hours: WorkingHours[] }>(`/admin/masters/${id}/hours`, { method: 'PUT', body: { hours } }),

  services: () => api<{ services: Service[] }>('/admin/services'),

  createService: (body: Omit<Service, 'id' | 'isActive'> & { isActive?: boolean }) =>
    api<{ service: Service }>('/admin/services', { method: 'POST', body }),

  updateService: (id: number, body: Partial<Service>) =>
    api<{ service: Service }>(`/admin/services/${id}`, { method: 'PATCH', body }),

  deleteService: (id: number) => api<void>(`/admin/services/${id}`, { method: 'DELETE' }),

  users: (search = '') =>
    api<{ users: User[] }>(`/admin/users${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  updateUser: (id: number, body: Partial<{ isBlocked: boolean; role: 'CLIENT' | 'ADMIN'; name: string; phone: string }>) =>
    api<{ user: User }>(`/admin/users/${id}`, { method: 'PATCH', body }),

  appointments: (filter: { from?: string; to?: string; masterId?: number; status?: AppointmentStatus }) => {
    const params = new URLSearchParams();
    if (filter.from) params.set('from', filter.from);
    if (filter.to) params.set('to', filter.to);
    if (filter.masterId) params.set('masterId', String(filter.masterId));
    if (filter.status) params.set('status', filter.status);
    const qs = params.toString();
    return api<{ appointments: Appointment[] }>(`/admin/appointments${qs ? `?${qs}` : ''}`);
  },

  createAppointment: (body: {
    masterId: number;
    serviceId: number;
    startsAt: string;
    userId?: number;
    name?: string;
    phone?: string;
    email?: string;
    petName?: string;
    comment?: string;
  }) => api<{ appointment: Appointment }>('/admin/appointments', { method: 'POST', body }),

  updateAppointment: (
    id: number,
    body: Partial<{
      status: AppointmentStatus;
      startsAt: string;
      comment: string | null;
      petName: string | null;
    }>,
  ) => api<{ appointment: Appointment }>(`/admin/appointments/${id}`, { method: 'PATCH', body }),
};