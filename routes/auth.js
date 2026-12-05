const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

const router = express.Router();

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ================= REGISTER ================= */
router.post("/register", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const { name, email, phone, password } = req.body || {};
    const cleanName = typeof name === "string" ? name.trim() : "";
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const cleanPhone = typeof phone === "string" ? phone.trim() : String(phone || "").trim();

    if (!cleanName || !normalizedEmail || !cleanPhone || typeof password !== "string" || !password) {
      return res.status(400).json({
        message: "Name, email, phone, and password are required"
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters"
      });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        message: "Email is already registered"
      });
    }

    const phoneRegex = /^[6-9]\d{9}$/;
    if (!phoneRegex.test(cleanPhone)) {
      return res.status(400).json({
        message: "Invalid mobile number"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      name: cleanName,
      email: normalizedEmail,
      phone: cleanPhone,
      password: hashedPassword,
      isActive: true // ✅ default active
    });

    res.status(201).json({
      message: "Registration successful"
    });
  } catch (error) {
    console.error("Register error:", error);

    if (error.code === 11000) {
      return res.status(409).json({ message: "Email already exists" });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }

    res.status(500).json({ message: "Server error" });
  }
});

/* ================= LOGIN ================= */
router.post("/login", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const { email, password } = req.body || {};
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!normalizedEmail || typeof password !== "string" || !password) {
      return res.status(400).json({
        message: "Email and password are required"
      });
    }

    // 🔍 Find user or staff
    let user = await User.findOne({ email: normalizedEmail }).lean();
    if (!user) {
      const staff = await mongoose.connection.collection("staffs").findOne({
        email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail)}$`, "i") }
      });
      if (staff) {
        user = {
          _id: staff._id,
          name: staff.name,
          email: staff.email,
          phone: staff.phone || "",
          password: staff.password,
          isActive: staff.isActive !== false,
          role: "staff",
          department: staff.role || "Operations"
        };
      }
    }

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    // 🚫 BLOCK CHECK (MOST IMPORTANT)
    if (user.isActive === false) {
      return res.status(403).json({
        message: "Your account has been blocked by admin"
      });
    }

    // 🛡️ Handle OAuth / passwordless accounts cleanly instead of crashing bcrypt.compare
    if (!user.password || typeof user.password !== "string") {
      return res.status(400).json({
        message:
          user.provider === "google"
            ? "This account was created with Google Sign-In and has no password set. Please sign in with Google or register a password-based account."
            : "This account does not have a password configured. Please contact support."
      });
    }

    // 🔐 Password check
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not configured in backend/.env");
      return res.status(500).json({ message: "Server authentication is misconfigured" });
    }

    // 🔑 Create token
    const token = jwt.sign(
      { userId: user._id, role: user.role || "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role || "user"
      }
    });

  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= GOOGLE SIGN-IN CONFIG ================= */
router.get("/google/config", (req, res) => {
  res.json({
    clientId: (process.env.GOOGLE_CLIENT_ID || "").trim()
  });
});

/* ================= GOOGLE SIGN-IN ================= */
router.post("/google", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        message: "Database connection unavailable. Please try again shortly."
      });
    }

    const { credential, accessToken } = req.body || {};
    if (!credential && !accessToken) {
      return res.status(400).json({ message: "Google credential or access token is required" });
    }

    let profile = null;
    const configuredClientId = (process.env.GOOGLE_CLIENT_ID || "").trim();

    if (credential) {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );
      if (!verifyRes.ok) {
        return res.status(401).json({ message: "Invalid or expired Google credential" });
      }
      const tokenInfo = await verifyRes.json();
      if (configuredClientId && tokenInfo.aud !== configuredClientId) {
        return res.status(401).json({ message: "Google token audience mismatch" });
      }
      if (tokenInfo.email_verified !== "true" && tokenInfo.email_verified !== true) {
        return res.status(401).json({ message: "Google email is not verified" });
      }
      profile = {
        googleId: tokenInfo.sub,
        email: tokenInfo.email,
        name: tokenInfo.name || tokenInfo.email?.split("@")[0]
      };
    } else if (accessToken) {
      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!userInfoRes.ok) {
        return res.status(401).json({ message: "Invalid or expired Google access token" });
      }
      const userInfo = await userInfoRes.json();
      if (!userInfo.email || userInfo.email_verified === false) {
        return res.status(401).json({ message: "Verified Google email is required" });
      }
      profile = {
        googleId: userInfo.sub,
        email: userInfo.email,
        name: userInfo.name || userInfo.email.split("@")[0]
      };
    }

    const normalizedEmail = String(profile?.email || "").trim().toLowerCase();
    if (!normalizedEmail) {
      return res.status(400).json({ message: "Could not read email from Google account" });
    }

    // Check users collection first, then staffs collection
    let user = await User.findOne({ email: normalizedEmail }).lean();
    if (!user) {
      const staff = await mongoose.connection.collection("staffs").findOne({
        email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail)}$`, "i") }
      });
      if (staff) {
        user = {
          _id: staff._id,
          name: staff.name,
          email: staff.email,
          phone: staff.phone || "",
          isActive: staff.isActive !== false,
          role: "staff"
        };
      }
    }

    if (user && user.isActive === false) {
      return res.status(403).json({
        message: "Your account has been blocked by admin"
      });
    }

    if (!user) {
      const created = await User.create({
        name: profile.name || normalizedEmail.split("@")[0],
        email: normalizedEmail,
        provider: "google",
        googleId: profile.googleId,
        isActive: true,
        role: "user"
      });
      user = created.toObject();
    } else if (user.role !== "staff" && !user.googleId && profile.googleId) {
      await User.updateOne(
        { _id: user._id },
        { $set: { googleId: profile.googleId } }
      );
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not configured in backend/.env");
      return res.status(500).json({ message: "Server authentication is misconfigured" });
    }

    const token = jwt.sign(
      { userId: user._id, role: user.role || "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.json({
      message: "Google login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role || "user"
      }
    });
  } catch (error) {
    console.error("Google login error:", error);
    res.status(500).json({ message: "Server error during Google sign-in" });
  }
});

module.exports = router;
