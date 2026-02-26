# Traefik Manager - Архитектурный план

## Обзор проекта

Веб-приложение на Next.js для мониторинга и управления несколькими экземплярами Traefik в локальной сети.

### Технологический стек

- **Frontend**: Next.js 16.x (App Router), TypeScript 5.x, Tailwind CSS 4.x, shadcn/ui (latest)
- **Backend**: Next.js API Routes, Prisma ORM 7.x
- **Database**: PostgreSQL 16+
- **API**: Traefik API v3.x

### Актуальные версии пакетов (на февраль 2026)

```json
{
  "dependencies": {
    "next": "^16.1.6",
    "react": "^19.2.4",
    "react-dom": "^19.2.4",
    "@prisma/client": "^7.4.0",
    "tailwindcss": "^4.2.0",
    "radix-ui": "^1.0.1",
    "lucide-react": "^0.469.0",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "tailwind-merge": "^2.6.0",
    "zod": "^3.24.1"
  },
  "devDependencies": {
    "typescript": "^5.9.3",
    "prisma": "^7.4.1",
    "@types/node": "^22.10.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "eslint": "^9.18.0",
    "eslint-config-next": "^16.1.6"
  }
}
```

---

## Архитектура системы

```mermaid
flowchart TB
    subgraph Client [Браузер]
        UI[Next.js Frontend]
    end
    
    subgraph Server [Next.js Server]
        API[API Routes]
        Prisma[Prisma ORM]
    end
    
    subgraph DB [PostgreSQL]
        Servers[(Servers Table)]
        Sites[(Sites Cache)]
        Settings[(Settings)]
    end
    
    subgraph Network [Локальная сеть]
        T1[Traefik Server 1]
        T2[Traefik Server 2]
        T3[Traefik Server N]
    end
    
    UI --> API
    API --> Prisma
    Prisma --> Servers
    Prisma --> Sites
    Prisma --> Settings
    API -->|HTTP/REST| T1
    API -->|HTTP/REST| T2
    API -->|HTTP/REST| T3
```

---

## Структура базы данных

### Таблица: Server

| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| name | String | Название сервера |
| host | String | IP адрес или hostname |
| apiPort | Int | Порт API (по умолчанию 8080) |
| apiUsername | String? | Логин для API (опционально) |
| apiPassword | String? | Пароль для API (опционально) |
| isActive | Boolean | Активен ли сервер |
| lastSeen | DateTime? | Последний успешный пинг |
| createdAt | DateTime | Дата создания |
| updatedAt | DateTime | Дата обновления |

### Таблица: Router

| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| serverId | UUID | FK к Server |
| name | String | Имя роутера в Traefik |
| rule | String | Правило маршрутизации |
| service | String | Связанный сервис |
| entryPoints | String[] | Точки входа |
| tls | Boolean | Использует TLS |
| status | String | Статус роутера |
| provider | String | Провайдер (docker/file) |
| updatedAt | DateTime | Дата обновления |

### Таблица: Service

| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| serverId | UUID | FK к Server |
| name | String | Имя сервиса |
| type | String | Тип сервиса |
| loadBalancer | JSON | Настройки балансировщика |
| status | String | Статус сервиса |
| provider | String | Провайдер |
| updatedAt | DateTime | Дата обновления |

### Таблица: MonitoredUrl

| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| serverId | UUID | FK к Server |
| routerId | UUID? | FK к Router (если URL из роутера) |
| name | String | Название/описание |
| url | String | URL для проверки |
| scheme | String | http или https |
| host | String | Хост из правила Host() |
| path | String? | Путь из правила Path() |
| checkInterval | Int | Интервал проверки в секундах (по умолчанию 30) |
| timeout | Int | Таймаут запроса в мс (по умолчанию 5000) |
| expectedStatus | Int? | Ожидаемый HTTP статус (по умолчанию 200) |
| isActive | Boolean | Включена ли проверка |
| isAutoDiscovered | Boolean | Автоматически найден из Traefik |
| lastCheck | DateTime? | Время последней проверки |
| lastStatus | String? | Статус последней проверки (up/down/slow) |
| lastResponseTime | Int? | Время ответа в мс |
| createdAt | DateTime | Дата создания |
| updatedAt | DateTime | Дата обновления |

### Таблица: HealthCheckHistory

| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| monitoredUrlId | UUID | FK к MonitoredUrl |
| status | String | Статус (up/down/slow) |
| responseTime | Int | Время ответа в мс |
| statusCode | Int? | HTTP статус код |
| error | String? | Ошибка если есть |
| checkedAt | DateTime | Время проверки |

---

## Структура проекта

