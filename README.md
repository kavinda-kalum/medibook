# MediBook – Hospital Appointment Management System

A full-stack hospital website and appointment system.

```
Frontend (HTML / CSS / JS)  →  Backend (Node.js + Express)  →  MongoDB Atlas
   GitHub Pages  (docs/)          Render – free  (server/)        Atlas – free
```

## Features

| Who | What they can do |
|---|---|
| **Visitor (guest)** | Browse doctors, **book without an account** (name + phone), get a Booking ID, **track or cancel** the booking on *Track Booking* |
| **Patient** | Create an account, book appointments, see/cancel bookings, prescriptions (printable), medical record, notifications |
| **Reception** | See **all bookings with customer details** (name, phone, email, age, gender, guest/registered), confirm, **check in**, cancel, print booking slip, add **walk-in bookings**, register patients, view patient records |
| **Doctor** | Today's schedule, confirm/cancel, **write prescriptions**, my patients and their records |
| **Admin** | Dashboard & charts, **add / edit / delete doctors with photo upload**, schedules & fees, all appointments, patients, staff accounts (reception/admin), **load or delete demo data** |

Other details:
- Time slots are generated from each doctor's working days and hours, and already-booked slots are disabled.
- Notifications are sent between patient, doctor, reception and admin. The bell icon updates every 30 seconds.
- Doctor photos are stored in MongoDB (resized in the browser to about 600px), so they survive Render restarts.
- All demo records are marked `isDemo`. **Admin → Dashboard → Delete all demo data** removes them and keeps your real data.

## Project structure

```
medibook/
├── docs/                ← FRONTEND (GitHub Pages serves this folder)
│   ├── index.html       home page          ├── doctors.html   find a doctor
│   ├── book.html        booking            ├── track.html     guest booking lookup
│   ├── login.html / register.html
│   ├── patient.html / doctor.html / reception.html / admin.html   dashboards
│   ├── css/style.css
│   ├── js/config.js     ← put your Render URL here
│   ├── js/core.js       API calls, login session, layouts
│   ├── js/shared.js     booking widget, bookings table, prescriptions…
│   ├── js/pages/*.js    one file per dashboard
│   └── assets/img/      photos
└── server/              ← BACKEND (Render runs this folder)
    ├── src/server.js
    ├── src/models/      User, Doctor, Appointment, Prescription, Notification
    ├── src/routes/      auth, doctors, appointments, prescriptions, users, notifications, admin
    ├── src/demo.js      demo data + first admin account
    └── .env.example
```

## 1. Run it on your computer

You need **Node.js 18+** and a MongoDB database: either a free Atlas cluster (step 2A below) or MongoDB Community Server installed locally.

```bash
cd server
cp .env.example .env        # then edit .env (MONGO_URI, JWT_SECRET)
npm install
npm run seed                # creates the admin + demo data (optional)
npm run dev                 # API on http://localhost:5000
```

Open the frontend with VS Code **Live Server** (right-click `docs/index.html` → *Open with Live Server*). It runs on port 5500 and automatically uses `http://localhost:5000` as the API.

**Demo logins** (after `npm run seed`, or *Load demo data* in the admin panel):

| Role | Email | Password |
|---|---|---|
| Admin | admin@medibook.lk | admin123 |
| Reception | reception@medibook.lk | reception123 |
| Doctor | nimal@medibook.lk | doctor123 |
| Patient | kamal@example.com | patient123 |

> The admin account is created automatically the first time the server starts, using `ADMIN_EMAIL` and `ADMIN_PASSWORD`. **Change the password in Settings after you log in.**

## 2. Deploy

### A. MongoDB Atlas (database)
1. Go to <https://cloud.mongodb.com> and create a **free M0 cluster**.
2. **Database Access** → add a database user (username and password).
3. **Network Access** → add IP `0.0.0.0/0`. Render's IP address changes, so this allows it to connect.
4. **Connect → Drivers** → copy the connection string. Put your password in it and add `/medibook` before the `?`. This is your `MONGO_URI`.

### B. Render (backend)
1. Push this project to GitHub.
2. On <https://render.com>: **New → Web Service** → pick your repo.
3. Settings:
   - Root Directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: **Free**
4. **Environment** variables:
   - `MONGO_URI` (from step A)
   - `JWT_SECRET` (any long random text)
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD`
   - `CLIENT_ORIGIN`: `https://YOUR-USERNAME.github.io`
5. Deploy. Your API URL looks like `https://medibook-api.onrender.com`. Check that `/api/health` returns `{"ok":true,"db":true}`.

> The free Render plan sleeps after 15 minutes without traffic. The first request after that takes about 30–60 seconds.

### C. GitHub Pages (frontend)
1. In `docs/js/config.js`, set `RENDER_URL` to your Render URL, then commit and push.
2. In your GitHub repo: **Settings → Pages → Deploy from a branch → `main` / `/docs`**.
3. The site goes live at `https://YOUR-USERNAME.github.io/REPO-NAME/`.
4. Log in as admin → **Load demo data** to try it, or **Delete all demo data** and add your real doctors.

## Photos
The photos in `docs/assets/img/` are small previews. For sharp images, export them full-size from the Figma file: select the photo → **Export** → JPG. Replace the files using the same names (`hero-care.jpg`, `hero-doctor.jpg`, `hospital.jpg`, `dr-*.jpg`). Doctors you add in the admin panel use the photo you upload there.

## API overview
| Method | Endpoint | Who |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | public |
| GET/PUT | `/api/auth/me`, PUT `/api/auth/password` | logged in |
| GET | `/api/doctors`, `/api/doctors/:id`, `/api/doctors/:id/slots?date=` | public |
| POST/PUT/DELETE | `/api/doctors(/:id)` | admin |
| POST | `/api/appointments` | guest, patient, reception, admin |
| GET | `/api/appointments/lookup?ref=&phone=`, POST `/lookup/cancel` | guest |
| GET | `/api/appointments/mine` | patient |
| GET | `/api/appointments?date=&status=&doctor=&q=` | doctor (own), reception, admin |
| PATCH | `/api/appointments/:id/status` | patient (cancel), doctor, reception, admin |
| POST/GET | `/api/prescriptions`, `/api/prescriptions/mine` | doctor / patient |
| GET/POST | `/api/users/patients`, `/api/users/patients/:id` | doctor, reception, admin |
| GET/POST/DELETE | `/api/users/staff`, `/api/users/:id` | admin |
| GET/POST | `/api/notifications`, `/api/notifications/read-all` | logged in |
| GET, POST/DELETE | `/api/admin/stats`, `/api/admin/demo-data` | admin |

## Tech
HTML5, CSS3, vanilla JavaScript (Fetch API), Bootstrap Icons, Poppins · Node.js, Express 5, Mongoose 9, JWT, bcrypt, express-rate-limit · MongoDB Atlas · GitHub Pages · Render.
