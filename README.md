# RoyalPark Hotel & Resort - Backend API

RESTful backend server for the **RoyalPark Hotel Management System**, built with **Node.js**, **Express**, **MongoDB Atlas (Mongoose)**, and **Cloudinary**. It powers user & Google OAuth authentication, suite inventory and real-time room stock, bookings with a 24-hour cancellation policy, Seasonal Privileges VIP subscriber discounts, contact inquiries, staff operations, admin management, and cloud image uploads.

---

## Live Backend URL
- **Render API:** https://royalpark-hotel-backend.onrender.com/
- **Health Check:** https://royalpark-hotel-backend.onrender.com/api/health

---

## Tech Stack
- **Node.js & Express (`^4.22.1`)** - HTTP server and REST API routing
- **MongoDB Atlas & Mongoose (`^9.0.1`)** - Cloud database storage (`hotelDB`)
- **JSON Web Tokens (`jsonwebtoken`) & `bcryptjs`** - Authentication and password hashing
- **Google OAuth 2.0 Verification** - ID token / access token verification for Google Sign-In
- **Cloudinary (`^2.11.0`) & Multer (`^2.5.0`)** - Memory-buffered cloud image uploads
- **CORS & Dotenv** - Cross-origin requests and environment configuration

---

## Folder Structure

```text
backend/
├── models/
│   ├── RoomListing.js     # Room schema mapped to the "rooms" collection
│   └── User.js            # User schema (local email/password & Google OAuth)
├── routes/
│   ├── admin.js           # Admin overview, users, bookings, rooms, messages
│   ├── auth.js            # Register, login, and Google Sign-In
│   ├── bookings.js        # Bookings, real-time stock, 24h cancellation, VIP discount
│   ├── roomListing.js     # Public room listings CRUD
│   ├── staff.js           # Staff overview, housekeeping board, tasks, arrivals
│   └── upload.js          # Cloudinary single & multiple image upload endpoints
├── .env.example           # Environment variables template
├── .gitignore
├── package.json
├── server.js              # Express entry point & MongoDB Atlas connection
└── README.md
```

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/hotelDB
JWT_SECRET=your_jwt_secret_key

# Cloudinary Cloud Image Storage
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# Google OAuth 2.0 (Web Client ID)
GOOGLE_CLIENT_ID=your_google_oauth_client_id.apps.googleusercontent.com

# Seasonal Privileges VIP Discount Percentage (default: 30)
VIP_DISCOUNT_PERCENT=30
```

---

## Running Locally

```bash
npm install
npm start
# or for development with nodemon:
npm run dev
```

The server listens on `http://localhost:5000` (or `process.env.PORT`).

---

## API Endpoints

### Health & General
- `GET /api/health` - Check server health status
- `POST /api/contact` - Save a guest inquiry to `contactmessages`
- `POST /api/subscribe` - Register an email in `subscribers` for the VIP Seasonal Privileges discount
- `GET /api/subscribe/check?email=...` - Check if an email has an active VIP discount

### Authentication (`/api/auth`)
- `POST /api/auth/register` - Register a customer account
- `POST /api/auth/login` - Sign in with email and password (supports users and `staffs`)
- `GET /api/auth/google/config` - Retrieve configured Google Client ID
- `POST /api/auth/google` - Verify Google Sign-In credential/token and issue JWT

### Rooms (`/api/rooms`)
- `GET /api/rooms` - Get all active rooms
- `POST /api/rooms` - Create a room listing
- `PUT /api/rooms/:id` - Update a room listing
- `DELETE /api/rooms/:id` - Delete a room listing

### Bookings (`/api/bookings`)
- `GET /api/bookings` - List all bookings
- `GET /api/bookings/stock` - Get real-time available room counts per suite
- `POST /api/bookings` - Create a booking (enforces customer role, stock check, and VIP subscriber discount)
- `PUT /api/bookings/:id/cancel` - Cancel a booking (enforces 24-hour check-in policy and restores stock)

### Admin (`/api/admin`)
- `GET /api/admin/overview` - Dashboard totals and revenue
- `GET /api/admin/users` - List registered users
- `PUT /api/admin/users/:id/toggle-status` - Block or unblock a user
- `PUT /api/admin/users/:id/role` - Switch user role (`admin` / `user`)
- `GET /api/admin/bookings` - List all bookings
- `PUT /api/admin/bookings/:id/status` - Update booking or payment status
- `GET /api/admin/rooms` - List all rooms
- `POST /api/admin/rooms` - Add a new room
- `DELETE /api/admin/rooms/:id` - Delete a room
- `GET /api/admin/messages` - List guest contact messages
- `DELETE /api/admin/messages/:id` - Delete a contact message

### Staff (`/api/staff`)
- `GET /api/staff/overview` - Operational metrics
- `GET /api/staff/tasks` - List operational tasks (auto-seeds defaults if empty)
- `POST /api/staff/tasks` - Create a task
- `PUT /api/staff/tasks/:id/status` - Update task status
- `DELETE /api/staff/tasks/:id` - Delete a task
- `GET /api/staff/rooms` - Housekeeping room board
- `PUT /api/staff/rooms/:id/housekeeping` - Update room housekeeping status
- `GET /api/staff/arrivals` - View guest arrivals
- `GET /api/staff/list` - List staff directory

### Cloud Uploads (`/api/upload`)
- `GET /api/upload/status` - Check Cloudinary configuration status
- `POST /api/upload` - Upload a single image (`image` or `file` field) to Cloudinary
- `POST /api/upload/multiple` - Upload up to 6 images (`images` field) to Cloudinary
- `DELETE /api/upload/:publicId` - Remove an image from Cloudinary

---

## Live Links & Repositories
- **Live Backend API (Render):** https://royalpark-hotel-backend.onrender.com/
- **Backend GitHub Repository:** https://github.com/YugMoradiya22/Hotel-backend
- **Live Frontend Website (Netlify):** https://royalpark-hotel-restaurant.netlify.app/
- **Frontend GitHub Repository:** https://github.com/YugMoradiya22/Hotel-Fronted

---

## Author

**Yug Moradiya**
- GitHub: [@YugMoradiya22](https://github.com/YugMoradiya22)
