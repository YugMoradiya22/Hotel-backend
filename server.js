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

// 7. Contact Inquiries & VIP Newsletter Subscriptions
app.post("/api/contact", async (req, res) => {
  try {
    const { name, email, subject, message } = req.body || {};
    if (!name?.trim() || !email?.trim() || !message?.trim()) {
      return res.status(400).json({ success: false, message: "Name, email, and message are required" });
    }
    const doc = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      subject: subject?.trim() || "General Inquiry",
      message: message.trim(),
      createdAt: new Date()
    };
    await mongoose.connection.collection("contactmessages").insertOne(doc);
    res.status(201).json({ success: true, message: "Message received" });
  } catch (error) {
    console.error("Contact submit error:", error);
    res.status(500).json({ success: false, message: "Failed to save inquiry" });
  }
});

app.post("/api/subscribe", async (req, res) => {
  try {
    const { email } = req.body || {};
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!cleanEmail || !/\S+@\S+\.\S+/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: "Valid email is required" });
    }
    await mongoose.connection.collection("subscribers").updateOne(
      { email: cleanEmail },
      { $setOnInsert: { email: cleanEmail, createdAt: new Date() } },
      { upsert: true }
    );
    res.status(201).json({ success: true, message: "Subscribed successfully" });
  } catch (error) {
    console.error("Subscribe error:", error);
    res.status(500).json({ success: false, message: "Subscription failed" });
  }
});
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