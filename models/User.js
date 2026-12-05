const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,        // 🔥 IMPORTANT
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      required: function () {
        return this.provider !== "google";
      }
    },
    password: {
      type: String,
      required: function () {
        return this.provider !== "google";
      }
    },
    provider: {
      type: String,
      enum: ["local", "google"],
      default: "local"
    },
    googleId: {
      type: String,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true       // ✅ Default active
    },
    role: {
      type: String,
      default: "user"
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
