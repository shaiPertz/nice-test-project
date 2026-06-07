# Kanban Task Manager — Job Interview Project (3-hour MVP)

## Context
פרויקט לראיון עבודה עם מגבלת זמן של 3 שעות. המטרה: אפליקציה פונקציונלית ומרשימה שמדגימה יכולות Full-Stack עם Angular + Node/Express + MongoDB. הפוקוס הוא על קוד נקי, ארכיטקטורה ברורה, ו-UX חלק — לא על features רבים.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Angular 17+ (Standalone Components) + Angular Material + Angular CDK |
| Backend | Node.js + Express + TypeScript |
| Database | MongoDB + Mongoose |
| Auth | JWT (Access Token בלבד — ללא Refresh לחסוך זמן) |
| Unit Tests | Jest — Backend (supertest + mongodb-memory-server) + Frontend (jest-preset-angular) |
| E2E Tests | Playwright |
| Structure | Monorepo — תיקיית `client/` ו-`server/` תחת root אחד |

---

## מבנה הפרויקט

```
kanban-app/
├── client/                   # Angular app
│   ├── src/app/
│   │   ├── core/
│   │   │   ├── services/     # auth.service.ts, task.service.ts, user.service.ts (State+Filters עם Signals)
│   │   │   ├── auth/         # auth.guard.ts, auth.interceptor.ts
│   │   │   └── models/       # task.model.ts, user.model.ts
│   │   ├── features/
│   │   │   ├── auth/         # LoginComponent, RegisterComponent
│   │   │   └── board/        # BoardComponent, FilterBarComponent, TaskCardComponent, TaskDialogComponent
│   │   └── app.routes.ts
│   ├── src/app/**/*.spec.ts  # Jest unit tests (jest-preset-angular)
│   ├── jest.config.ts
│   └── package.json
├── server/                   # Express app
│   ├── src/
│   │   ├── models/           # Task.model.ts, User.model.ts
│   │   ├── routes/           # auth.routes.ts, tasks.routes.ts
│   │   ├── middleware/        # auth.middleware.ts
│   │   └── index.ts
│   ├── src/**/*.test.ts      # Jest unit + integration tests
│   ├── jest.config.ts
│   └── package.json
├── e2e/                      # Playwright tests
│   ├── auth.spec.ts
│   ├── board.spec.ts
│   └── playwright.config.ts
└── README.md
```

---

## שלב 1 — Project Setup (20 דקות)

1. `mkdir kanban-app && cd kanban-app`
2. `ng new client --routing --style=scss --standalone`
3. `cd client && ng add @angular/material && ng add @angular/cdk`
4. **הסר Karma, הוסף Jest לאנגולאר:**
   ```
   npm uninstall karma karma-chrome-launcher karma-coverage karma-jasmine karma-jasmine-html-reporter
   npm i -D jest jest-preset-angular @types/jest
   ```
   צור `client/jest.config.ts` עם preset `jest-preset-angular` ו-`setupFilesAfterFramework: ['setup-jest.ts']`
5. `mkdir server && cd server && npm init -y`
   ```
   npm i express mongoose jsonwebtoken bcryptjs cors dotenv
   npm i -D typescript ts-node @types/express @types/node nodemon jest ts-jest supertest @types/supertest mongodb-memory-server
   ```
6. צור `server/jest.config.ts` עם `preset: 'ts-jest'`
7. **הוסף Playwright בתיקיית ה-root:**
   ```
   npm init playwright@latest e2e -- --lang=ts --quiet
   ```
8. צור `server/tsconfig.json`, `server/nodemon.json`
9. הוסף סקריפטים ב-`package.json` של root: `dev`, `test:server`, `test:client`, `test:e2e`

---

## שלב 2 — Backend: Models & API (40 דקות)

### Mongoose Models

**User.model.ts**
- `email: String (unique, required)`
- `password: String (hashed, required)`
- `name: String (required)`

