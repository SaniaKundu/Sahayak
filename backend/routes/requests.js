const express = require("express");
const router = express.Router();

const HelpRequest = require("../models/HelpRequest");
const User = require("../models/User");

// Call Python FastAPI ML Service for dynamic priority & team triage
async function getAIPriority(category, description, people) {
  try {
    const response = await fetch("http://127.0.0.1:8000/predict-priority", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category,
        description,
        people: Number(people) || 1,
      }),
    });

    if (response.ok) {
      return await response.json();
    }
  } catch (error) {
    console.log("AI service unreachable, using fallback triage:", error.message);
  }

  const isCritical = category === "Rescue / Trapped" || Number(people) >= 5;
  return {
    priority: isCritical ? "Critical" : "High",
    priorityScore: isCritical ? 88 : 68,
    recommendedTeam:
      category === "Medical Support"
        ? "Team Alpha - Medical Unit"
        : "Team Bravo - Rescue Squad",
  };
}

// Submit SOS request (broadcasts immediately to nearby online volunteers)
router.post("/", async (req, res) => {
  try {
    const {
      name,
      phone,
      category,
      location,
      people,
      description,
      voiceMessage,
    } = req.body;

    if (
      !name ||
      !phone ||
      !category ||
      !location ||
      !people ||
      (!description && !voiceMessage)
    ) {
      return res.status(400).json({
        message:
          "Please fill all required fields and provide a description or voice message.",
      });
    }

    const requestId = "SH-" + Math.floor(100000 + Math.random() * 900000);

    // Get dynamic priority score & recommended team from Python FastAPI ML service
    const aiResult = await getAIPriority(
      category,
      description || "Voice message emergency",
      people
    );

    const newRequest = new HelpRequest({
      requestId,
      name,
      phone,
      category,
      location,
      people,
      description: description || "",
      voiceMessage: voiceMessage || "",
      priority: aiResult.priority,
      priorityScore: aiResult.priorityScore,
      recommendedTeam: aiResult.recommendedTeam,
      estimatedEta: aiResult.estimatedEta || "10-15 mins",
      dispatchReason: aiResult.dispatchReason || "Matched by emergency category",
      assignedVolunteer: "Unassigned",
      status: "New",
      trackingStage: "Broadcasting to Nearby Responders",
    });

    await newRequest.save();

    res.status(201).json({
      message: "SOS submitted and broadcasted to nearby responders!",
      request: newRequest,
    });
  } catch (error) {
    res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
});

// Get all SOS requests (sorted by highest AI priority score first)
router.get("/", async (req, res) => {
  try {
    const requests = await HelpRequest.find().sort({
      priorityScore: -1,
      createdAt: -1,
    });

    res.status(200).json(requests);
  } catch (error) {
    res.status(500).json({
      message: "Unable to fetch requests",
    });
  }
});

// Rapido/Uber-style atomic first-volunteer instant accept
router.patch("/:id/accept", async (req, res) => {
  try {
    const { volunteerName, volunteerPhone, volunteerArea } = req.body;

    if (!volunteerName) {
      return res.status(400).json({
        message: "Volunteer name is required to accept SOS",
      });
    }

    // Atomic check: only assign if still "New" so two volunteers cannot double-claim
    const claimedRequest = await HelpRequest.findOneAndUpdate(
      { _id: req.params.id, status: "New" },
      {
        assignedVolunteer: `${volunteerName} (${volunteerArea || "Field Responder"})`,
        assignedVolunteerPhone: volunteerPhone || "",
        status: "Assigned",
        trackingStage: "Assigned - Preparing",
      },
      { new: true }
    );

    if (!claimedRequest) {
      return res.status(409).json({
        message: "This SOS was just accepted by another nearby volunteer.",
      });
    }

    if (volunteerPhone) {
      await User.findOneAndUpdate(
        { phone: volunteerPhone, role: "Volunteer" },
        { availability: "Busy", activeRequestId: claimedRequest.requestId }
      );
    }

    res.status(200).json({
      message: "SOS accepted! Navigate to the resident location.",
      request: claimedRequest,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to accept SOS",
      error: error.message,
    });
  }
});

// Volunteer live arrival & milestone tracking (En Route -> Reached -> Completed)
router.patch("/:id/track", async (req, res) => {
  try {
    const { trackingStage, volunteerLiveLocation } = req.body;
    const request = await HelpRequest.findById(req.params.id);

    if (!request) {
      return res.status(404).json({
        message: "Request not found",
      });
    }

    request.trackingStage = trackingStage;
    if (volunteerLiveLocation) {
      request.volunteerLiveLocation = volunteerLiveLocation;
    }

    if (trackingStage === "En Route to Location") {
      request.status = "In progress";
    } else if (trackingStage === "Reached Location") {
      request.status = "In progress";
      request.reachedAt = new Date();
    } else if (trackingStage === "Rescue Completed") {
      request.status = "Resolved";
      if (request.assignedVolunteerPhone) {
        await User.findOneAndUpdate(
          { phone: request.assignedVolunteerPhone, role: "Volunteer" },
          { availability: "Available", activeRequestId: null }
        );
      } else if (request.assignedVolunteer) {
        const volName = request.assignedVolunteer.split("(")[0].trim();
        await User.findOneAndUpdate(
          { name: volName, role: "Volunteer" },
          { availability: "Available", activeRequestId: null }
        );
      }
    }

    await request.save();

    res.status(200).json({
      message: `Live tracking updated to ${trackingStage}`,
      request,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to update live tracking",
      error: error.message,
    });
  }
});

// Update request status (Coordinator / Volunteer dropdown)
router.patch("/:id/status", async (req, res) => {
  try {
    const { status } = req.body;

    const allowedStatuses = ["New", "Assigned", "In progress", "Resolved"];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: "Invalid status",
      });
    }

    const updateFields = { status };
    if (status === "New") {
      updateFields.assignedVolunteer = "Unassigned";
      updateFields.trackingStage = "Broadcasting to Nearby Responders";
    } else if (status === "Assigned") {
      updateFields.trackingStage = "Assigned - Preparing";
    } else if (status === "In progress") {
      updateFields.trackingStage = "En Route to Location";
    } else if (status === "Resolved") {
      updateFields.trackingStage = "Rescue Completed";
    }

    const updatedRequest = await HelpRequest.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true }
    );

    if (!updatedRequest) {
      return res.status(404).json({
        message: "Request not found",
      });
    }

    // If marked Resolved, free up the assigned volunteer back to Available
    if (status === "Resolved") {
      if (updatedRequest.assignedVolunteerPhone) {
        await User.findOneAndUpdate(
          { phone: updatedRequest.assignedVolunteerPhone, role: "Volunteer" },
          { availability: "Available", activeRequestId: null }
        );
      } else if (updatedRequest.assignedVolunteer) {
        const volName = updatedRequest.assignedVolunteer.split("(")[0].trim();
        await User.findOneAndUpdate(
          { name: volName, role: "Volunteer" },
          { availability: "Available", activeRequestId: null }
        );
      }
    }

    res.json({
      message: "Status updated",
      request: updatedRequest,
    });
  } catch (error) {
    res.status(500).json({
      message: "Update failed",
      error: error.message,
    });
  }
});

// Coordinator manual override assignment
router.patch("/:id/assign", async (req, res) => {
  try {
    const { volunteer } = req.body;

    if (!volunteer) {
      return res.status(400).json({
        message: "Please select a volunteer",
      });
    }

    const updatedRequest = await HelpRequest.findByIdAndUpdate(
      req.params.id,
      {
        assignedVolunteer: volunteer,
        status: "Assigned",
        trackingStage: "Assigned - Preparing",
      },
      { new: true }
    );

    if (!updatedRequest) {
      return res.status(404).json({
        message: "Request not found",
      });
    }

    // Mark assigned volunteer as Busy in today's roster
    const volName = volunteer.split("(")[0].trim();
    if (volName) {
      await User.findOneAndUpdate(
        { name: volName, role: "Volunteer" },
        { availability: "Busy", activeRequestId: updatedRequest.requestId }
      );
    }

    res.json({
      message: "Volunteer assigned successfully",
      request: updatedRequest,
    });
  } catch (error) {
    res.status(500).json({
      message: "Volunteer assignment failed",
      error: error.message,
    });
  }
});

module.exports = router;