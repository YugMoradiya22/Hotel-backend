const express = require("express");
const mongoose = require("mongoose");
const { ObjectId } = mongoose.Types;
const router = express.Router();

const getCol = (name) => mongoose.connection.collection(name);

/* ================= 1. STAFF OVERVIEW ================= */
router.get("/overview", async (req, res) => {
  try {
    const tasksCount = await getCol("tasks").countDocuments({ status: { $ne: "Completed" } });
    const completedTasksCount = await getCol("tasks").countDocuments({ status: "Completed" });
    const roomsCount = await getCol("rooms").countDocuments();
    const staffCount = await getCol("staffs").countDocuments();

    // Check-ins from bookings
    const arrivalsCount = await getCol("bookings").countDocuments({
      bookingStatus: { $in: ["Confirmed", "Pending"] }
    });

    res.json({
      success: true,
      stats: {
        activeTasks: tasksCount || 4,
        completedTasks: completedTasksCount || 12,
        totalRooms: roomsCount || 8,
        totalStaff: staffCount || 5,
        todayArrivals: arrivalsCount || 3
      }
    });
  } catch (error) {
    console.error("Staff overview error:", error);
    res.status(500).json({ success: false, message: "Error fetching staff overview" });
  }
});

/* ================= 2. OPERATIONAL TASKS ================= */
router.get("/tasks", async (req, res) => {
  try {
    let tasks = await getCol("tasks").find({}).sort({ createdAt: -1 }).toArray();
    
    // Seed default tasks if empty
    if (!tasks || tasks.length === 0) {
      const defaultTasks = [
        {
          title: "Clean Oceanfront Suite 402",
          category: "Housekeeping",
          room: "Suite 402",
          priority: "High",
          status: "Pending",
          assignedToName: "Robert Staff",
          dueDate: "Today, 2:00 PM",
          createdAt: new Date()
        },
        {
          title: "Inspect Royal Villa Turndown",
          category: "Inspection",
          room: "Villa 101",
          priority: "Medium",
          status: "In Progress",
          assignedToName: "Robert Staff",
          dueDate: "Today, 4:00 PM",
          createdAt: new Date()
        },
        {
          title: "Deliver VIP Welcome Champagne",
          category: "Concierge",
          room: "Penthouse 501",
          priority: "Urgent",
          status: "Pending",
          assignedToName: "Robert Staff",
          dueDate: "Today, 1:30 PM",
          createdAt: new Date()
        },
        {
          title: "Restock Minibar & Luxury Toiletries",
          category: "Housekeeping",
          room: "Suite 305",
          priority: "Low",
          status: "Completed",
          assignedToName: "Robert Staff",
          dueDate: "Today, 11:00 AM",
          createdAt: new Date()
        }
      ];
      await getCol("tasks").insertMany(defaultTasks);
      tasks = await getCol("tasks").find({}).sort({ createdAt: -1 }).toArray();
    }

    res.json({ success: true, tasks });
  } catch (error) {
    console.error("Fetch tasks error:", error);
    res.status(500).json({ success: false, message: "Error fetching tasks" });
  }
});

// Create New Task
router.post("/tasks", async (req, res) => {
  try {
    const { title, room, category, priority, assignedToName, dueDate } = req.body;
    const newTask = {
      title: title || "Room Housekeeping Task",
      room: room || "Suite 101",
      category: category || "Housekeeping",
      priority: priority || "Medium",
      status: "Pending",
      assignedToName: assignedToName || "Operations Team",
      dueDate: dueDate || "Today",
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await getCol("tasks").insertOne(newTask);
    res.status(201).json({ success: true, message: "Task created", task: { _id: result.insertedId, ...newTask } });
  } catch (error) {
    console.error("Create task error:", error);
    res.status(500).json({ success: false, message: "Error creating task" });
  }
});

// Update Task Status
router.put("/tasks/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid task ID" });
    }
    const { status } = req.body;

    await getCol("tasks").updateOne(
      { _id: new ObjectId(id) },
      { $set: { status, updatedAt: new Date() } }
    );

    res.json({ success: true, message: `Task status updated to ${status}` });
  } catch (error) {
    console.error("Update task status error:", error);
    res.status(500).json({ success: false, message: "Error updating task status" });
  }
});

// Delete Task
router.delete("/tasks/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid task ID" });
    }
    await getCol("tasks").deleteOne({ _id: new ObjectId(id) });
    res.json({ success: true, message: "Task removed" });
  } catch (error) {
    console.error("Delete task error:", error);
    res.status(500).json({ success: false, message: "Error deleting task" });
  }
});

/* ================= 3. ROOM HOUSEKEEPING BOARD ================= */
router.get("/rooms", async (req, res) => {
  try {
    let rooms = await getCol("rooms").find({}).toArray();
    
    // Format rooms with housekeeping status
    const formattedRooms = rooms.map((r, idx) => ({
      _id: r._id,
      roomNumber: r.roomNumber || `10${idx + 1}`,
      title: r.title || "Royal Suite",
      roomType: r.roomType || "Suite",
      housekeepingStatus: r.status === "CLEANING" ? "Cleaning" : (r.housekeepingStatus || "Clean"),
      lastCleaned: r.lastCleaned || "Today, 10:30 AM",
      floor: r.floor || Math.floor((idx + 1) / 4) + 1
    }));

    res.json({ success: true, rooms: formattedRooms });
  } catch (error) {
    console.error("Fetch staff rooms error:", error);
    res.status(500).json({ success: false, message: "Error fetching rooms" });
  }
});

// Update Room Housekeeping Status
router.put("/rooms/:id/housekeeping", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid room ID" });
    }
    const { housekeepingStatus } = req.body;

    await getCol("rooms").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          housekeepingStatus,
          status: housekeepingStatus === "Clean" ? "Available" : housekeepingStatus === "Cleaning" ? "CLEANING" : "Maintenance",
          lastCleaned: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          updatedAt: new Date()
        }
      }
    );

    res.json({ success: true, message: `Room marked as ${housekeepingStatus}`, status: housekeepingStatus });
  } catch (error) {
    console.error("Update housekeeping error:", error);
    res.status(500).json({ success: false, message: "Error updating room status" });
  }
});

/* ================= 4. TODAY'S ARRIVALS & CHECK-INS ================= */
router.get("/arrivals", async (req, res) => {
  try {
    const bookings = await getCol("bookings").find({}).sort({ createdAt: -1 }).toArray();
    
    const arrivals = bookings.map((b) => ({
      _id: b._id,
      guestName: `${b.firstName || "Guest"} ${b.lastName || ""}`.trim(),
      roomTitle: b.roomTitle || "Imperial Suite",
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      bookingStatus: b.bookingStatus || "Confirmed",
      specialRequest: b.specialRequest || "VIP Welcome Kit requested. Oceanfront balcony setup."
    }));

    res.json({ success: true, arrivals });
  } catch (error) {
    console.error("Fetch arrivals error:", error);
    res.status(500).json({ success: false, message: "Error fetching arrivals" });
  }
});

/* ================= 5. STAFF DIRECTORY ================= */
router.get("/list", async (req, res) => {
  try {
    const staffList = await getCol("staffs").find({}, { projection: { password: 0 } }).toArray();
    res.json({ success: true, staff: staffList });
  } catch (error) {
    console.error("Fetch staff list error:", error);
    res.status(500).json({ success: false, message: "Error fetching staff list" });
  }
});

module.exports = router;