**Task.model.ts**
- `title: String (required)`
- `description: String`
- `status: enum ['todo', 'in-progress', 'in-review', 'done'] (default: 'todo')`
- `priority: enum ['low', 'medium', 'high'] (default: 'medium')`
- `labels: [String]`
- `assignee: ObjectId ref User` (מי אחראי למשימה — מקור לפילטר לפי user)
- `order: Number` (לשמירת סדר בגרירה)
- `createdBy: ObjectId ref User`
- `createdAt: Date`

> **לוח משותף**: כל המשתמשים רואים את אותו לוח. `GET /api/tasks` מחזיר את **כל** המשימות (לא מסונן לפי משתמש), עם `assignee` ו-`createdBy` populated (name + email). זה מה שמאפשר פילטר לפי assignee.

### REST Endpoints

**Auth Routes** (`/api/auth`)
- `POST /register` — hash password עם bcrypt, החזר JWT
- `POST /login` — אמת credentials, החזר JWT
- `GET /me` — [protected] החזר פרטי משתמש

**Users Routes** (`/api/users`) — protected
- `GET /` — רשימת כל המשתמשים (`_id` + `name` בלבד) — מזין את dropdown ה-Assignee ואת פילטר ה-user

**Tasks Routes** (`/api/tasks`) — כולם protected עם auth middleware
- `GET /` — **כל** המשימות בלוח (לוח משותף), עם `assignee`+`createdBy` populated. תומך ב-query params אופציונליים: `?status=done&assignee=<userId>` לסינון בצד השרת
- `POST /` — צור משימה חדשה (כולל `assignee`)
- `PUT /:id` — עדכן משימה (כולל שינוי status לגרירה ו-assignee)
- `DELETE /:id` — מחק משימה
- `PATCH /reorder` — עדכן `order` של מספר משימות בבת-אחת (לאחר drag & drop)

> **הערה על הפילטרים**: הסינון יתבצע **בצד הלקוח** דרך computed signals (מהיר ו-reactive), אבל ה-API גם תומך ב-query params — מדגים גמישות בראיון.

---

## שלב 3 — Frontend: Angular (65 דקות)

### Core Services (`core/services/`)

ארכיטקטורת services מרוכזת — ה-components לא קוראים ל-HttpClient ישירות, אלא דרך ה-services בלבד (separation of concerns).

- **AuthService** (`core/services/auth.service.ts`)
  - `login()` / `register()` / `logout()` — קריאות HTTP + שמירת JWT ב-localStorage
  - `currentUser = signal<User | null>(...)` ו-`isAuthenticated = computed(() => !!currentUser())`
  - `token()` getter לקריאה מ-localStorage

- **TaskService** (`core/services/task.service.ts`) — **מקור האמת ל-state + פילטרים עם Angular Signals**
  - `private tasks = signal<Task[]>([])` — ה-state הפנימי (כל המשימות)
  - **Filter signals**: `assigneeFilter = signal<string | null>(null)` ו-`hiddenStatuses = signal<Set<string>>(new Set())`
  - `filteredTasks = computed(...)` — מחיל את `assigneeFilter` על `tasks()`
  - `tasksByStatus = computed(...)` — מקבץ את `filteredTasks()` לפי status, ומדלג על עמודות ב-`hiddenStatuses()`
  - `loadTasks()` — GET ומאכלס את ה-signal
  - `createTask()` / `updateTask()` / `deleteTask()` — קריאות HTTP + עדכון אופטימי של ה-signal
  - `moveTask(taskId, newStatus, newOrder)` — לאחר drag & drop: עדכון signal מיידי + `PUT`/`reorder()` ל-API
  - `setAssigneeFilter(userId)` / `toggleStatus(status)` — מעדכנים את ה-filter signals

- **UserService** (`core/services/user.service.ts`)
  - `users = signal<User[]>([])` + `loadUsers()` — GET `/api/users` למילוי dropdown ה-Assignee ופילטר ה-user

- **AuthInterceptor** (`core/auth/auth.interceptor.ts`) — functional interceptor שמוסיף `Authorization: Bearer <token>` לכל בקשה
- **AuthGuard** (`core/auth/auth.guard.ts`) — functional `CanActivateFn` שמגן על route של ה-board

