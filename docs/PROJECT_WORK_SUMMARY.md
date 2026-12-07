# Smart Mess & Hostel System - এখন পর্যন্ত করা কাজের বিস্তারিত বিবরণ

**প্রজেক্ট:** Smart Mess & Hostel System  
**রিপোজিটরি:** `afifmahabub102/smart-mess-hostel`  
**সর্বশেষ আপডেট:** ৭ ডিসেম্বর ২০২৬  
**বর্তমান ব্রাঞ্চ:** `feature/live-meals`

---

## ১. প্রজেক্ট পরিচিতি

Smart Mess & Hostel System হল একটি ওয়েব-ভিত্তিক প্ল্যাটফর্ম, যা student mess এবং hostel-এর দৈনন্দিন meal, bazar, monthly হিসাব, dues, member, room এবং seat management সহজ ও স্বচ্ছভাবে করার জন্য তৈরি হচ্ছে।

বর্তমান পর্যায়ে মূল focus ছিল:

- Authentication এবং role management
- Multi-mess বা tenant isolation
- Database architecture
- Daily meal on/off
- ৯ PM cutoff rule
- Meal audit log
- Manager-এর জন্য live meal sheet
- Socket.io-এর মাধ্যমে real-time update
- Demo data এবং deployment configuration

---

## ২. প্রযুক্তি স্ট্যাক

### Frontend

- Next.js 16
- React 19
- Tailwind CSS
- Socket.io Client
- Progressive Web App-এর প্রস্তুতি

### Backend

- Node.js
- Express.js
- Socket.io
- JWT authentication
- bcryptjs password hashing
- node-cron
- Multer

### Database

- MySQL
- Sequelize নয়, সরাসরি `mysql2/promise` query ব্যবহার করা হয়েছে
- MongoDB optional log storage হিসেবে প্রস্তাবিত

### DevOps ও Deployment

- Docker-এর পরিকল্পনা রয়েছে
- Backend deployment-এর জন্য Node start script
- Cloud MySQL-এর জন্য SSL এবং port support
- Seed script cloud database-এর জন্য SSL-compatible

---

## ৩. এখন পর্যন্ত সম্পন্ন মূল কাজ

## ৩.১ Repository এবং Documentation

- Git repository তৈরি ও README update করা হয়েছে
- Project overview, problem statement এবং feature list সংজ্ঞায়িত করা হয়েছে
- Team member এবং technology stack README-তে যুক্ত করা হয়েছে
- `docs/` ফোল্ডারের ভিত্তি তৈরি করা হয়েছে
- Pull request merge-based development workflow ব্যবহার করা হয়েছে

---

## ৩.২ Backend প্রাথমিক সেটআপ

Backend Node.js এবং Express-এর উপর তৈরি করা হয়েছে।

যে কাজগুলো করা হয়েছে:

- Express server তৈরি
- `/api/health` health check endpoint
- `/api/db-check` database connectivity endpoint
- Environment variables-এর জন্য `dotenv`
- CORS configuration
- Express JSON body parser
- Centralized error handling
- MySQL connection setup
- Backend start script
- Node.js >=20 engine requirement

Backend entry point: `backend/src/server.js`

---

## ৩.৩ Frontend প্রাথমিক সেটআপ

Frontend Next.js 16 এবং React 19 দিয়ে তৈরি করা হয়েছে।

Frontend-এর মধ্যে:

- Login page
- Mess selection page
- Protected shell layout
- Role-based navigation
- Member meal page
- Manager meal sheet page
- Dynamic route handling
- Suspense-based shell layout

Frontend মূল location:

```text
frontend/smart-mess/
```

Next.js production build-এর জন্য `(shell)/layout.js`-এ `Suspense` wrapper ঠিক করা হয়েছে।

---

## ৩.৪ Database Schema

MySQL-এর জন্য সম্পূর্ণ মূল schema তৈরি করা হয়েছে।

### User ও Organization

- `users`
- `tenants`
- `memberships`

এই তিনটি table দিয়ে:

- Multiple user
- Multiple mess/hostel
- Per-tenant isolation
- Member এবং manager role
- Hostel manager role
- Super admin support

যেমন করা সম্ভব হয়েছে।

### Meal

- `meals`
- `audit_logs`

Meal schema প্রতিটি tenant, প্রতিটি user এবং প্রতিটি date-এর জন্য একটি unique meal record রাখে।

### Bazar ও Expenses

- `bazar_entries`
- `bazar_items`
- `expenses`
- `inventory_items`
- `stock_logs`

### Monthly Hisab ও Payments

- `monthly_hisab`
- `hisab_members`
- `payments`
- `settlements`

### Hostel ও Disputes

- `rooms`
- `seats`
- `seat_allocations`
- `disputes`

