# PLAN.md — Приложение для учёта записей в собачью парикмахерскую

## 1. Цель

Веб-приложение для groomer-салона: клиент видит витрину и записывается на стрижку,
администратор управляет мастерами, расписанием, услугами, пользователями и записями.

## 2. Стек

| Слой | Технологии |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, React Router, plain CSS |
| Backend | Node.js 20+, Express, TypeScript |
| БД | PostgreSQL 16 + Prisma ORM |
| Валидация | zod |
| Авторизация | JWT (access-токен), bcrypt для хэшей паролей |
| Тесты | Vitest + изолированная тестовая БД PostgreSQL |

Структура монорепозитория:

```
koda_project/
├── PLAN.md
├── README.md
├── package.json          # корневые скрипты (dev, build, test, seed)
├── docker-compose.yml    # PostgreSQL 16 для локальной разработки
├── .env                  # DATABASE_URL, JWT_SECRET (не в git)
├── .env.example
├── server/               # Express + Prisma API
│   ├── prisma/schema.prisma
│   ├── prisma/seed.ts
│   └── src/
│       ├── index.ts      # bootstrap приложения
│       ├── config.ts
│       ├── db.ts
│       ├── middleware/   # auth, error handler, validate
│       ├── routes/       # auth, services, masters, slots, appointments, admin
│       └── services/     # slots.service.ts, appointments.service.ts
└── web/                  # React SPA
    └── src/
        ├── api/          # api-клиент с JWT
        ├── pages/        # showcase, auth, account, admin
        └── components/
```

## 3. Роли

| Роль | Возможности |
| --- | --- |
| `CLIENT` | Запись через витрину, личный кабинет: история записей, отмена и перенос, данные питомцев |
| `ADMIN` | Всё вышеперечисленное плюс админ-панель: мастера, рабочие часы, услуги, пользователи, управление записями |

## 4. Функциональность

### 4.1 Витрина записи (публичная)
- Список услуг с ценой и длительностью.
- Выбор мастера.
- Выбор даты из доступных рабочих дней мастера.
- Выбор времени из **свободных** слотов (считаются из рабочих часов за вычетом занятых и прошедших).
- Форма клиента: имя, телефон, email, кличка/порода/возраст питомца.
- Экран подтверждения записи.

### 4.2 Личный кабинет (авторизация)
- Регистрация и вход (email + пароль), JWT.
- Профиль с редактированием.
- История записей с фильтрами по статусу.
- Отмена и перенос своей записи (перенос — через выбор нового свободного слота).
- Управление данными питомцев.

### 4.3 Админ-панель
- **Мастера**: CRUD, привязка услуг, активность.
- **Рабочие часы**: сетка по дням недели с несколькими интервалами (например 10:00–14:00 и 15:00–19:00), выходные.
- **Услуги**: CRUD (название, цена, длительность в минутах).
- **Пользователи**: список, поиск, блокировка/разблокировка, смена роли.
- **Записи**: список с фильтрами (дата, мастер, статус, клиент), смена статуса, перенос, создание записи админом по телефону клиента.

## 5. Схема данных (Prisma)

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Role { CLIENT ADMIN }
enum AppointmentStatus { PENDING CONFIRMED CANCELLED COMPLETED NO_SHOW }

model User {
  id            Int      @id @default(autoincrement())
  email         String   @unique
  passwordHash  String
  name          String
  phone         String
  role          Role     @default(CLIENT)
  isBlocked     Boolean  @default(false)
  createdAt     DateTime @default(now())
  appointments  Appointment[]
  pets          Pet[]
}

model Pet {
  id        Int      @id @default(autoincrement())
  userId    Int
  user      User     @relation(fields: [userId], references: [id])
  name      String
  breed     String?
  birthYear Int?
  notes     String?
}

model Service {
  id          Int      @id @default(autoincrement())
  name        String
  description String?
  priceCents  Int
  durationMin Int
  isActive    Boolean  @default(true)
}

model Master {
  id        Int      @id @default(autoincrement())
  name      String
  phone     String?
  bio       String?
  isActive  Boolean  @default(true)
  services  MasterService[]
  hours     WorkingHours[]
  appointments Appointment[]
}

model MasterService {
  masterId  Int
  serviceId Int
  master    Master  @relation(fields: [masterId], references: [id])
  service   Service @relation(fields: [serviceId], references: [id])
  @@id([masterId, serviceId])
}

// День недели + интервал. Несколько записей = несколько интервалов в день.
model WorkingHours {
  id       Int    @id @default(autoincrement())
  masterId Int
  master   Master @relation(fields: [masterId], references: [id])
  weekday  Int    // 0 = воскресенье ... 6 = суббота
  startMin Int    // минуты от полуночи, 600 = 10:00
  endMin   Int    // 1140 = 19:00
}

