const express = require("express");
const router = express.Router();
const Shelter = require("../models/Shelter");

// GET /api/shelters - Retrieve all verified shelters
router.get("/", async (req, res) => {
  try {
    // Clean up any legacy "(Demo)" records from earlier seeds
    await Shelter.deleteMany({
      $or: [
        { status: /Demo/i },
        { verifiedBy: /Demo/i },
        { name: /Demo/i },
      ],
    });

    let shelters = await Shelter.find().sort({ createdAt: -1 });

    if (shelters.length === 0) {
      const initialShelters = [
        {
          name: "Newtown Community Hall",
          area: "Action Area I, Newtown",
          capacity: "120 / 200 spaces available",
          facilities: "Drinking Water, First Aid, Backup Power, Wheelchair Ramp",
          status: "Open",
          verifiedBy: "Verified Municipal Shelter",
        },
        {
          name: "College Street Municipal School",
          area: "Central Kolkata",
          capacity: "85 / 150 spaces available",
          facilities: "Food Packets, Clean Restrooms, Medical Desk",
          status: "Open",
          verifiedBy: "Verified Municipal Shelter",
        },
        {
          name: "Salt Lake Sector V Relief Centre",
          area: "Bidhannagar, Sector V",
          capacity: "40 / 100 spaces available",
          facilities: "Emergency Charging, Drinking Water, Family Rooms",
          status: "Open",
          verifiedBy: "Verified District Relief Point",
        },
      ];
      shelters = await Shelter.insertMany(initialShelters);
    }

    res.status(200).json(shelters);
  } catch (error) {
    res.status(500).json({
      message: "Unable to fetch shelters",
      error: error.message,
    });
  }
});

// POST /api/shelters - Add a new safe shelter (Coordinator)
router.post("/", async (req, res) => {
  try {
    const { name, area, capacity, facilities, status, contactPhone } = req.body;

    if (!name || !area || !capacity || !facilities) {
      return res.status(400).json({
        message: "Please provide shelter name, area, capacity, and facilities",
      });
    }

    const newShelter = new Shelter({
      name,
      area,
      capacity,
      facilities,
      status: status || "Open",
      verifiedBy: "Verified by Coordinator",
      contactPhone: contactPhone || "",
    });

    await newShelter.save();
    res.status(201).json({
      message: "Shelter added successfully!",
      shelter: newShelter,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to add shelter",
      error: error.message,
    });
  }
});

module.exports = router;