```
traefik-manager/
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── globals.css
│   │   ├── servers/
│   │   │   ├── page.tsx           # Список серверов
│   │   │   ├── [id]/
│   │   │   │   ├── page.tsx       # Детали сервера
│   │   │   │   ├── routers/
│   │   │   │   │   └── page.tsx   # Роутеры сервера
│   │   │   │   └── services/
│   │   │   │       └── page.tsx   # Сервисы сервера
│   │   │   └── new/
│   │   │       └── page.tsx       # Добавить сервер
│   │   ├── monitored-urls/
│   │   │   ├── page.tsx           # Список отслеживаемых URL
│   │   │   ├── [id]/
│   │   │   │   └── page.tsx       # Детали URL и история
│   │   │   └── new/
│   │   │       └── page.tsx       # Добавить URL
│   │   ├── dashboard/
│   │   │   └── page.tsx           # Главный дашборд
│   │   └── api/
│   │       ├── servers/
│   │       │   ├── route.ts       # CRUD серверов
│   │       │   └── [id]/
│   │       │       ├── route.ts
│   │       │       ├── routers/
│   │       │       │   └── route.ts
│   │       │       └── services/
│   │       │           └── route.ts
│   │       ├── monitored-urls/
│   │       │   ├── route.ts       # CRUD URL
│   │       │   └── [id]/
│   │       │       ├── route.ts
│   │       │       ├── history/
│   │       │       │   └── route.ts
│   │       │       └── check/
│   │       │           └── route.ts
│   │       ├── poll/
│   │       │   ├── status/
│   │       │   │   └── route.ts   # Long polling серверов
│   │       │   └── urls/
│   │       │       └── route.ts   # Long polling URL
│   │       └── traefik/
│   │           └── [serverId]/
│   │               ├── routers/
│   │               │   └── route.ts
│   │               ├── services/
│   │               │   └── route.ts
│   │               └── health/
│   │                   └── route.ts
│   ├── components/
│   │   ├── ui/                    # shadcn компоненты
│   │   ├── layout/
│   │   │   ├── Sidebar.tsx
│   │   │   ├── Header.tsx
│   │   │   └── Footer.tsx
│   │   ├── servers/
│   │   │   ├── ServerCard.tsx
│   │   │   ├── ServerForm.tsx
│   │   │   └── ServerList.tsx
│   │   ├── routers/
│   │   │   ├── RouterCard.tsx
│   │   │   ├── RouterList.tsx
│   │   │   └── RouterEditDialog.tsx
│   │   ├── services/
│   │   │   ├── ServiceCard.tsx
│   │   │   └── ServiceList.tsx
│   │   ├── monitored-urls/
│   │   │   ├── UrlCard.tsx
│   │   │   ├── UrlForm.tsx
│   │   │   ├── UrlList.tsx
│   │   │   └── ResponseTimeChart.tsx
│   │   └── dashboard/
│   │       ├── StatusOverview.tsx
│   │       ├── ServerStatusCard.tsx
│   │       ├── UrlStatusCard.tsx
│   │       └── RecentActivity.tsx
│   ├── lib/
│   │   ├── prisma.ts              # Prisma client
│   │   ├── traefik/
│   │   │   ├── client.ts          # Traefik API client
│   │   │   ├── types.ts           # Типы Traefik API
│   │   │   ├── utils.ts           # Утилиты для работы с Traefik
│   │   │   └── url-extractor.ts   # Извлечение URL из роутеров
│   │   ├── monitoring/
│   │   │   ├── url-checker.ts     # Проверка URL
│   │   │   ├── scheduler.ts       # Планировщик проверок
│   │   │   └── long-polling.ts    # Long polling утилиты
│   │   └── utils.ts               # Общие утилиты
│   └── types/
│       └── index.ts               # Общие типы
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── public/
├── .env.example
├── .env.local
├── docker-compose.yml             # Для локальной разработки
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

---

## API Endpoints

### Серверы

| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | /api/servers | Получить все серверы |
| POST | /api/servers | Добавить новый сервер |
| GET | /api/servers/[id] | Получить сервер по ID |
| PUT | /api/servers/[id] | Обновить сервер |
| DELETE | /api/servers/[id] | Удалить сервер |

### Traefik Data

| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | /api/traefik/[serverId]/health | Проверить здоровье сервера |
| GET | /api/traefik/[serverId]/routers | Получить роутеры |
| GET | /api/traefik/[serverId]/services | Получить сервисы |
| GET | /api/traefik/[serverId]/overview | Общая информация |

### Мониторинг URL

| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | /api/monitored-urls | Получить все отслеживаемые URL |
| POST | /api/monitored-urls | Добавить новый URL вручную |
| GET | /api/monitored-urls/[id] | Получить URL по ID |
| PUT | /api/monitored-urls/[id] | Обновить URL |
| DELETE | /api/monitored-urls/[id] | Удалить URL |
| GET | /api/monitored-urls/[id]/history | История проверок |
| POST | /api/monitored-urls/[id]/check | Ручная проверка |
| POST | /api/monitored-urls/sync | Синхронизация с Traefik |

### Long Polling

| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | /api/poll/status | Long polling для статуса всех серверов |
| GET | /api/poll/urls | Long polling для статуса всех URL |

---

## Интеграция с Traefik API

### Требования к Traefik

Для работы приложения необходимо включить API в конфигурации Traefik:

```yaml
# traefik.yml
api:
  dashboard: true
  insecure: true  # Только для локальной сети!
  
