const express = require("express");
const mongoose = require("mongoose");
const { ObjectId } = mongoose.Types;
const router = express.Router();

// Helper to get collections safely
const getCol = (name) => mongoose.connection.collection(name);

/* ================= 1. OVERVIEW & STATS ================= */
router.get("/overview", async (req, res) => {
  try {
    const usersCount = await getCol("users").countDocuments();
    const roomsCount = await getCol("rooms").countDocuments();
    const bookingsCount = await getCol("bookings").countDocuments();
    const messagesCount = await getCol("contactmessages").countDocuments();

    // Calculate revenue from bookings
    const revenueAgg = await getCol("bookings").aggregate([
      { $match: { totalAmount: { $exists: true, $ne: null } } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } }
    ]).toArray();

    const totalRevenue = revenueAgg[0]?.total || 14500;

    res.json({
      success: true,
      stats: {
        totalUsers: usersCount,
        totalRooms: roomsCount,
        totalBookings: bookingsCount,
        totalMessages: messagesCount,
        totalRevenue
      }
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    res.status(500).json({ success: false, message: "Error fetching stats" });
  }
});

/* ================= 2. USERS MANAGEMENT ================= */
router.get("/users", async (req, res) => {
  try {
    const users = await getCol("users")
      .find({}, { projection: { password: 0 } })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ success: true, users });
  } catch (error) {
    console.error("Admin fetch users error:", error);
    res.status(500).json({ success: false, message: "Error fetching users" });
  }
});

// Toggle User Active / Blocked Status
router.put("/users/:id/toggle-status", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }
    const user = await getCol("users").findOne({ _id: new ObjectId(id) });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const newStatus = user.isActive === false ? true : false;
    await getCol("users").updateOne(
      { _id: new ObjectId(id) },
      { $set: { isActive: newStatus, updatedAt: new Date() } }
    );

    res.json({ success: true, message: `User status updated to ${newStatus ? 'Active' : 'Blocked'}`, isActive: newStatus });
  } catch (error) {
    console.error("Toggle user error:", error);
    res.status(500).json({ success: false, message: "Error updating user status" });
  }
});

// Update User Role (admin / user)
router.put("/users/:id/role", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }
    const { role } = req.body;
    if (!["admin", "user"].includes(role)) {
      return res.status(400).json({ success: false, message: "Invalid role" });
    }

    await getCol("users").updateOne(
      { _id: new ObjectId(id) },
      { $set: { role, updatedAt: new Date() } }
    );

    res.json({ success: true, message: `Role updated to ${role}` });
  } catch (error) {
    console.error("Update role error:", error);
    res.status(500).json({ success: false, message: "Error updating role" });
  }
});

/* ================= 3. BOOKINGS MANAGEMENT ================= */
router.get("/bookings", async (req, res) => {
  try {
    const bookings = await getCol("bookings")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ success: true, bookings });
  } catch (error) {
    console.error("Admin fetch bookings error:", error);
    res.status(500).json({ success: false, message: "Error fetching bookings" });
  }
});

// Update Booking Status
router.put("/bookings/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { bookingStatus, paymentStatus } = req.body;

    const updateFields = { updatedAt: new Date() };
    if (bookingStatus) updateFields.bookingStatus = bookingStatus;
    if (paymentStatus) updateFields.paymentStatus = paymentStatus;

    const filter = ObjectId.isValid(id)
      ? { _id: new ObjectId(id) }
      : { bookingId: id };

    const result = await getCol("bookings").updateOne(
      filter,
      { $set: updateFields }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    res.json({ success: true, message: "Booking updated successfully" });
  } catch (error) {
    console.error("Update booking error:", error);
    res.status(500).json({ success: false, message: "Error updating booking" });
  }
});

/* ================= 4. ROOMS MANAGEMENT ================= */
router.get("/rooms", async (req, res) => {
  try {
    const rooms = await getCol("rooms")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ success: true, rooms });
  } catch (error) {
    console.error("Admin fetch rooms error:", error);
    res.status(500).json({ success: false, message: "Error fetching rooms" });
  }
});

// Add New Room
router.post("/rooms", async (req, res) => {
  try {
    const { title, roomType, pricePerNight, capacity, description, images, amenities, status } = req.body;

    const newRoom = {
      title: title || "Royal Luxury Suite",
      description: description || "Exquisite oceanfront suite with private terrace.",
      roomType: roomType || "Suite",
      pricePerNight: Number(pricePerNight) || 450,
      capacity: Number(capacity) || 2,
      images: images && images.length ? images : [
        "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80"
      ],
      amenities: amenities && amenities.length ? amenities : ["Ocean View", "Private Jacuzzi", "Butler Service", "Free Wi-Fi"],
      status: status || "Available",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await getCol("rooms").insertOne(newRoom);
    res.status(201).json({ success: true, message: "Room created successfully", room: { _id: result.insertedId, ...newRoom } });
  } catch (error) {
    console.error("Admin add room error:", error);
    res.status(500).json({ success: false, message: "Error adding room" });
  }
});

// Delete Room
router.delete("/rooms/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid room ID" });
    }
    await getCol("rooms").deleteOne({ _id: new ObjectId(id) });
    res.json({ success: true, message: "Room deleted successfully" });
  } catch (error) {
    console.error("Admin delete room error:", error);
    res.status(500).json({ success: false, message: "Error deleting room" });
  }
});

/* ================= 5. CONTACT MESSAGES ================= */
router.get("/messages", async (req, res) => {
  try {
    const messages = await getCol("contactmessages")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ success: true, messages });
  } catch (error) {
    console.error("Admin fetch messages error:", error);
    res.status(500).json({ success: false, message: "Error fetching messages" });
  }
});

// Delete Message
router.delete("/messages/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid message ID" });
    }
    await getCol("contactmessages").deleteOne({ _id: new ObjectId(id) });
    res.json({ success: true, message: "Message deleted successfully" });
  } catch (error) {
    console.error("Admin delete message error:", error);
    res.status(500).json({ success: false, message: "Error deleting message" });
  }
});

module.exports = router;
