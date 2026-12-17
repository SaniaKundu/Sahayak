const mongoose = require("mongoose");

const helpRequestSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    category: { type: String, required: true },
    location: { type: String, required: true },
    people: { type: Number, default: 1 },
    description: { type: String, default: "" },
    voiceMessage: { type: String, default: "" },
    ambulanceNeeded: { type: Boolean, default: false },
    priority: { type: String, default: "High" },
    priorityScore: { type: Number, default: 70 },
    recommendedTeam: { type: String, default: "" },
    dispatchReason: { type: String, default: "" },
    estimatedEta: { type: String, default: "10-15 mins" },
    assignedVolunteer: { type: String, default: "Unassigned" },
    assignedVolunteerPhone: { type: String, default: "" },
    autoAssigned: { type: Boolean, default: false },
    status: { type: String, default: "New" },
    trackingStage: {
      type: String,
      enum: [
        "Broadcasting to Nearby Responders",
        "Pending Dispatch",
        "Assigned - Preparing",
        "En Route to Location",
        "Reached Location",
        "Rescue Completed",
      ],
      default: "Broadcasting to Nearby Responders",
    },
    volunteerLiveLocation: { type: String, default: "" },
    reachedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("HelpRequest", helpRequestSchema);