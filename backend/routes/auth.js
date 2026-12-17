const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const { protect, allowRoles, JWT_SECRET } = require("../middleware/auth");

const PHONE_REGEX = /^\d{10}$/;
const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

// Helper: Get today's date string in YYYY-MM-DD
function getTodayStr() {
  return new Date().toISOString().split("T")[0];
}

// Helper: Sign a JWT token (expires in 7 days)
function generateToken(user) {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      phone: user.phone,
      name: user.name,
    },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// Helper: Never send password hash back to the client
function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    phone: user.phone,
    email: user.email || "",
    role: user.role,
    area: user.area || "",
    lat: user.lat ?? null,
    lng: user.lng ?? null,
    availability: user.availability,
    dutyDate: user.dutyDate || "",
    activeRequestId: user.activeRequestId || null,
    createdAt: user.createdAt,
  };
}

// POST /api/auth/register - Create a new account
router.post("/register", async (req, res) => {
  try {
    const { name, phone, email, password, role, area, inviteCode } = req.body;

    if (!name || !phone || !password) {
      return res.status(400).json({
        message: "Name, phone number, and password are required.",
      });
    }

    const cleanPhone = String(phone).trim();
    if (!PHONE_REGEX.test(cleanPhone)) {
      return res.status(400).json({
        message: "Please enter a valid 10-digit mobile number.",
      });
    }

    if (!STRONG_PASSWORD_REGEX.test(password)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.",
      });
    }

    const allowedRoles = ["Resident", "Volunteer", "Coordinator"];
    const selectedRole = allowedRoles.includes(role) ? role : "Resident";

    // Optional privacy guard: if COORDINATOR_SECRET is set in .env/Render, require it
    if (
      selectedRole === "Coordinator" &&
      process.env.COORDINATOR_SECRET &&
      inviteCode !== process.env.COORDINATOR_SECRET
    ) {
      return res.status(403).json({
        message: "Valid Coordinator invite code is required.",
      });
    }

    const existingUser = await User.findOne({ phone: cleanPhone });
    if (existingUser) {
      return res.status(409).json({
        message:
          "An account with this phone number already exists. Please log in.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      name: name.trim(),
      phone: cleanPhone,
      email: email ? email.trim().toLowerCase() : "",
      password: hashedPassword,
      role: selectedRole,
      area: area ? area.trim() : "",
      availability: selectedRole === "Volunteer" ? "Offline" : "Available",
    });

    await user.save();

    const token = generateToken(user);

    res.status(201).json({
      message: "Account created successfully!",
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Registration failed", error: error.message });
  }
});

// POST /api/auth/login - Sign in with phone and password
router.post("/login", async (req, res) => {
  try {
    const { phone, password } = req.body;

    if (!phone || !password) {
      return res.status(400).json({
        message: "Phone number and password are required.",
      });
    }

    const cleanPhone = String(phone).trim();
    if (!PHONE_REGEX.test(cleanPhone)) {
      return res.status(400).json({
        message: "Please enter a valid 10-digit mobile number.",
      });
    }

    // Explicitly include password because select: false is set on the schema
    const user = await User.findOne({ phone: cleanPhone }).select("+password");
    if (!user) {
      return res.status(401).json({
        message: "Invalid phone number or password.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid phone number or password.",
      });
    }

    // Reset volunteer status to Offline if their last dutyDate was not today
    if (
      user.role === "Volunteer" &&
      user.dutyDate !== getTodayStr() &&
      user.availability !== "Busy"
    ) {
      user.availability = "Offline";
      await user.save();
    }

    const token = generateToken(user);

    res.status(200).json({
      message: "Logged in successfully!",
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: "Login failed", error: error.message });
  }
});

// GET /api/auth/me - Fetch logged-in user's own profile (protected)
router.get("/me", protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }
    res.status(200).json({ user: sanitizeUser(user) });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to load profile", error: error.message });
  }
});

// PATCH /api/auth/profile - Update logged-in user's own profile (protected)
router.patch("/profile", protect, async (req, res) => {
  try {
    const { name, email, area } = req.body;
    const updates = {};

    if (name !== undefined && name.trim()) updates.name = name.trim();
    if (email !== undefined) updates.email = email.trim().toLowerCase();
    if (area !== undefined) updates.area = area.trim();

    const user = await User.findByIdAndUpdate(req.user.id, updates, {
      new: true,
    });

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const token = generateToken(user);

    res.status(200).json({
      message: "Profile updated successfully!",
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to update profile", error: error.message });
  }
});

// PATCH /api/auth/volunteer-checkin - Volunteer updates only their own duty status (protected)
router.patch(
  "/volunteer-checkin",
  protect,
  allowRoles("Volunteer"),
  async (req, res) => {
    try {
      const { area, availability, lat, lng } = req.body;
      const today = getTodayStr();

      const volunteer = await User.findByIdAndUpdate(
        req.user.id,
        {
          ...(area !== undefined && { area }),
          availability: availability || "Available",
          dutyDate: availability === "Offline" ? "" : today,
          ...(lat !== undefined && { lat }),
          ...(lng !== undefined && { lng }),
        },
        { new: true }
      );

      if (!volunteer) {
        return res
          .status(404)
          .json({ message: "Volunteer account not found." });
      }

      res.status(200).json({
        message: `Duty status updated to ${volunteer.availability} for ${today}`,
        volunteer: sanitizeUser(volunteer),
      });
    } catch (error) {
      res.status(500).json({
        message: "Failed to update daily duty status",
        error: error.message,
      });
    }
  }
);

// GET /api/auth/volunteers - Only Coordinators & Volunteers can view the responder roster
router.get(
  "/volunteers",
  protect,
  allowRoles("Coordinator", "Volunteer"),
  async (req, res) => {
    try {
      const today = getTodayStr();
      const volunteers = await User.find({
        role: "Volunteer",
        dutyDate: today,
      })
        .select("-password")
        .sort({ availability: 1, updatedAt: -1 });

      res.status(200).json(volunteers);
    } catch (error) {
      res.status(500).json({
        message: "Failed to fetch today's volunteers",
        error: error.message,
      });
    }
  }
);

module.exports = router;