Schema-তে foreign key, unique constraint, enum এবং InnoDB storage engine ব্যবহার করা হয়েছে।

---

## ৩.৫ Authentication ও Tenant System

Authentication এবং multi-mess system বাস্তবায়ন করা হয়েছে।

Implement করা features:

- Registration
- Login
- Password hashing
- JWT token
- Authenticated API route protection
- Tenant/mess selection
- Active membership validation
- Blocked tenant validation
- Role-based route protection
- Member, manager এবং admin role support

Authentication middleware দিয়ে protected API routes member বা manager হিসেবে অনুমোদন যাচাই করে।

---

## ৩.৬ Meal on/off System

Meal management-এর মূল backend এবং frontend বাস্তবায়ন করা হয়েছে।

### Member Meal Page

Member:

- মাসভিত্তিক calendar দেখতে পারে
- প্রতিদিন breakfast, lunch এবং dinner on/off করতে পারে
- Default meal selection দেখতে পারে
- পূর্ববর্তী বা cutoff-এর বাইরে থাকা date edit করতে পারে না
- Save operation করতে পারে

Default meal:

- Breakfast: off
- Lunch: on
- Dinner: on

### ৯ PM Cutoff

বাংলাদেশ time অনুযায়ী cutoff calculation যোগ করা হয়েছে।

Rules:

- Default cutoff: রাত ৯টা
- নির্দিষ্ট meal date-এর আগের night ৯টার পরে editing lock হবে
- Server tarafেও cutoff validation আছে
- Frontend countdown এবং locked state দেখায়
- API সরাসরি locked date update prevent করে

### Backend meal APIs

Implement করা endpoints:

- `GET /api/meals` - User-এর date range meal list
- `PUT /api/meals/:date` - নির্দিষ্ট date-এর meal update
- `GET /api/meals/sheet` - Manager-এর daily meal sheet

Meal range maximum 63 দিন পর্যন্ত সীমাবদ্ধ।

---

## ৩.৭ Meal Audit Log

যখন member meal change করে:

- পুরোনো meal state সংরক্ষিত হয়
- নতুন meal state সংরক্ষিত হয়
- Change-এর তারিখ সংরক্ষিত হয়
- `audit_logs` table-এ action insert হয়
- Action type: `meal.updated`

Audit log-এর মাধ্যমে meal modification trace করা যায়।

---

## ৩.৮ Live Manager Meal Sheet

বর্তমানে সবচেয়ে গুরুত্বপূর্ণ এবং নতুন feature হলো manager-এর live meal sheet।

Manager meal sheet page-এ দেখা যায়:

- আজকের মোট meal
- আগামীকালকের মোট meal
- প্রতিটি member-এর today meal
- প্রতিটি member-এর tomorrow meal
- Breakfast, lunch, dinner-এর badge
- Socket connection status
- Live activity feed
- কোনো member update করলে recently updated badge

Table-এর meal badge:

- `B` = Breakfast
- `L` = Lunch
- `D` = Dinner

---

## ৩.৯ Real-time Socket.io System

Meal update real-time করতে backend ও frontend-এর মধ্যে Socket.io integration করা হয়েছে।

### Backend Socket Security

- Socket connection JWT token দিয়ে authenticate করা হয়
- Database থেকে latest role load করা হয়
- শুধুমাত্র active manager connection allowed
- Blocked tenant disconnect করা হয়
- Manager-specific tenant room ব্যবহৃত হয়

Tenant room format:

```text
tenant:<tenantId>
```

এভাবে প্রতিটি mess/hostel-এর data অন্য tenant-কে visible হবে না।

### Live Meal Event

Meal change হলে backend event emit করে:

```text
meal:updated
```

Event payload-এ থাকে:

- User ID
- Member name
- Meal date
- আগের meal state
- নতুন meal state
- Update timestamp

এবার manager page:

- Live feed update করে
- Member table refresh করে
- Today/tomorrow totals refresh করে
- Recently updated member badge দেখায়

---

## ৩.১০ Manager Sidebar Update

Manager sidebar-এ **My meals** link যুক্ত করা হয়েছে।

Manager-এর জন্য navigation flow:

- `Meal sheet` - সকল member-এর live meal overview
- `My meals` - নিজের meal on/off

এতে manager তার নিজস্ব meal এবং manager dashboard meal sheet দুটোই ব্যবহার করতে পারবে।

---

## ৩.১১ Demo Data ও Seeding

Demo environment তৈরি করার জন্য seed script করা হয়েছে।

Seed script:

- Demo users তৈরি করে
- Demo mess তৈরি করে
- Tenant membership তৈরি করে
- Demo meals তৈরি করে
- Cloud MySQL-এ SSL configuration support করে
- `npm run seed` command প্রদান করে

Seed command:

```bash
npm run seed
```

---

## ৩.১২ Cloud Database ও Deployment Support

