const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ["Resident", "Volunteer", "Coordinator"],
      default: "Resident",
    },
    area: {
      type: String,
      default: "",
      trim: true,
    },
    lat: {
      type: Number,
      default: null,
    },
    lng: {
      type: Number,
      default: null,
    },
    availability: {
      type: String,
      enum: ["Available", "Busy", "Offline"],
      default: "Offline",
    },
    dutyDate: {
      type: String, // Stored as YYYY-MM-DD (e.g., "2026-12-15")
      default: "",
    },
    activeRequestId: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("User", userSchema);