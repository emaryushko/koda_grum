# Груминг-салон — учёт записей

Веб-приложение для собачьей парикмахерской: публичная витрина записи, личный кабинет
клиента и админ-панель. План и схема данных описаны в [PLAN.md](./PLAN.md).

## Стек

- **Frontend**: React 18, TypeScript, Vite, React Router, plain CSS
- **Backend**: Node.js 20+, Express, TypeScript
- **БД**: PostgreSQL 16 + Prisma ORM
- **Валидация**: zod
- **Авторизация**: JWT (access-токен), bcrypt
- **Тесты**: Vitest (юнит + интеграционные на отдельной БД)

## Быстрый старт

```bash
# 1. Зависимости
npm install

# 2. Переменные окружения
cp .env.example .env

# 3. PostgreSQL (две базы: рабочая и тестовая)
npm run db:up

# 4. Миграции и демо-данные
npm run db:migrate
npm run seed

# 5. Бэкенд + фронтенд одной командой
npm run dev
```

- API: http://localhost:4000/api
- Фронтенд: http://localhost:5173

Тестовая БД поднимается тем же `npm run db:up` на порту `5440` (`DATABASE_URL_TEST`).

## Демо-аккаунты

| Роль | Email | Пароль |
| --- | --- | --- |
| Администратор | `admin@groomer.local` | `admin12345` |
| Клиент | `client@groomer.local` | `client12345` |

## Скрипты

| Команда | Что делает |
| --- | --- |
| `npm run dev` | Бэкенд (`tsx watch`) и фронтенд (Vite) параллельно |
| `npm run build` | Сборка сервера (`tsc`) и фронтенда (`vite build`) |
| `npm start` | Запуск собранного сервера |
| `npm run test` | Миграции на тестовой БД + Vitest |
| `npm run seed` | Наполнение БД демо-данными |
| `npm run db:up` / `npm run db:down` | Поднять/остановить PostgreSQL в Docker |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:reset` | Сброс схемы и данных |

## Структура

```
.
├── docker-compose.yml       # PostgreSQL 16 (db) + тестовая БД (db-test)
├── .env.example
├── server/
│   ├── prisma/schema.prisma # схема БД
│   ├── prisma/seed.ts       # демо-данные
│   ├── src/
│   │   ├── app.ts           # сборка Express-приложения
│   │   ├── index.ts         # bootstrap
│   │   ├── config.ts, db.ts, errors.ts
│   │   ├── middleware/      # auth, errorHandler, validate
│   │   ├── routes/          # auth, public, me, admin
│   │   ├── services/        # time, slots, appointments
│   │   └── validation/      # zod-схемы
│   └── tests/               # Vitest: слоты и пересечения
└── web/
    └── src/
        ├── api/             # клиент с JWT, типы, эндпоинты
        ├── auth/            # контекст авторизации
        ├── components/      # layout, guard-маршрут, ui
        ├── pages/           # витрина, вход, регистрация, кабинет, админка
        ├── sections/        # история, питомцы, профиль
        └── admin/           # мастера, услуги, пользователи, записи
```

## API

Ошибки возвращаются в формате `{ "error": { "code": string, "message": string } }`.
Коды: `400` валидация, `401` не авторизован, `403` нет прав / аккаунт заблокирован,
`404` не найдено, `409` конфликт слота.

### Публичные

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/api/services` | Активные услуги |
| GET | `/api/masters` | Активные мастера с услугами |
| GET | `/api/masters/:id/days` | Рабочие дни в горизонте 30 дней |
| GET | `/api/masters/:id/slots?serviceId&date` | Свободные слоты на дату |
| POST | `/api/appointments` | Создание записи (в т.ч. гостевое) |

### Клиент (JWT)

`POST /api/auth/register`, `POST /api/auth/login`, `GET|PATCH /api/me`,
`GET /api/me/appointments`, `PATCH /api/me/appointments/:id/cancel`,
`PATCH /api/me/appointments/:id/reschedule`, `GET /api/me/appointments/:id/slots`,
`GET|POST|PATCH|DELETE /api/me/pets[/:id]`.

### Админ (JWT, роль ADMIN)

`GET|POST|PATCH|DELETE /api/admin/masters[/:id]`, `PUT /api/admin/masters/:id/hours`,
`GET|POST|PATCH|DELETE /api/admin/services[/:id]`, `GET /api/admin/users`,
`PATCH /api/admin/users/:id`, `GET|POST /api/admin/appointments`,
`PATCH /api/admin/appointments/:id`.

## Как считаются слоты

1. Берутся рабочие часы мастера на нужный день недели (может быть несколько интервалов — обед).
2. Интервалы нарезаются шагом 15 минут; слот попадает в выдачу, только если услуга
   целиком помещается внутри интервала.
3. Выбрасываются прошедшие слоты и слоты, пересекающиеся с активными записями
   (`PENDING`, `CONFIRMED`, `COMPLETED`, `NO_SHOW`; `CANCELLED` слот освобождает).
4. При создании и переносе записи проверка повторяется внутри транзакции —
   пересечение возвращает `409`.

## Тесты

```bash
npm run test
```

- `server/tests/slots.test.ts` — юнит-тесты нарезки слотов, пересечений и рабочих дней.
- `server/tests/appointments.test.ts` — интеграционные тесты на изолированной БД:
  занятость слотов, отмена, конфликты при создании и переносе, проверка прав.