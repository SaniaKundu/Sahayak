const express = require("express");
const router = express.Router();
const Alert = require("../models/Alert");

// Get all alerts (seeds 3 demo alerts automatically if database is empty)
router.get("/", async (req, res) => {
    try {
        let alerts = await Alert.find().sort({ createdAt: -1 });

        if (alerts.length === 0) {
            const sampleAlerts = [
                {
                    title: "Heavy Rainfall Warning",
                    severity: "High",
                    area: "Kolkata & Salt Lake Sector V",
                    message: "Demo alert: Waterlogging expected in low-lying roads. Avoid unnecessary travel."
                },
                {
                    title: "Medical Camp Active",
                    severity: "Medium",
                    area: "College Street & Central Area",
                    message: "Demo alert: Mobile first-aid and emergency medical unit available for demonstration."
                },
                {
                    title: "Power Maintenance Notice",
                    severity: "Low",
                    area: "Newtown Action Area I",
                    message: "Demo alert: Keep emergency lights and mobile phones charged."
                }
            ];
            alerts = await Alert.insertMany(sampleAlerts);
        }

        res.status(200).json(alerts);
    } catch (error) {
        res.status(500).json({
            message: "Unable to fetch alerts",
            error: error.message
        });
    }
});

// Create a new alert (useful for Coordinator later)
router.post("/", async (req, res) => {
    try {
        const { title, severity, area, message } = req.body;

        if (!title || !area || !message) {
            return res.status(400).json({
                message: "Please provide title, area, and message"
            });
        }

        const newAlert = new Alert({
            title,
            severity: severity || "Medium",
            area,
            message
        });

        await newAlert.save();
        res.status(201).json({
            message: "Alert published successfully!",
            alert: newAlert
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to create alert",
            error: error.message
        });
    }
});

module.exports = router;