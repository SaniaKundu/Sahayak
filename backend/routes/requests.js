const express = require("express");
const router = express.Router();

const HelpRequest = require("../models/HelpRequest");
const User = require("../models/User");
const { protect, allowRoles } = require("../middleware/auth");

const CATEGORY_KEYWORDS = {
  Earthquake: [
    "earthquake", "quake", "tremor", "shaking", "shake", "collapse", "collapsed",
    "rubble", "debris", "crack", "building", "wall", "roof", "trapped", "aftershock",
    "bhookamp", "bhumikompo", "bhukamp", "help", "rescue", "injured", "urgent",
  ],
  Floods: [
    "flood", "floods", "flooding", "water", "waterlogged", "waterlogging", "submerged",
    "drowning", "drown", "rising", "river", "drain", "rain", "boat", "stranded",
    "pani", "jol", "bonna", "badh", "trapped", "help", "rescue", "urgent",
  ],
  Landslides: [
    "landslide", "mudslide", "mud", "rock", "rockslide", "boulder", "hill", "slope",
    "blocked", "buried", "road", "slide", "debris", "soil", "collapse", "dhos",
    "pahar", "mati", "trapped", "help", "rescue", "urgent",
  ],
  Cyclones: [
    "cyclone", "storm", "wind", "winds", "gale", "hurricane", "tree", "fallen",
    "roof", "power", "electric", "pole", "wire", "rain", "surge", "shelter",
    "jhor", "toofan", "aandhi", "trapped", "help", "rescue", "urgent",
  ],
  "Fire Breakouts": [
    "fire", "burning", "burn", "smoke", "flame", "flames", "blast", "explosion",
    "gas", "leak", "cylinder", "short circuit", "spark", "trapped", "aag", "agun",
    "dhua", "dhoan", "help", "rescue", "urgent",
  ],
  "Medical Emergencies": [
    "medical", "doctor", "ambulance", "hospital", "injury", "injured", "bleeding",
    "blood", "chest", "pain", "heart", "breath", "breathing", "unconscious",
    "fainted", "pregnant", "fever", "stroke", "seizure", "accident", "burn",
    "medicine", "oxygen", "rokto", "daktar", "help", "urgent",
  ],
  Others: [
    "help", "emergency", "urgent", "rescue", "trapped", "danger", "unsafe",
    "missing", "attack", "electric", "leak", "food", "water", "shelter",
    "stranded", "need", "please", "bachao", "sahayata", "madad",
  ],
};

function validateDescriptionForCategory(category, description, hasVoiceNote) {
  const text = (description || "").trim();

  // If the user attached a recorded voice audio note without text, allow it
  if (!text && hasVoiceNote) {
    return { valid: true };
  }

  // Block empty or very short text
  if (text.length < 10) {
    return {
      valid: false,
      message: `Please describe your ${category} emergency in at least 10 characters.`,
    };
  }

  // Block repeated-character gibberish (e.g., "aaaaaaaaaa") or numbers only
  if (/(.)\1{4,}/.test(text) || /^[\d\s.,!?-]+$/.test(text)) {
    return {
      valid: false,
      message:
        "Please enter a clear, real emergency description (not random text or numbers).",
    };
  }

  const lower = text.toLowerCase();

  // Block obvious test / prank words when sent with no emergency terms
  const spamWords = [
    "test",
    "testing",
    "asdf",
    "qwerty",
    "hello",
    "hi there",
    "joke",
    "prank",
    "lol",
    "haha",
  ];
  const isSpamOnly = spamWords.some(
    (word) => lower === word || lower.startsWith(word + " ")
  );

  const keywords = CATEGORY_KEYWORDS[category] || CATEGORY_KEYWORDS.Others;
  const hasRelevantKeyword = keywords.some((kw) => lower.includes(kw));

  if (isSpamOnly && !hasRelevantKeyword) {
    return {
      valid: false,
      message: `This looks like a test message. Please submit real ${category} details only.`,
    };
  }

  if (!hasRelevantKeyword) {
    return {
      valid: false,
      message: `Your description does not match "${category}". Please include details relevant to ${category} or select the correct category.`,
    };
  }

  return { valid: true };
}

// Call Python FastAPI ML Service for dynamic priority & team triage
async function getAIPriority(category, description, people) {
  const aiBase = (process.env.AI_SERVICE_URL || "http://127.0.0.1:8000").replace(
    /\/+$/,
    ""
  );

  try {
    const response = await fetch(`${aiBase}/predict-priority`, {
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

  const isCritical =
    ["Earthquake", "Landslides", "Cyclones", "Fire Breakouts"].includes(
      category
    ) || Number(people) >= 5;

  let recommendedTeam = "Team Bravo - Rescue Squad";
  if (category === "Medical Emergencies") {
    recommendedTeam = "Team Alpha - Medical Unit";
  } else if (category === "Fire Breakouts") {
    recommendedTeam = "Team Charlie - Fire & Rescue Unit";
  } else if (category === "Floods") {
    recommendedTeam = "Team Delta - Water Rescue Unit";
  }

  return {
    priority: isCritical ? "Critical" : "High",
    priorityScore: isCritical ? 88 : 68,
    recommendedTeam,
  };
}

// Submit SOS request (authenticated; broadcasts immediately to nearby online volunteers)
router.post("/", protect, async (req, res) => {
  try {
    const {
      name,
      phone,
      category,
      location,
      people,
      description,
      voiceMessage,
      ambulanceNeeded,
    } = req.body;

    const effectiveName = name || req.user.name;
    const effectivePhone = phone || req.user.phone;

    if (
      !effectiveName ||
      !effectivePhone ||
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

    const descCheck = validateDescriptionForCategory(
      category,
      description,
      Boolean(voiceMessage)
    );
    if (!descCheck.valid) {
      return res.status(400).json({ message: descCheck.message });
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
      name: effectiveName,
      phone: effectivePhone,
      category,
      location,
      people,
      description: description || "",
      voiceMessage: voiceMessage || "",
      ambulanceNeeded: Boolean(ambulanceNeeded),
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

// Get SOS requests with role-based privacy filtering (sorted by highest AI priority score first)
router.get("/", protect, async (req, res) => {
  try {
    let filter = {};

    if (req.user.role === "Resident") {
      filter = { phone: req.user.phone };
    } else if (req.user.role === "Volunteer") {
      filter = {
        $or: [
          { status: "New" },
          { assignedVolunteerPhone: req.user.phone },
          {
            assignedVolunteer: {
              $regex: new RegExp(
                `^${req.user.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
                "i"
              ),
            },
          },
        ],
      };
    }
    // Coordinator receives all requests (filter remains {})

    const requests = await HelpRequest.find(filter).sort({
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
router.patch("/:id/accept", protect, allowRoles("Volunteer"), async (req, res) => {
  try {
    const { volunteerArea } = req.body;
    const volunteerName = req.user.name;
    const volunteerPhone = req.user.phone;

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

    await User.findByIdAndUpdate(req.user.id, {
      availability: "Busy",
      activeRequestId: claimedRequest.requestId,
    });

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
router.patch(
  "/:id/track",
  protect,
  allowRoles("Volunteer", "Coordinator"),
  async (req, res) => {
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
  }
);

// Update request status (Coordinator / Volunteer dropdown)
router.patch(
  "/:id/status",
  protect,
  allowRoles("Volunteer", "Coordinator"),
  async (req, res) => {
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
        updateFields.assignedVolunteerPhone = "";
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
  }
);

// Coordinator manual override assignment
router.patch("/:id/assign", protect, allowRoles("Coordinator"), async (req, res) => {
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