Deployment preparation-এর জন্য:

- Database port environment support
- Database SSL support
- Seed script cloud database-compatible
- Backend start script
- Node engine specification
- Frontend production build Suspense fix

---

## ৪. গুরুত্বপূর্ণ Backend API

| Method | Endpoint | উদ্দেশ্য |
|---|---|---|
| GET | `/api/health` | Server health check |
| GET | `/api/db-check` | Database connection check |
| GET | `/api/meals` | User-এর date range meal list |
| PUT | `/api/meals/:date` | নির্দিষ্ট date-এর meal update |
| GET | `/api/meals/sheet` | Manager-এর live member meal sheet |

---

## ৫. প্রজেক্ট Structure

```text
smart-mess-hostel/
├── backend/
│   ├── db/
│   │   ├── schema.sql
│   │   └── seed.js
│   ├── src/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── utils/
│   │   ├── db.js
│   │   ├── server.js
│   │   └── socket.js
│   └── package.json
├── frontend/
│   └── smart-mess/
│       ├── app/
│       ├── lib/
│       └── package.json
├── docs/
├── README.md
└── .gitignore
```

---

## ৬. লোকাল Development চালানোর নির্দেশনা

### Backend চালানো

```bash
cd backend
npm install
npm run dev
```

Backend সাধারণত `http://localhost:5000`-এ চলে।

### Frontend চালানো

```bash
cd frontend/smart-mess
npm install
npm run dev
```

Frontend সাধারণত `http://localhost:3000`-এ চলে।

### Demo Data তৈরি

```bash
cd backend
npm run seed
```

---

## ৭. Git-এর গুরুত্বপূর্ণ Commit-ধারা

প্রজেক্টের মূল development progression:

1. Initial repository এবং README
2. Express backend এবং MySQL setup
3. Next.js frontend setup
4. Wrong frontend folder cleanup ও frontend rename
5. Database complete schema
6. Authentication, roles এবং tenant APIs
7. Frontend shell, login, register ও mess selection
8. Bangladesh-time helper
9. Meal API এবং cutoff check
10. Member meal on/off UI
11. Demo seed data
12. Cloud database port ও SSL support
13. Deployment start script
14. Next.js production build fix
15. Socket.io server
16. Manager live meal sheet API
17. Socket.io client
18. Manager My meals link
19. Live manager meal sheet UI

---

## ৮. বর্তমান Project Status

### সম্পন্ন

- Requirements ও README setup
- Database foundation
- Multi-mess tenant architecture
- Authentication ও authorization
- Member role এবং manager role
- Meal selection UI
- ৯ PM cutoff
- Meal update audit log
- Demo seed data
- Socket.io live update infrastructure
- Manager live meal sheet
- Cloud database support

### আংশিক বা পরবর্তী পর্যায়ে প্রয়োজন

- Bazar entry এবং bazar item UI/API
- Expense tracking
- Inventory UI
- Monthly hisab calculation
- Meal rate calculation
- Debt simplification
- Payment collection
- Settlement UI
- Hostel room এবং seat allocation UI
- Dispute resolution flow
- Notifications
- Analytics
- PDF reports
- PWA setup finalization
- Automated tests

---

## ৯. পরীক্ষার সাম্প্রতিক অন্তর্ভুক্ত অবস্থান

Repository-তে স্বয়ংক্রিয় test suite-এর জন্য backend এবং frontend scripts আছে, তবে backend-এর `test` script এখনো placeholder এবং frontend lint script আছে।

Live meal implementation-এর জন্য পরবর্তীতে অন্তত নিচের integration flow verify করা বাঞ্ছনীয়:

1. Member meal update করে
2. API meal record ও audit log update করে
3. Socket.io event emit হয়
4. Manager-এর current tenant room-এর client event receive করে
5. Meal table এবং totals refresh হয়
6. অন্য tenant-এর manager event receive করে না
7. ৯ PM cutoff-এর পরে update blocked হয়
8. Blocked tenant বা non-manager Socket.io connection disconnect হয়

---

## ১০. উপসংহার

Smart Mess & Hostel System এখন প্রাথমিক backend, database, authentication, tenant isolation, member meal system এবং real-time manager meal sheet পর্যন্ত এসেছে।

সবচেয়ে বড় গুরুত্বপূর্ণ ফলাফল হলো:

- Member নির্দিষ্ট cutoff-এর মধ্যে meal update করতে পারছে
- Meal changes audit log-এ recorded হচ্ছে
- Manager live meal sheet দেখতে পারছে
- Manager পরিবর্তন সরাসরি realtime feed-এ পাচ্ছে
- Different mess/tenant-এর data Socket.io tenant room দিয়ে isolated হচ্ছে

পরবর্তী development-এর logical priority হলো bazar entry, expense, monthly hisab এবং payment/settlement module।