> **למה Signals**: הפילטרים הם `signal`-ים, וה-`tasksByStatus` הוא `computed` שתלוי בהם. ברגע שהמשתמש בוחר assignee או מסתיר עמודה — הלוח מתעדכן אוטומטית ללא קוד נוסף. זה היתרון הגדול של Signals וזה מרשים להדגמה בראיון.

### Features

**Auth Feature** (20 דקות)
- `LoginComponent` — Angular Material form עם `mat-card`, validation
- `RegisterComponent` — אותו סגנון

**Board Feature** (55 דקות)

`FilterBarComponent` — סרגל פילטרים מעל הלוח:
- **פילטר Assignee**: `mat-select` עם רשימת המשתמשים מ-`UserService` + אופציית "All Users". בבחירה קורא ל-`taskService.setAssigneeFilter(userId)`
- **פילטר Status**: קבוצת `mat-chip` / `mat-checkbox` (אחד לכל עמודה) להצגה/הסתרה של עמודות. קורא ל-`taskService.toggleStatus(status)`
- כפתור "Clear Filters" לאיפוס

`BoardComponent` — הלוח הראשי:
- מציג את `FilterBarComponent` למעלה
- מרנדר עמודות מתוך `tasksByStatus()` computed — **עמודות מוסתרות לא מוצגות אוטומטית** (תלוי ב-`hiddenStatuses` signal)
- שימוש ב-`cdkDropList` + `cdkDrag` מ-Angular CDK, `cdkDropListGroup` לחיבור בין העמודות
- בעת drop: קרא ל-`TaskService.moveTask()`
- כפתור "Add Task" בכל עמודה
- **תגית ספירה** בכל עמודה (כמה משימות אחרי הסינון)

`TaskCardComponent` — כרטיס בודד:
- כותרת, תיאור קצר, תג Priority (צבע: red/orange/green), labels כ-chips
- **avatar/שם ה-Assignee** (מודגש כשפילטר ה-user פעיל)
- כפתורי Edit / Delete

`TaskDialogComponent` — `MatDialog` לפתיחת form ליצירה/עריכה:
- שדות: title, description, priority (mat-select), **assignee (mat-select מרשימת המשתמשים)**, labels (mat-chip-grid)
- שמירה עם validation

### Routing
```
/login        → LoginComponent
/register     → RegisterComponent
/board        → BoardComponent [AuthGuard]
/             → redirect to /board
```

---

## שלב 4 — Jest Tests (25 דקות)

### Backend Tests (`server/src/**/*.test.ts`)

**auth.test.ts** — integration tests עם `mongodb-memory-server` + `supertest`:
```typescript
// POST /api/auth/register — יצירת משתמש חדש מחזיר 201 + token
// POST /api/auth/login — credentials נכונים מחזירים token
// POST /api/auth/login — password שגוי מחזיר 401
// GET /api/auth/me — ללא token מחזיר 401
```

**tasks.test.ts** — integration tests:
```typescript
// POST /api/tasks — יצירת task עם token תקין (כולל assignee)
// GET /api/tasks — מחזיר את כל ה-tasks בלוח עם assignee populated
// GET /api/tasks?status=done — מסנן לפי סטטוס
// GET /api/tasks?assignee=<userId> — מסנן לפי assignee
// PUT /api/tasks/:id — עדכון status
// DELETE /api/tasks/:id — מחיקה מוחלטת
```

כל test file: `beforeAll` — חיבור ל-MongoMemoryServer, `afterAll` — סגירה.

### Frontend Tests (`client/src/app/**/*.spec.ts`)

**auth.service.spec.ts** — unit test עם `HttpClientTestingModule`:
```typescript
// login() שולח POST ושומר token ב-localStorage
// logout() מוחק את ה-token
// isAuthenticated מחזיר true/false בהתאם
```

