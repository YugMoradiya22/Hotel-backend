const express = require("express");
const mongoose = require("mongoose");
const { ObjectId } = mongoose.Types;
const router = express.Router();

const getCol = (name) => mongoose.connection.collection(name);

// Standard suite inventory allocations (total capacity per suite type)
const SUITE_STOCK = {
  "Royal Presidential Penthouse": 3,
  "Royal Presidential Suite": 3,
  "Deluxe Oceanfront Haven": 5,
  "Executive Business Suite": 6,
  "Grand Family Garden Villa": 4,
  "Grand Garden Pavilion Villa": 4,
  "Signature Penthouse Sanctuary": 2,
  "Classic Elegance King": 8,
  "Sea side premium rooms": 8
};

const DEFAULT_STOCK = 5;

/* ================= 1. GET ALL BOOKINGS & STOCK ================= */
router.get("/", async (req, res) => {
  try {
    const bookings = await getCol("bookings").find({}).sort({ createdAt: -1 }).toArray();
    res.json({ success: true, bookings });
  } catch (error) {
    console.error("Fetch bookings error:", error);
    res.status(500).json({ success: false, message: "Error fetching bookings" });
  }
});

/* ================= 2. GET REAL-TIME ROOM STOCK ================= */
router.get("/stock", async (req, res) => {
  try {
    // Get all active (non-cancelled) bookings
    const activeBookings = await getCol("bookings").find({
      bookingStatus: { $ne: "Cancelled" }
    }).toArray();

    // Count bookings per suite
    const bookedCounts = {};
    activeBookings.forEach((b) => {
      const title = b.roomTitle || b.title;
      if (title) {
        bookedCounts[title] = (bookedCounts[title] || 0) + 1;
      }
    });

    // Compute remaining stock for each suite
    const stockMap = {};
    Object.keys(SUITE_STOCK).forEach((suite) => {
      const total = SUITE_STOCK[suite];
      const booked = bookedCounts[suite] || 0;
      stockMap[suite] = {
        total,
        booked,
        available: Math.max(0, total - booked),
        isSoldOut: total - booked <= 0
      };
    });

    res.json({ success: true, stockMap, bookedCounts });
  } catch (error) {
    console.error("Fetch stock error:", error);
    res.status(500).json({ success: false, message: "Error computing room stock" });
  }
});

