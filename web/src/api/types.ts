export type Role = 'CLIENT' | 'ADMIN';

export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';

export type User = {
  id: number;
  email: string;
  name: string;
  phone: string;
  role: Role;
  isBlocked: boolean;
  createdAt?: string;
  appointmentCount?: number;
};

export type Pet = {
  id: number;
  userId: number;
  name: string;
  breed: string | null;
  birthYear: number | null;
  notes: string | null;
};

export type Service = {
  id: number;
  name: string;
  description: string | null;
  priceCents: number;
  durationMin: number;
  isActive: boolean;
};

export type PublicService = Pick<Service, 'id' | 'name' | 'priceCents' | 'durationMin'>;

export type WorkingHours = {
  id: number;
  masterId: number;
  weekday: number;
  startMin: number;
  endMin: number;
};

export type Master = {
  id: number;
  name: string;
  phone: string | null;
  bio: string | null;
  isActive: boolean;
  hours?: WorkingHours[];
  services?: { service: Service }[];
};

export type PublicMaster = {
  id: number;
  name: string;
  phone: string | null;
  bio: string | null;
  services: PublicService[];
};

export type Slot = {
  start: string;
  end: string;
  startsAt: string;
  endsAt: string;
};

export type Appointment = {
  id: number;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  petName: string | null;
  comment: string | null;
  createdAt: string;
  master: { id: number; name: string; phone: string | null };
  service: { id: number; name: string; priceCents: number; durationMin: number };
  user: { id: number; name: string; email: string; phone: string } | null;
};

export type AuthResponse = {
  user: User;
  token: string;
};