# Или безопасный вариант с middleware:
api:
  dashboard: true
```

### Используемые endpoints Traefik API

- `GET /api/overview` - Общая статистика
- `GET /api/http/routers` - Список HTTP роутеров
- `GET /api/http/services` - Список HTTP сервисов
- `GET /api/http/routers/{name}` - Детали роутера
- `GET /api/http/services/{name}` - Детали сервиса
- `GET /api/entrypoints` - Точки входа

---

## UI/UX Дизайн

### Главный дашборд

```mermaid
flowchart LR
    subgraph Dashboard
        A[Статус всех серверов]
        B[Количество роутеров]
        C[Количество сервисов]
        D[Последние изменения]
    end
end
```

### Страница сервера

- Карточка с информацией о сервере
- Статус подключения
- Список роутеров с фильтрацией
- Список сервисов
- Возможность редактирования

---

## Функциональные требования

### Приоритет 1 - MVP

1. Добавление/удаление серверов Traefik
2. Просмотр списка роутеров и сервисов
3. Мониторинг статуса серверов (онлайн/офлайн)
4. Базовый дашборд
5. **Long polling для мониторинга серверов в реальном времени**
6. **Автоматическое извлечение URL из роутеров Traefik и их мониторинг**

### Приоритет 2

1. Редактирование Docker labels для роутеров
2. Просмотр логов Traefik
3. Экспорт/импорт конфигурации
4. **История проверок URL с графиками времени ответа**
5. **Ручное добавление URL для мониторинга (помимо автообнаруженных)**

### Приоритет 3

1. Уведомления о падении серверов
2. История изменений
3. Метрики и графики
4. **Алерты при недоступности URL**

---

## Система мониторинга в реальном времени

### Long Polling архитектура

```mermaid
sequenceDiagram
    participant Client as Frontend
    participant API as API Server
    participant DB as PostgreSQL
    participant Traefik as Traefik Servers
    
    Client->>API: GET /api/poll/status?lastUpdate=timestamp
    API->>DB: Проверить изменения с lastUpdate
    alt Есть изменения
        API-->>Client: Вернуть обновления
    else Нет изменений
        API->>API: Ждать до 30 сек
        loop Каждые 5 сек
            API->>DB: Проверить изменения
            API->>Traefik: Health check
        end
        API-->>Client: Вернуть обновления или timeout
    end
    Client->>Client: Обновить UI
    Client->>API: Новый long polling запрос
```

### Проверка URL

```mermaid
flowchart TB
    subgraph Discovery [Auto-Discovery]
        A[Получить роутеры из Traefik]
        B[Парсинг правил Host и Path]
        C[Извлечение scheme из TLS]
        D[Создание/обновление MonitoredUrl]
    end
    
    A --> B --> C --> D
    
    subgraph Scheduler [Background Scheduler]
        E[Каждые 30 сек]
        F[Получить все активные URL]
        G[Параллельные проверки]
        H[Сохранить результаты]
    end
    
    E --> F --> G --> H
    
    subgraph Check [URL Check]
        I[HTTP GET запрос]
        J[Измерить время]
        K[Проверить статус]
        L[Записать в историю]
    end
    
    G --> Check
```

### Автоматическое обнаружение URL из Traefik

Система автоматически извлекает URL для мониторинга из роутеров Traefik:

1. **Парсинг правил маршрутизации:**
   - `Host(example.com)` → host: example.com
   - `Host(example.com) && Path(/api)` → host: example.com, path: /api
   - `HostRegexp(example.com, api.example.com)` → несколько URL

2. **Определение схемы:**
   - Если включен TLS → https://
   - Иначе → http://

3. **Синхронизация:**
   - При каждом обновлении данных от Traefik
   - Новые роутеры → новые MonitoredUrl
   - Удалённые роутеры → деактивация MonitoredUrl
   - Изменённые правила → обновление URL

### Параметры Long Polling

- **Интервал опроса**: Клиент отправляет новый запрос сразу после получения ответа
- **Timeout сервера**: 30 секунд (настраивается)
- **Интервал проверки**: Сервер проверяет изменения каждые 5 секунд
- **Heartbeat**: Пустой ответ каждые 30 сек если нет изменений

### Проверка URL

- **Интервал по умолчанию**: 30 секунд (настраивается для каждого URL)
- **Таймаут запроса**: 5 секунд (настраивается)
- **Критерии успеха**: HTTP статус 200 (настраивается)
- **Статусы**: up (доступен), down (недоступен), slow (медленный ответ > 2 сек)

---

## Безопасность

1. Приложение работает только в локальной сети
2. Пароли API хранятся в зашифрованном виде
3. Переменные окружения для чувствительных данных
4. Валидация всех входных данных

---

## Следующие шаги

1. Инициализировать Next.js проект
2. Настроить Tailwind CSS и shadcn/ui
3. Создать схему Prisma
4. Реализовать базовый UI
5. Интегрировать Traefik API