/* ================= 3. CREATE BOOKING WITH ROLE RESTRICTION ================= */
router.post("/", async (req, res) => {
  try {
    const {
      roomTitle,
      roomType,
      checkIn,
      checkOut,
      guests,
      price,
      baseAmount,
      totalAmount,
      guestName,
      guestEmail,
      guestPhone,
      specialRequests,
      userRole
    } = req.body;

    // 🚫 RULE 1: ADMIN & STAFF CANNOT BOOK ROOMS
    if (userRole === "admin" || userRole === "staff") {
      return res.status(403).json({
        success: false,
        message: "Booking Denied: Administrator and Staff accounts cannot make guest room bookings. Please sign in with a Customer account to reserve a room."
      });
    }

    // 🔍 RULE 2: CHECK ROOM INVENTORY (ROOM STOCK)
    const title = roomTitle || "Royal Presidential Suite";
    const totalCap = SUITE_STOCK[title] || DEFAULT_STOCK;
    
    const activeCount = await getCol("bookings").countDocuments({
      roomTitle: title,
      bookingStatus: { $ne: "Cancelled" }
    });

    if (activeCount >= totalCap) {
      return res.status(400).json({
        success: false,
        message: `Sold Out: All ${totalCap} suites of '${title}' are currently booked for these dates. Please choose another suite.`
      });
    }

    // 🎁 RULE 3: APPLY SEASONAL PRIVILEGES VIP DISCOUNT ONLY IF REGISTERED IN SUBSCRIBERS
    const cleanGuestEmail = typeof guestEmail === "string" ? guestEmail.trim().toLowerCase() : "";
    let discountPercent = 0;
    let discountAmount = 0;
    const hasBaseAmount = Number(baseAmount) > 0;
    let finalTotal = hasBaseAmount
      ? Number(baseAmount) + Math.round(Number(baseAmount) * 0.12)
      : Number(totalAmount) || 499;

    if (cleanGuestEmail) {
      const sub = await getCol("subscribers").findOne({ email: cleanGuestEmail });
      if (sub && sub.isActive !== false) {
        const defaultDiscount = Math.min(90, Math.max(0, Number(process.env.VIP_DISCOUNT_PERCENT || 30)));
        discountPercent = typeof sub.discountPercent === "number" ? sub.discountPercent : defaultDiscount;
        if (hasBaseAmount && discountPercent > 0) {
          const base = Number(baseAmount);
          discountAmount = Math.round(base * (discountPercent / 100));
          const discountedBase = Math.max(0, base - discountAmount);
          const taxes = Math.round(discountedBase * 0.12);
          finalTotal = discountedBase + taxes;
        }
      }
    }

    const bookingRef = `RP-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const newBooking = {
      bookingId: bookingRef,
      roomTitle: title,
      roomType: roomType || "Suite",
      checkIn: checkIn ? new Date(checkIn) : new Date(),
      checkOut: checkOut ? new Date(checkOut) : new Date(Date.now() + 86400000),
      guests: guests || "2 Guests",
      price: price || `$${finalTotal}`,
      discountPercent,
      discountAmount,
      totalAmount: finalTotal,
      firstName: guestName ? guestName.split(" ")[0] : "Guest",
      lastName: guestName ? guestName.split(" ").slice(1).join(" ") : "",
      guestEmail: cleanGuestEmail || "guest@example.com",
      guestPhone: guestPhone || "",
      specialRequests: specialRequests || "",
      paymentStatus: "Paid",
      bookingStatus: "Confirmed",
      userRole: "customer",
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await getCol("bookings").insertOne(newBooking);
    const newAvailable = Math.max(0, totalCap - (activeCount + 1));

    res.status(201).json({
      success: true,
      message: "Reservation confirmed successfully!",
      booking: { _id: result.insertedId, ...newBooking },
      remainingStock: newAvailable
    });
  } catch (error) {
    console.error("Create booking error:", error);
    res.status(500).json({ success: false, message: "Error creating booking" });
  }
});

/* ================= 4. CANCELLATION BEFORE 24 HOURS ================= */
router.put("/:id/cancel", async (req, res) => {
  try {
    const { id } = req.params;

    // Search by ObjectId or bookingId string
    let booking = null;
    if (ObjectId.isValid(id)) {
      booking = await getCol("bookings").findOne({ _id: new ObjectId(id) });
    }
    if (!booking) {
      booking = await getCol("bookings").findOne({ bookingId: id });
    }

    if (!booking) {
      return res.status(404).json({ success: false, message: "Reservation not found" });
    }

    if (booking.bookingStatus === "Cancelled") {
      return res.status(400).json({ success: false, message: "This reservation is already cancelled." });
    }

    // ⏰ 24-HOUR CANCELLATION POLICY CHECK
    const checkInDate = new Date(booking.checkIn);
    // If only date string, assume standard 2:00 PM check-in
    if (typeof booking.checkIn === "string" && !booking.checkIn.includes("T")) {
      checkInDate.setHours(14, 0, 0, 0);
    }

    const now = new Date();
    const diffMs = checkInDate.getTime() - now.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    if (diffHours < 24) {
      const hoursMsg = diffHours <= 0 ? "Check-in time has already passed." : `Only ${Math.round(diffHours)} hours remaining until check-in.`;
      return res.status(400).json({
        success: false,
        canCancel: false,
        message: `Cancellation Denied: Free cancellation is only permitted at least 24 hours before check-in. ${hoursMsg}`
      });
    }

    // Update status to Cancelled
    await getCol("bookings").updateOne(
      { _id: booking._id },
      { $set: { bookingStatus: "Cancelled", cancelledAt: new Date(), updatedAt: new Date() } }
    );

    // Calculate restocked availability
    const title = booking.roomTitle || "Royal Presidential Suite";
    const totalCap = SUITE_STOCK[title] || DEFAULT_STOCK;
    const activeCount = await getCol("bookings").countDocuments({
      roomTitle: title,
      bookingStatus: { $ne: "Cancelled" }
    });
    const restoredAvailable = Math.max(0, totalCap - activeCount);

    res.json({
      success: true,
      canCancel: true,
      message: "Reservation cancelled successfully! The room has been restored to inventory.",
      restoredStock: restoredAvailable
    });
  } catch (error) {
    console.error("Cancel booking error:", error);
    res.status(500).json({ success: false, message: "Error cancelling booking" });
  }
});

module.exports = router;
