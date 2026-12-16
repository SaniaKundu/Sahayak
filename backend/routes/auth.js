const express = require("express");
const router = express.Router();
const User = require("../models/User");

// Helper: Get today's date string in YYYY-MM-DD
function getTodayStr() {
  return new Date().toISOString().split("T")[0];
}

// POST /api/auth/login - Sign in or register user
router.post("/login", async (req, res) => {
  try {
    const { name, phone, role } = req.body;
    if (!name || !phone || !role) {
      return res.status(400).json({ message: "Name, phone, and role are required" });
    }

    let user = await User.findOne({ phone, role });
    if (!user) {
      user = new User({
        name,
        phone,
        role,
        availability: role === "Volunteer" ? "Offline" : "Available",
      });
      await user.save();
    } else {
      user.name = name;
      // If a volunteer's last dutyDate was not today, reset to Offline until they check in
      if (role === "Volunteer" && user.dutyDate !== getTodayStr() && user.availability !== "Busy") {
        user.availability = "Offline";
      }
      await user.save();
    }

    res.status(200).json({ user });
  } catch (error) {
    res.status(500).json({ message: "Login failed", error: error.message });
  }
});

// PATCH /api/auth/volunteer-checkin - Volunteer marks themselves Available/Offline for today
router.patch("/volunteer-checkin", async (req, res) => {
  try {
    const { phone, name, area, availability, lat, lng } = req.body;
    const today = getTodayStr();

    const volunteer = await User.findOneAndUpdate(
      { phone, role: "Volunteer" },
      {
        ...(name && { name }),
        ...(area !== undefined && { area }),
        availability: availability || "Available",
        dutyDate: availability === "Offline" ? "" : today,
        ...(lat !== undefined && { lat }),
        ...(lng !== undefined && { lng }),
      },
      { new: true, upsert: true }
    );

    res.status(200).json({
      message: `Duty status updated to ${volunteer.availability} for ${today}`,
      volunteer,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to update daily duty status", error: error.message });
  }
});

// GET /api/auth/volunteers - Get volunteers checked in for today
router.get("/volunteers", async (req, res) => {
  try {
    const today = getTodayStr();
    const volunteers = await User.find({
      role: "Volunteer",
      dutyDate: today,
    }).sort({ availability: 1, updatedAt: -1 });

    res.status(200).json(volunteers);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch today's volunteers", error: error.message });
  }
});

module.exports = router;