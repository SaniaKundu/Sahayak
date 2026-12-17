const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

const requestRoutes = require("./routes/requests");
const alertRoutes = require("./routes/alerts");
const shelterRoutes = require("./routes/shelters");
const authRoutes = require("./routes/auth");

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Connect MongoDB
connectDB();

// Test route
app.get("/", (req, res) => {
    res.send("SAHAYAK Live Backend is Running!");
});

// API routes
app.use("/api/requests", requestRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/shelters", shelterRoutes);
app.use("/api/auth", authRoutes);

// Server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});