**task.service.spec.ts** — הלב של הלוגיקה:
```typescript
// tasksByStatus מקבץ נכון לפי 4 הסטטוסים
// setAssigneeFilter מסנן את filteredTasks ל-assignee הנבחר
// toggleStatus מסתיר/מציג עמודה ב-tasksByStatus
```

**task-card.component.spec.ts**:
```typescript
// רנדור כותרת, priority ו-assignee נכונים
// emit של delete בלחיצה על כפתור Delete
```

---

## שלב 5 — Playwright E2E Tests (20 דקות)

קובץ `playwright.config.ts` בroot: baseURL: `http://localhost:4200`, webServer שמריץ Angular.

**e2e/auth.spec.ts**:
```typescript
// register → redirect לboard
// login עם פרטים נכונים → board מוצג
// login עם פרטים שגויים → error message
// גישה ל/board ללא login → redirect ל-/login
```

**e2e/board.spec.ts**:
```typescript
// יצירת task חדש עם assignee — מופיע בעמודת TODO
// עריכת task — title מתעדכן בכרטיס
// מחיקת task — נעלם מהלוח
// drag task מ-TODO ל-IN PROGRESS — מופיע בעמודה הנכונה
// פילטר Assignee — מציג רק את ה-tasks של המשתמש הנבחר
// פילטר Status — הסתרת עמודת Done מעלימה אותה מהלוח
```

---

## שלב 6 — חיבור ו-Polish (15 דקות)

- הגדר `environment.ts` עם `apiUrl: 'http://localhost:3000/api'`
- הוסף `provideHttpClient(withInterceptors([authInterceptor]))` ב-`app.config.ts`
- Loading spinner עם `MatProgressSpinnerModule`
- Error handling עם `MatSnackBar`
- הוסף `README.md` עם הוראות הרצה + פקודות test (חשוב לראיון!)
- בדוק Drag & Drop end-to-end

---

## סדר עדיפויות תחת לחץ זמן

אם נגמר הזמן — חתוך לפי הסדר הזה:
1. **חובה**: Kanban board עם Drag & Drop + CRUD + MongoDB
2. **חובה**: Auth (Login/Register + JWT guard)
3. **חובה**: פילטרים (Assignee + Status) — דרישה מפורשת
4. **חובה**: Jest tests לbackend (auth + tasks)
5. **רצוי**: Labels ו-Priority colors + Jest ל-TaskService (כולל בדיקת פילטרים)
6. **אופציונלי**: Playwright E2E (רק אם יש זמן)
7. **אופציונלי**: Reorder persistence (שמור order ב-DB)

---

## Verification

1. `cd server && npm run dev` — שרת עולה על פורט 3000
2. `cd client && ng serve` — Angular עולה על פורט 4200
3. Register → Login → צור משימות → גרור בין עמודות → רענן דף (נתונים נשמרים)
4. בדוק ש-route `/board` מנתב ל-login ללא token
5. בדוק CRUD: צור, ערוך, מחק משימה
6. **בדוק פילטר Assignee**: בחר משתמש → רק המשימות שלו מוצגות
7. **בדוק פילטר Status**: הסתר עמודה → היא נעלמת; הצג מחדש → חוזרת
8. `cd server && npm test` — כל טסטי Jest עוברים
9. `cd client && npm test` — טסטי Angular עוברים
10. `npx playwright test` מ-root — E2E flows עוברים (דורש שני השרתים פעילים)

---

## סיכום זמנים

| שלב | זמן |
|-----|-----|
| Setup (כולל Jest + Playwright) | 20 דק' |
| Backend + API | 40 דק' |
| Frontend Angular | 55 דק' |
| Jest Tests (Backend + Frontend) | 25 דק' |
| Playwright E2E | 20 דק' |
| חיבור + Polish | 15 דק' |
| **סה"כ** | **~175 דקות (~3 שעות)** |

> **אסטרטגיה**: כתוב את הטסטים **במקביל** לקוד (TDD-light) — לא בסוף. Backend route → Jest test מיד. זה גם מדגים best practices לראיון.