model Appointment {
  id          Int               @id @default(autoincrement())
  userId      Int?              // null для гостевой записи
  user        User?             @relation(fields: [userId], references: [id])
  petName     String?           // имя питомца для гостевой записи
  masterId    Int
  master      Master            @relation(fields: [masterId], references: [id])
  serviceId   Int
  service     Service           @relation(fields: [serviceId], references: [id])
  startsAt    DateTime
  endsAt      DateTime
  status      AppointmentStatus @default(PENDING)
  comment     String?
  createdAt   DateTime          @default(now())
  @@index([masterId, startsAt])
}
```

Длительность слота берётся из услуги; пересечение записей по одному мастеру запрещено
и проверяется в транзакции при создании и переносе.

Примечания под PostgreSQL: `DateTime` хранится как `timestamptz`, `enum` создаётся
нативно (при смене значения в enum миграция требует `ALTER TYPE ... ADD VALUE`),
`@@index([masterId, startsAt])` покрывает основной запрос расписания.

## 6. API

### Публичные
| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/api/services` | Список активных услуг |
| GET | `/api/masters` | Список активных мастеров |
| GET | `/api/masters/:id/slots?date=YYYY-MM-DD` | Свободные слоты на дату |
| POST | `/api/appointments` | Создание записи (в т.ч. гостевой) |

### Клиент (JWT, роль CLIENT)
| Метод | Путь | Назначение |
| --- | --- | --- |
| POST | `/api/auth/register` | Регистрация |
| POST | `/api/auth/login` | Вход, возврат JWT |
| GET | `/api/me` | Профиль |
| PATCH | `/api/me` | Обновление профиля |
| GET | `/api/me/appointments` | История записей |
| PATCH | `/api/me/appointments/:id/cancel` | Отмена записи |
| PATCH | `/api/me/appointments/:id/reschedule` | Перенос на новый слот |
| GET/POST/PATCH/DELETE | `/api/me/pets[/:id]` | Питомцы |

### Админ (JWT, роль ADMIN)
| Метод | Путь | Назначение |
| --- | --- | --- |
| GET/POST/PATCH/DELETE | `/api/admin/masters[/:id]` | CRUD мастеров |
| PUT | `/api/admin/masters/:id/hours` | Замена сетки рабочих часов |
| GET/POST/PATCH/DELETE | `/api/admin/services[/:id]` | CRUD услуг |
| GET | `/api/admin/users` | Список пользователей |
| PATCH | `/api/admin/users/:id` | Блокировка, смена роли |
| GET | `/api/admin/appointments?from&to&masterId&status` | Список записей |
| PATCH | `/api/admin/appointments/:id` | Статус, перенос, редактирование |
| POST | `/api/admin/appointments` | Создание записи от имени клиента |

Формат ошибок: `{ "error": { "code": string, "message": string } }`,
коды HTTP: 400 валидация, 401 не авторизован, 403 нет прав / аккаунт заблокирован,
404 не найдено, 409 конфликт слота.

## 7. Шаги реализации

1. Зафиксировать этот план в `PLAN.md`.
2. Каркас монорепозитория: корневой `package.json`, `server/`, `web/`, `.gitignore`, `.env.example`, `docker-compose.yml` с PostgreSQL 16, `README.md`.
3. Схема Prisma (PostgreSQL), миграция, генерация клиента.
4. База бэкенда: конфиг, zod-валидация, error handler, CORS, подключение Prisma.
5. Авторизация: регистрация, вход, bcrypt, JWT, middleware `requireAuth` и `requireAdmin`.
6. Сервис расписания: расчёт свободных слотов, проверка пересечений в транзакции.
7. Публичные эндпоинты витрины.
8. Эндпоинты личного кабинета.
9. Админ-эндпоинты.
10. Тесты ключевой логики (Vitest + тестовая БД).
11. Каркас фронтенда: роутер с guard-маршрутами, layout, api-клиент.
12. Экраны витрины записи.
13. Экраны авторизации и личного кабинета.
14. Экраны админ-панели.
15. Seed-данные: админ, тестовый клиент, 3 мастера с расписанием, услуги.
16. Проверка: запуск, тесты, ручные сценарии, правки README.

## 8. Критерии готовности

- [ ] Клиент без регистрации проходит весь путь: услуга → мастер → дата → свободный слот → подтверждение.
- [ ] Занятый слот не возвращается из `/slots` и отклоняется с кодом 409 при прямом запросе.
- [ ] Зарегистрированный клиент видит свою историю, может отменить и перенести запись.
- [ ] Заблокированный пользователь не может войти и получить токен.
- [ ] Админ создаёт мастера и его сетку часов, после чего слоты считаются по ней.
- [ ] Не-админ получает 403 на любой `/api/admin/*`.
- [ ] Тесты на расчёт слотов и пересечения проходят зелёными.
- [ ] `docker compose up -d` поднимает PostgreSQL, `npm run dev` поднимает бэкенд и фронтенд одной командой, `npm run seed` наполняет БД.

## 9. Вне рамок текущей версии

Онлайн-оплата, SMS/push-уведомления, несколько филиалов, отзывы и рейтинги мастеров,
система лояльности, отчёты и аналитика выручки.