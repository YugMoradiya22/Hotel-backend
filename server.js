require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const app = express();
const roomRoutes = require("./routes/roomListing");
app.use(cors());
app.use(express.json());

// 🔌 MongoDB Atlas connection
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Atlas connected"))
  .catch(err => console.error("MongoDB connection error:", err));

// --- ROUTES CONFIGURATION ---

// 1. Auth Routes (Existing)
const authRoutes = require("./routes/auth");
app.use("/api/auth", authRoutes);

// 2. Room Routes
app.use("/api/rooms", roomRoutes);

// 3. Admin Routes
const adminRoutes = require("./routes/admin");
app.use("/api/admin", adminRoutes);

// 4. Staff Routes
const staffRoutes = require("./routes/staff");
app.use("/api/staff", staffRoutes);

// 5. Booking & Stock Routes
const bookingRoutes = require("./routes/bookings");
app.use("/api/bookings", bookingRoutes);

// 6. Cloud Image Upload Routes (Cloudinary)
const uploadRoutes = require("./routes/upload");
app.use("/api/upload", uploadRoutes);
// ----------------------------

app.get("/", (req, res) => {
  res.send("Backend is running");
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`❌ Port ${PORT} is already in use by another process. Please close it or set another PORT in .env.`);
  } else {
    console.error("Server error:", err);
  }
});