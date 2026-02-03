# INCForms Dynamic Database & App Builder

## Architecture Overview (Step 1)
This project uses **Option A: Entity-Attribute-Value (EAV)** for dynamic tables. Instead of creating physical SQL tables for user-defined schemas, we store records in a generic `record` + `record_value` model and enforce data types, required fields, and unique constraints in the application layer. This approach minimizes migration risks and keeps runtime schema changes safe and flexible. The API translates meta-table/field definitions into runtime CRUD forms and lists, and the template designer uses metadata to map placeholders to record values.

## Folder Structure (Step 2)
```
/README.md
/server
  /prisma
    schema.prisma
    seed.js
  /src
    /middleware
      auth.js
    /routes
      auth.js
      meta-fields.js
      meta-menus.js
      meta-relations.js
      meta-tables.js
      meta-types.js
      records.js
      reports.js
      templates.js
      users.js
    index.js
    utils.js
  package.json
/client
  /assets
    styles.css
  /js
    app.js
  index.html
```

## Setup
### Prerequisites
- Node.js 18+
- PostgreSQL 13+

### Configure Environment
Create a `.env` file inside `/server`:
```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/incforms"
JWT_SECRET="super-secret-key"
PORT=4000
```

### Install Dependencies
```
cd server
npm install
```

### Database Migrations & Seed
```
npx prisma migrate dev --name init
npm run prisma:seed
```

### Run the Server
```
npm run dev
```
The server serves the client SPA from `/client`.

## Default Admin Credentials (Local Only)
- Email: `admin@example.com`
- Password: `admin123!`

## Key API Endpoints
- Auth: `POST /api/auth/login`, `GET /api/auth/me`
- Users/Roles: `GET/POST/PUT/DELETE /api/users`
- Meta: `/api/meta/tables`, `/api/meta/fields`, `/api/meta/types`, `/api/meta/relations`, `/api/meta/menus`
- Records: `GET/POST/PUT/DELETE /api/records/:tableId`
- Reports: `GET/POST/PUT/DELETE /api/reports`, `POST /api/reports/:id/run`
- Templates: `GET/POST/PUT/DELETE /api/templates`, `GET /api/templates/:id/preview`

## Pages
- `/login`
- `/`
- `/admin`
- `/t/:tableId/list`
- `/t/:tableId/new`
- `/t/:tableId/:recordId`
- `/t/:tableId/:recordId/edit`
- `/templates`
- `/templates/:templateId/designer`
- `/templates/:templateId/preview`

## Known Limitations
- Report builder filtering is basic (string contains).
- Template preview supports simple `{{field}}` placeholders; relationship rendering is minimal.
- Client uses a lightweight SPA router (history-based) for required paths.

## Quick Test Steps (Step 5)
1. Run migrations and seed.
2. Login as the default admin.
3. Create a table and fields in Admin.
4. Add records from the table list view.
5. Build a report and run it from the homepage.
6. Create a template and design it in the drag-drop editor.
