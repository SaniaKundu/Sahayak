import { useState, useEffect } from "react";
import { Users } from "lucide-react";
import { getPriorityStyle } from "../utils/priorityStyle";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

function getAuthHeaders() {
  const token = localStorage.getItem("sahayak_token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// Extract GPS coordinates from string like "(GPS: 22.5665, 88.4732)"
function extractCoords(locationStr = "") {
  const match = locationStr.match(/GPS:\s*([-\d.]+)\s*,\s*([-\d.]+)/i);
  if (!match) return null;
  return { lat: parseFloat(match[1]), lng: parseFloat(match[2]) };
}

// Calculate straight-line distance in km between two coordinates
function getDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Demo Hospital Directory for Coordinator Ambulance Dispatch
const DEMO_HOSPITALS = [
  {
    name: "RG Kar Demo Trauma Center",
    area: "Belgachia, Cossipore, North Kolkata",
    lat: 22.6046,
    lng: 88.3782,
    phone: "033-0000-1001",
  },
  {
    name: "Salt Lake Emergency Hospital (Demo)",
    area: "Salt Lake, Sector V, Bidhannagar",
    lat: 22.5804,
    lng: 88.4178,
    phone: "033-0000-1002",
  },
  {
    name: "Newtown City Care Hospital (Demo)",
    area: "Newtown, Rajarhat, Action Area",
    lat: 22.5958,
    lng: 88.4796,
    phone: "033-0000-1003",
  },
  {
    name: "SSKM Central Relief Hospital (Demo)",
    area: "Bhowanipore, Park Street, South Kolkata",
    lat: 22.5396,
    lng: 88.3425,
    phone: "033-0000-1004",
  },
  {
    name: "Bhangar Rural Health Unit (Demo)",
    area: "Bhangar, South 24 Parganas",
    lat: 22.4956,
    lng: 88.6001,
    phone: "033-0000-1005",
  },
];

function findNearestHospital(request) {
  const sosCoords = extractCoords(request.location);
  const sosLower = (request.location || "").toLowerCase();

  const ranked = DEMO_HOSPITALS.map((hospital) => {
    let distanceKm = null;
    let score = 9999;

    if (sosCoords) {
      distanceKm = getDistanceKm(
        sosCoords.lat,
        sosCoords.lng,
        hospital.lat,
        hospital.lng
      );
      score = distanceKm;
    } else {
      const tokens = hospital.area
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((w) => w.length > 3);
      const matches = tokens.filter((t) => sosLower.includes(t));
      if (matches.length > 0) {
        score = Math.max(1, 5 - matches.length);
      }
    }

    return { ...hospital, distanceKm, score };
  }).sort((a, b) => a.score - b.score);

  return ranked[0];
}

function Coordinator({
  requests,
  shelters = [],
  currentUser,
  onStatusUpdate,
  onAssignVolunteer,
  onPublishAlert,
  onAddShelter,
}) {
  const [selectedVolunteers, setSelectedVolunteers] = useState({});
  const [liveVolunteers, setLiveVolunteers] = useState([]);
  const [passedRequestIds, setPassedRequestIds] = useState([]);
  const [alertTitle, setAlertTitle] = useState("");
  const [alertSeverity, setAlertSeverity] = useState("High");
  const [alertArea, setAlertArea] = useState("");
  const [alertMessage, setAlertMessage] = useState("");

  const [shelterName, setShelterName] = useState("");
  const [shelterArea, setShelterArea] = useState("");
  const [shelterCapacity, setShelterCapacity] = useState("");
  const [shelterFacilities, setShelterFacilities] = useState("");

  // Daily Duty Check-In state for Volunteers
  const [dutyArea, setDutyArea] = useState(currentUser.area || "");
  const [dutyStatus, setDutyStatus] = useState(
    currentUser.availability || "Offline"
  );
  const [coords, setCoords] = useState({
    lat: currentUser.lat || null,
    lng: currentUser.lng || null,
  });
  const [checkinMsg, setCheckinMsg] = useState("");

  const fetchTodayVolunteers = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/volunteers`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        setLiveVolunteers(data);
        const me = data.find(
          (v) =>
            v.phone === currentUser.phone && currentUser.role === "Volunteer"
        );
        if (me) {
          setDutyStatus(me.availability);
        }
      }
    } catch (err) {
      // Keep UI functional if offline
    }
  };

  useEffect(() => {
    fetchTodayVolunteers();
  }, [requests]);

  if (currentUser.role === "Resident") {
    return (
      <div className="content-card">
        <h2>Coordinator & Response Desk</h2>
        <div className="empty-state">
          <Users size={45} />
          <h3>Authorized Personnel Only</h3>
          <p>
            You are currently signed in as a <strong>Resident</strong>. Click{" "}
            <strong>Logout</strong> in the top-right header and sign in as a{" "}
            <strong>Coordinator</strong> or <strong>Volunteer</strong> to
            manage dispatch queues and alerts.
          </p>
        </div>
      </div>
    );
  }

  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ lat: latitude, lng: longitude });
        if (!dutyArea) {
          setDutyArea(`GPS: ${latitude.toFixed(4)},${longitude.toFixed(4)}`);
        }
      },
      () => alert("Unable to fetch GPS. Please enter your area manually.")
    );
  };

  const handleDailyCheckIn = async (newStatus) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/volunteer-checkin`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          area: dutyArea || "Kolkata",
          availability: newStatus,
          lat: coords.lat,
          lng: coords.lng,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDutyStatus(data.volunteer.availability);
        localStorage.setItem("sahayak_user", JSON.stringify(data.volunteer));
        setCheckinMsg(data.message);
        fetchTodayVolunteers();
      } else {
        alert(data.message || "Failed to update duty status.");
      }
    } catch (err) {
      alert("Could not connect to backend server.");
    }
  };

  const handleRapidoAccept = async (requestId) => {
    try {
      const res = await fetch(`${API_BASE}/api/requests/${requestId}/accept`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          volunteerName: currentUser.name,
          volunteerPhone: currentUser.phone,
          volunteerArea: dutyArea || "Field Responder",
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDutyStatus("Busy");
        setCheckinMsg(data.message);
        fetchTodayVolunteers();
      } else {
        alert(data.message || "Request already accepted by another responder.");
      }
    } catch (err) {
      alert("Could not connect to backend server.");
    }
  };

  const handleTrackProgress = async (requestId, nextStage) => {
    try {
      const res = await fetch(`${API_BASE}/api/requests/${requestId}/track`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          trackingStage: nextStage,
          volunteerLiveLocation: dutyArea || "",
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (nextStage === "Rescue Completed") {
          setDutyStatus("Available");
          setCheckinMsg(
            "Rescue completed! You are back Available for SOS pings."
          );
        }
        fetchTodayVolunteers();
      } else {
        alert(data.message || "Failed to update live tracking stage.");
      }
    } catch (err) {
      alert("Could not connect to backend server.");
    }
  };

  const getDistanceToVolunteer = (request) => {
    const sosCoords = extractCoords(request.location);
    if (sosCoords && coords.lat && coords.lng) {
      const dist = getDistanceKm(
        sosCoords.lat,
        sosCoords.lng,
        coords.lat,
        coords.lng
      );
      return { km: dist, label: `${dist.toFixed(1)} km away`, isNear: dist <= 15 };
    }
    if (dutyArea && request.location) {
      const tokens = dutyArea
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((w) => w.length > 3);
      const match = tokens.some((t) =>
        request.location.toLowerCase().includes(t)
      );
      if (match) {
        return { km: 1, label: "Same Zone · Nearby", isNear: true };
      }
    }
    return { km: null, label: "Active Sector", isNear: true };
  };

  // Nearby incoming SOS pings for an Available Volunteer
  const nearbyIncomingPings =
    currentUser.role === "Volunteer" && dutyStatus === "Available"
      ? requests
          .filter(
            (r) => r.status === "New" && !passedRequestIds.includes(r._id)
          )
          .map((r) => ({ ...r, proximity: getDistanceToVolunteer(r) }))
          .filter((r) => r.proximity.isNear)
          .sort((a, b) => (a.proximity.km ?? 50) - (b.proximity.km ?? 50))
      : [];

  // Volunteer's active assigned mission(s)
  const myActiveMissions =
    currentUser.role === "Volunteer"
      ? requests.filter(
          (r) =>
            r.status !== "Resolved" &&
            (r.assignedVolunteerPhone === currentUser.phone ||
              (r.assignedVolunteer &&
                r.assignedVolunteer
                  .toLowerCase()
                  .includes(currentUser.name.toLowerCase())))
        )
      : [];

  const onlineVolunteers = liveVolunteers.filter(
    (v) => v.availability === "Available"
  );

  // Rank today's checked-in volunteers by availability & distance to the SOS location
  const getRankedVolunteersForRequest = (request) => {
    const sosCoords = extractCoords(request.location);
    const sosLower = (request.location || "").toLowerCase();

    return liveVolunteers
      .map((vol) => {
        let proximityLabel = vol.area || "Active Zone";
        let distanceScore = 9999;

        if (sosCoords && vol.lat && vol.lng) {
          const dist = getDistanceKm(
            sosCoords.lat,
            sosCoords.lng,
            vol.lat,
            vol.lng
          );
          distanceScore = dist;
          proximityLabel = `${vol.area || "GPS"} · ${dist.toFixed(1)} km away`;
        } else if (vol.area) {
          const tokens = vol.area
            .toLowerCase()
            .split(/[\s,]+/)
            .filter((w) => w.length > 3);
          const isAreaMatch = tokens.some((t) => sosLower.includes(t));
          if (isAreaMatch) {
            distanceScore = 1;
            proximityLabel = `${vol.area} · Nearby Match`;
          }
        }

        return {
          ...vol,
          distanceScore,
          proximityLabel,
          optionValue: `${vol.name} (${vol.area || "Field Unit"})`,
          optionLabel: `${vol.name} (${proximityLabel}) [${vol.availability}]`,
        };
      })
      .sort((a, b) => {
        if (a.availability === "Available" && b.availability !== "Available")
          return -1;
        if (a.availability !== "Available" && b.availability === "Available")
          return 1;
        return a.distanceScore - b.distanceScore;
      });
  };

  // Filter only active (non-resolved) SOS requests
  const activeRequests = requests.filter((r) => r.status !== "Resolved");
  const hasActiveSOS = activeRequests.length > 0;

  // Find the closest existing "Open" shelter to an SOS request (GPS Haversine + Locality Fallback)
  const findNearestShelter = (sosRequest) => {
    const openShelters = shelters.filter(
      (s) => (s.status || "Open").toLowerCase() === "open"
    );
    if (openShelters.length === 0) return null;

    const sosCoords = extractCoords(sosRequest.location);
    const sosTokens = (sosRequest.location || "")
      .toLowerCase()
      .split(/[\s,()-]+/)
      .filter((w) => w.length > 3);

    const ranked = openShelters
      .map((shelter) => {
        const shelterCoords =
          shelter.lat && shelter.lng
            ? { lat: Number(shelter.lat), lng: Number(shelter.lng) }
            : extractCoords(shelter.area);

        let distanceKm = null;
        let score = 9999;

        if (sosCoords && shelterCoords) {
          distanceKm = getDistanceKm(
            sosCoords.lat,
            sosCoords.lng,
            shelterCoords.lat,
            shelterCoords.lng
          );
          score = distanceKm;
        } else {
          const shelterText = `${shelter.name}${shelter.area}`.toLowerCase();
          const matches = sosTokens.filter((t) => shelterText.includes(t));
          if (matches.length > 0) {
            score = Math.max(1, 5 - matches.length);
          }
        }

        return { shelter, distanceKm, score };
      })
      .sort((a, b) => a.score - b.score);

    const best = ranked[0];
    if (best && best.score <= 15) {
      return best;
    }
    return null;
  };

  // AI Coordinator Co-Pilot: Full Live Situation Summary
  const generateCoordinatorBriefing = () => {
    const criticalList = activeRequests.filter(
      (r) => r.priority === "Critical"
    );
    const highList = activeRequests.filter((r) => r.priority === "High");
    const unassignedUrgent = activeRequests.filter(
      (r) =>
        r.status === "New" &&
        (r.priority === "Critical" || r.priority === "High")
    );
    const availableVols = liveVolunteers.filter(
      (v) => v.availability === "Available"
    );
    const busyVols = liveVolunteers.filter((v) => v.availability === "Busy");
    const stalledRequests = activeRequests.filter(
      (r) => r.status === "Assigned" && !r.reachedAt
    );

    const totalPeopleAffected = activeRequests.reduce(
      (sum, r) => sum + (Number(r.people) || 1),
      0
    );

    // Group active requests by zone to find the busiest hotspot
    const zoneCounts = {};
    activeRequests.forEach((r) => {
      const zone = (r.location || "Unknown Zone").split(",")[0].trim();
      zoneCounts[zone] = (zoneCounts[zone] || 0) + 1;
    });
    const topZoneEntry = Object.entries(zoneCounts).sort(
      (a, b) => b[1] - a[1]
    )[0];

    const hotspotRequest = unassignedUrgent[0] || activeRequests[0] || null;
    const hotspotArea = hotspotRequest
      ? hotspotRequest.location.split(",")[0].trim()
      : topZoneEntry?.[0] || null;

    // Volunteer coverage status
    let coverageStatus = "Adequate";
    if (unassignedUrgent.length > 0 && availableVols.length === 0) {
      coverageStatus = "Critical Shortage";
    } else if (unassignedUrgent.length > availableVols.length) {
      coverageStatus = "Stretched";
    }

    // Build clear summary bullets
    const bullets = [];

    if (activeRequests.length === 0) {
      bullets.push(
        "All SOS requests are resolved or under control. No active emergency hotspot detected."
      );
    } else {
      bullets.push(
        `${activeRequests.length} active SOS request(s) affecting ~${totalPeopleAffected} people (${criticalList.length} Critical, ${highList.length} High). Primary hotspot: ${hotspotArea}.`
      );
    }

    if (availableVols.length > 0) {
      const zones = [
        ...new Set(availableVols.map((v) => v.area || "Active Zone")),
      ]
        .slice(0, 3)
        .join(", ");
      bullets.push(
        `${availableVols.length} volunteer(s) Online & Ready (${zones}) · ${busyVols.length} currently Busy on missions.`
      );
    } else {
      bullets.push(
        `0 volunteers are currently Online (${busyVols.length} Busy). Consider publishing a public advisory or mobilizing backup teams.`
      );
    }

    if (unassignedUrgent.length > 0) {
      bullets.push(
        `${unassignedUrgent.length} urgent request(s) are still unassigned. Top case: ${unassignedUrgent[0].requestId} (${unassignedUrgent[0].category}, Score ${unassignedUrgent[0].priorityScore || 70}/100).`
      );
    }

    if (stalledRequests.length > 0) {
      bullets.push(
        `${stalledRequests.length} assigned mission(s) have not confirmed arrival yet—check responder progress or send backup.`
      );
    }

    // Single clearest recommended action
    let nextAction = "Monitor live incoming SOS pings.";
    if (unassignedUrgent.length > 0 && availableVols.length > 0) {
      const best = getRankedVolunteersForRequest(unassignedUrgent[0]).find(
        (v) => v.availability === "Available"
      );
      nextAction = best
        ? `Dispatch ${best.name} (${best.proximityLabel}) to ${unassignedUrgent[0].requestId}.`
        : `Assign an available volunteer to ${unassignedUrgent[0].requestId}.`;
    } else if (unassignedUrgent.length > 0 && availableVols.length === 0) {
      nextAction = `Publish an alert for ${hotspotArea} and request backup responders.`;
    } else if (stalledRequests.length > 0) {
      nextAction = `Follow up with the responder assigned to ${stalledRequests[0].requestId}.`;
    }

    return {
      summary: bullets[0],
      bullets,
      coverageStatus,
      nextAction,
      criticalCount: criticalList.length,
      highCount: highList.length,
      availableCount: availableVols.length,
      busyCount: busyVols.length,
      totalPeopleAffected,
      hotspotRequest,
      hotspotArea,
    };
  };

  const aiBriefing =
    currentUser.role === "Coordinator" ? generateCoordinatorBriefing() : null;

  const handleAiDraftAlert = () => {
    const target = aiBriefing?.hotspotRequest;
    if (!target) {
      alert("No active SOS requests right now. AI Alert auto-draft is disabled.");
      return;
    }

    const areaName = target.location.split("(")[0].trim();
    const nearestMatch = findNearestShelter(target);
    const shelterGuidance = nearestMatch
      ? `Nearest verified shelter: ${nearestMatch.shelter.name} (${nearestMatch.shelter.area}${
          nearestMatch.distanceKm !== null
            ? ` · ${nearestMatch.distanceKm.toFixed(1)} km away`
            : ""
        }).`
      : "Move to higher ground or await SAHAYAK rescue dispatch.";

    setAlertTitle(
      `Urgent ${target.category} Advisory — ${aiBriefing.hotspotArea}`
    );
    setAlertSeverity(target.priority === "Critical" ? "High" : "Medium");
    setAlertArea(areaName);
    setAlertMessage(
      `Active ${target.category.toLowerCase()} emergency reported near ${aiBriefing.hotspotArea}. ${shelterGuidance} Follow official responder instructions.`
    );
  };

  const handleAiDraftShelter = () => {
    if (!hasActiveSOS) {
      alert("No active SOS hotspot detected. AI Shelter suggestion is disabled.");
      return;
    }

    const highPriorityList = activeRequests.filter(
      (r) => r.priority === "Critical" || r.priority === "High"
    );
    const pool = highPriorityList.length > 0 ? highPriorityList : activeRequests;
    const topRequest = pool[0];

    // 1. Check if an Open shelter already exists near this SOS request
    const nearestMatch = findNearestShelter(topRequest);
    if (nearestMatch) {
      const distText =
        nearestMatch.distanceKm !== null
          ? `${nearestMatch.distanceKm.toFixed(1)} km away`
          : "in the same sector";

      const openNewCamp = window.confirm(
        `AI Nearby Shelter Match Found!\n\n` +
          `Existing Shelter: ${nearestMatch.shelter.name}\n` +
          `Location: ${nearestMatch.shelter.area} (${distText})\n` +
          `Capacity: ${nearestMatch.shelter.capacity}\n\n` +
          `An open shelter already covers this SOS hotspot. Click OK only if you still want to draft an additional overflow relief camp.`
      );

      if (!openNewCamp) return;
    }

    // 2. Draft a new relief camp if no shelter is nearby (or overflow is requested)
    const hotspotShort = topRequest.location.split(",")[0].trim();
    const fullArea = topRequest.location.split("(")[0].trim();
    const totalPeople = pool.reduce(
      (sum, item) => sum + (Number(item.people) || 1),
      0
    );
    const recommendedCap = Math.max(50, Math.ceil((totalPeople + 20) / 25) * 25);

    const categories = pool.map((r) => r.category);
    const facilitySet = new Set([
      "Clean Drinking Water",
      "Power Backup",
      "Dry Rations",
    ]);
    if (
      categories.includes("Medical Emergencies") ||
      categories.includes("Earthquake") ||
      categories.includes("Landslides") ||
      categories.includes("Fire Breakouts")
    ) {
      facilitySet.add("First Aid & Medical Desk");
    }
    if (
      categories.includes("Floods") ||
      categories.includes("Cyclones")
    ) {
      facilitySet.add("Elevated Dry Bedding & Sanitation");
    }

    setShelterName(`${hotspotShort} Emergency Relief Camp`);
    setShelterArea(fullArea);
    setShelterCapacity(
      `${recommendedCap} / ${recommendedCap} spaces available (AI sized for ${totalPeople} affected people)`
    );
    setShelterFacilities(Array.from(facilitySet).join(", "));
  };

  const availableCount = liveVolunteers.filter(
    (v) => v.availability === "Available"
  ).length;
  const newCount = requests.filter((r) => r.status === "New").length;
  const activeCount = requests.filter(
    (r) => r.status === "Assigned" || r.status === "In progress"
  ).length;
  const resolvedCount = requests.filter((r) => r.status === "Resolved").length;

  const handleAlertSubmit = (e) => {
    e.preventDefault();
    onPublishAlert({
      title: alertTitle,
      severity: alertSeverity,
      area: alertArea,
      message: alertMessage,
    });
    setAlertTitle("");
    setAlertArea("");
    setAlertMessage("");
  };

  const handleShelterSubmit = (e) => {
    e.preventDefault();
    onAddShelter({
      name: shelterName,
      area: shelterArea,
      capacity: shelterCapacity,
      facilities: shelterFacilities,
      status: "Open",
    });
    setShelterName("");
    setShelterArea("");
    setShelterCapacity("");
    setShelterFacilities("");
  };

  return (
    <div className="content-card">
      <h2>
        {currentUser.role === "Volunteer"
          ? "Field Volunteer Response Desk"
          : "Coordinator Dispatch Dashboard"}
      </h2>
      <p>
        Signed in as <strong>{currentUser.name}</strong> ({currentUser.role})
      </p>

      {/* VOLUNTEER: 1. Daily Duty Check-In (Go Online / Offline) */}
      {currentUser.role === "Volunteer" && (
        <div
          className="request-card"
          style={{
            borderLeft:
              dutyStatus === "Available"
                ? "5px solid #16a34a"
                : dutyStatus === "Busy"
                ? "5px solid #f59e0b"
                : "5px solid #94a3b8",
            marginTop: "16px",
            marginBottom: "20px",
          }}
        >
          <h3 style={{ margin: 0 }}>
            Responder Status —{" "}
            <span
              style={{
                color:
                  dutyStatus === "Available"
                    ? "#15803d"
                    : dutyStatus === "Busy"
                    ? "#b45309"
                    : "#64748b",
              }}
            >
              {dutyStatus === "Available"
                ? "Online · Receiving Nearby SOS Pings"
                : dutyStatus === "Busy"
                ? "On Active Mission (Busy)"
                : "Offline"}
            </span>
          </h3>
          <small style={{ color: "#64748b" }}>
            Go Online with your GPS/zone to receive instant nearby SOS requests
            and accept missions in one tap.
          </small>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
              marginTop: "12px",
              alignItems: "center",
            }}
          >
            <input
              type="text"
              placeholder="Your Current Area (e.g., Bhangar, Newtown, Salt Lake)"
              value={dutyArea}
              onChange={(e) => setDutyArea(e.target.value)}
              style={{
                flex: 1,
                minWidth: "220px",
                padding: "8px 10px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
              }}
            />
            <button
              type="button"
              onClick={handleDetectGPS}
              style={{
                padding: "8px 12px",
                borderRadius: "6px",
                border: "1px solid #bfdbfe",
                backgroundColor: "#eff6ff",
                color: "#1d4ed8",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              Detect GPS
            </button>
            <button
              type="button"
              className="sos-button"
              style={{
                padding: "8px 14px",
                fontSize: "0.9rem",
                backgroundColor: "#16a34a",
              }}
              onClick={() => handleDailyCheckIn("Available")}
            >
              Go Online (Available Today)
            </button>
            <button
              type="button"
              onClick={() => handleDailyCheckIn("Offline")}
              style={{
                padding: "8px 12px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#f8fafc",
                cursor: "pointer",
              }}
            >
              Go Offline
            </button>
          </div>

          {checkinMsg && (
            <p
              style={{
                marginTop: "8px",
                fontSize: "0.85rem",
                color: "#15803d",
                fontWeight: "600",
              }}
            >
              {checkinMsg}
            </p>
          )}
        </div>
      )}

      {/* VOLUNTEER: 2. Active Accepted Mission Card */}
      {currentUser.role === "Volunteer" && myActiveMissions.length > 0 && (
        <div style={{ marginBottom: "20px" }}>
          <h3 style={{ color: "#1e3a8a" }}>
            Your Active Mission ({myActiveMissions.length})
          </h3>
          {myActiveMissions.map((mission) => (
            <div
              key={mission._id}
              className="request-card"
              style={{
                borderLeft: "5px solid #2563eb",
                backgroundColor: "#eff6ff",
              }}
            >
              <h3>
                {mission.category} — {mission.requestId}
                <span style={getPriorityStyle(mission.priority || "High")}>
                  {mission.priority || "High"} ({mission.priorityScore || 70}
                  /100)
                </span>
              </h3>
              <p>
                <strong>Resident:</strong> {mission.name} ({mission.phone}) ·{" "}
                <strong>People:</strong> {mission.people}
              </p>
              <p>
                <strong>Pickup / SOS Location:</strong> {mission.location}
              </p>
              <p>
                <strong>Details:</strong>{" "}
                {mission.description || "Voice note attached"}
              </p>
              {mission.voiceMessage && (
                <div style={{ marginTop: "8px" }}>
                  <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                    Voice Message:
                  </span>
                  <audio
                    controls
                    src={mission.voiceMessage}
                    style={{ width: "100%", height: "36px", marginTop: "4px" }}
                  />
                </div>
              )}
              <p>
                <strong>Live Trip Stage:</strong>{" "}
                <strong style={{ color: "#1d4ed8" }}>
                  {mission.trackingStage || "Assigned - Preparing"}
                </strong>
                {mission.reachedAt && (
                  <span style={{ color: "#15803d", marginLeft: "8px" }}>
                    ✓ Reached at{" "}
                    {new Date(mission.reachedAt).toLocaleTimeString()}
                  </span>
                )}
              </p>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "10px",
                  marginTop: "10px",
                }}
              >
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    mission.location
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: "7px 12px",
                    backgroundColor: "#1d4ed8",
                    color: "#fff",
                    borderRadius: "6px",
                    textDecoration: "none",
                    fontSize: "0.85rem",
                    fontWeight: "600",
                  }}
                >
                  Navigate to Resident
                </a>
                <a
                  href={`tel:${mission.phone}`}
                  style={{
                    padding: "7px 12px",
                    backgroundColor: "#ffffff",
                    color: "#15803d",
                    border: "1px solid #86efac",
                    borderRadius: "6px",
                    textDecoration: "none",
                    fontSize: "0.85rem",
                    fontWeight: "600",
                  }}
                >
                  Call Resident ({mission.phone})
                </a>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginTop: "12px",
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    handleTrackProgress(mission._id, "En Route to Location")
                  }
                  style={{
                    padding: "7px 12px",
                    borderRadius: "6px",
                    border: "1px solid #93c5fd",
                    backgroundColor: "#ffffff",
                    color: "#1d4ed8",
                    fontWeight: "600",
                    cursor: "pointer",
                  }}
                >
                  1. Start Trip (En Route)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleTrackProgress(mission._id, "Reached Location")
                  }
                  style={{
                    padding: "7px 12px",
                    borderRadius: "6px",
                    border: "1px solid #86efac",
                    backgroundColor: "#dcfce7",
                    color: "#15803d",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >
                  2. Reached Location
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleTrackProgress(mission._id, "Rescue Completed")
                  }
                  style={{
                    padding: "7px 12px",
                    borderRadius: "6px",
                    border: "none",
                    backgroundColor: "#16a34a",
                    color: "#ffffff",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >
                  3. Complete Rescue
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VOLUNTEER: 3. Rapido-Style Incoming Nearby SOS Ping Cards */}
      {currentUser.role === "Volunteer" &&
        dutyStatus === "Available" &&
        nearbyIncomingPings.length > 0 && (
          <div style={{ marginBottom: "20px" }}>
            <h3 style={{ color: "#b91c1c" }}>
              Incoming Nearby SOS Pings ({nearbyIncomingPings.length})
            </h3>
            {nearbyIncomingPings.map((ping) => (
              <div
                key={ping._id}
                className="request-card"
                style={{
                  borderLeft: "5px solid #dc2626",
                  backgroundColor: "#fef2f2",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <h3 style={{ margin: 0 }}>
                    {ping.category} — {ping.requestId}
                    <span style={getPriorityStyle(ping.priority || "High")}>
                      {ping.priority || "High"} ({ping.priorityScore || 70}/100)
                    </span>
                  </h3>
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      backgroundColor: "#dcfce7",
                      color: "#15803d",
                      fontWeight: "700",
                      fontSize: "0.85rem",
                    }}
                  >
                    {ping.proximity.label}
                  </span>
                </div>

                <p style={{ marginTop: "8px" }}>
                  <strong>Location:</strong> {ping.location} ·{" "}
                  <strong>People:</strong> {ping.people}
                </p>
                <p>
                  <strong>Emergency Details:</strong>{" "}
                  {ping.description || "Voice note attached"}
                </p>
                {ping.dispatchReason && (
                  <p style={{ fontSize: "0.85rem", color: "#475569" }}>
                    <strong>AI Reason:</strong> {ping.dispatchReason}
                    {ping.estimatedEta ? ` · ETA: ${ping.estimatedEta}` : ""}
                  </p>
                )}
                {ping.voiceMessage && (
                  <div style={{ marginTop: "8px" }}>
                    <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                      Voice Message:
                    </span>
                    <audio
                      controls
                      src={ping.voiceMessage}
                      style={{ width: "100%", height: "36px", marginTop: "4px" }}
                    />
                  </div>
                )}

                <div
                  style={{
                    display: "flex",
                    gap: "12px",
                    marginTop: "12px",
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    className="sos-button"
                    style={{
                      backgroundColor: "#16a34a",
                      padding: "10px 18px",
                      fontSize: "0.95rem",
                    }}
                    onClick={() => handleRapidoAccept(ping._id)}
                  >
                    Accept SOS Request
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPassedRequestIds([...passedRequestIds, ping._id])
                    }
                    style={{
                      padding: "10px 16px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      backgroundColor: "#ffffff",
                      color: "#475569",
                      fontWeight: "600",
                      cursor: "pointer",
                    }}
                  >
                    Pass
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

      {/* COORDINATOR: Live Available Volunteers Roster */}
      {currentUser.role === "Coordinator" && (
        <div
          className="request-card"
          style={{
            borderLeft: "5px solid #16a34a",
            marginTop: "16px",
            marginBottom: "16px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <h3 style={{ margin: 0 }}>
              Today's Checked-In Field Volunteers ({availableCount} Online)
            </h3>
            <button
              type="button"
              onClick={fetchTodayVolunteers}
              style={{
                padding: "5px 10px",
                fontSize: "0.8rem",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#f8fafc",
                cursor: "pointer",
              }}
            >
              Refresh Roster
            </button>
          </div>

          {liveVolunteers.length === 0 ? (
            <p style={{ marginTop: "8px", color: "#64748b" }}>
              No volunteers are Online yet. Once a Volunteer clicks{" "}
              <strong>Go Online (Available Today)</strong>, they appear here
              with their live GPS zone.
            </p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                gap: "10px",
                marginTop: "12px",
              }}
            >
              {liveVolunteers.map((vol) => (
                <div
                  key={vol._id}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: "1px solid #e2e8f0",
                    backgroundColor:
                      vol.availability === "Available" ? "#f0fdf4" : "#fffbeb",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <strong>{vol.name}</strong>
                    <span
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: "700",
                        padding: "2px 8px",
                        borderRadius: "999px",
                        backgroundColor:
                          vol.availability === "Available"
                            ? "#dcfce7"
                            : "#fef3c7",
                        color:
                          vol.availability === "Available"
                            ? "#15803d"
                            : "#b45309",
                      }}
                    >
                      {vol.availability === "Available"
                        ? "Online"
                        : vol.availability}
                    </span>
                  </div>
                  <small
                    style={{
                      display: "block",
                      color: "#475569",
                      marginTop: "4px",
                    }}
                  >
                    Zone: {vol.area || "Kolkata"} · Phone: {vol.phone}
                  </small>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* COORDINATOR: AI Coordinator Co-Pilot Card */}
      {currentUser.role === "Coordinator" && aiBriefing && (
        <div
          className="request-card"
          style={{
            borderLeft: "5px solid #2563eb",
            backgroundColor: "#f8fafc",
            marginBottom: "20px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            <h3 style={{ margin: 0, color: "#1e3a8a" }}>
              AI Coordinator Co-Pilot — Live Tactical Assistant
            </h3>
            <button
              type="button"
              onClick={handleAiDraftAlert}
              disabled={!hasActiveSOS}
              style={{
                padding: "7px 13px",
                fontSize: "0.82rem",
                borderRadius: "6px",
                border: "1px solid #bfdbfe",
                backgroundColor: hasActiveSOS ? "#eff6ff" : "#f1f5f9",
                color: hasActiveSOS ? "#1e3a8a" : "#64748b",
                fontWeight: "700",
                opacity: !hasActiveSOS ? 0.55 : 1,
                cursor: !hasActiveSOS ? "not-allowed" : "pointer",
              }}
            >
              {hasActiveSOS
                ? "Auto-Draft Alert from SOS Hotspot"
                : "No Active SOS for Auto-Draft"}
            </button>
          </div>

          {/* Quick AI Snapshot Badges */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px",
              marginTop: "10px",
              marginBottom: "10px",
            }}
          >
            <span
              style={{
                padding: "4px 10px",
                borderRadius: "999px",
                fontSize: "0.78rem",
                fontWeight: 700,
                backgroundColor: "#fee2e2",
                color: "#b91c1c",
              }}
            >
              Critical: {aiBriefing.criticalCount}
            </span>
            <span
              style={{
                padding: "4px 10px",
                borderRadius: "999px",
                fontSize: "0.78rem",
                fontWeight: 700,
                backgroundColor: "#fef3c7",
                color: "#b45309",
              }}
            >
              High: {aiBriefing.highCount}
            </span>
            <span
              style={{
                padding: "4px 10px",
                borderRadius: "999px",
                fontSize: "0.78rem",
                fontWeight: 700,
                backgroundColor: "#dcfce7",
                color: "#15803d",
              }}
            >
              Online Volunteers: {aiBriefing.availableCount} (Busy:{" "}
              {aiBriefing.busyCount})
            </span>
            <span
              style={{
                padding: "4px 10px",
                borderRadius: "999px",
                fontSize: "0.78rem",
                fontWeight: 700,
                backgroundColor:
                  aiBriefing.coverageStatus === "Adequate"
                    ? "#e0f2fe"
                    : "#ffedd5",
                color:
                  aiBriefing.coverageStatus === "Adequate"
                    ? "#0369a1"
                    : "#c2410c",
              }}
            >
              Coverage: {aiBriefing.coverageStatus}
            </span>
          </div>

          <ul
            style={{
              margin: "0 0 10px 18px",
              padding: 0,
              color: "#1e293b",
              fontSize: "0.9rem",
              lineHeight: "1.5",
            }}
          >
            {aiBriefing.bullets.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>

          <p
            style={{
              margin: "0 0 10px 0",
              fontSize: "0.88rem",
              color: "#0f172a",
            }}
          >
            <strong>Recommended Next Step:</strong> {aiBriefing.nextAction}
          </p>

          {aiBriefing.hotspotRequest &&
            aiBriefing.hotspotRequest.status === "New" && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  padding: "8px 12px",
                  borderRadius: "6px",
                  backgroundColor: "#eff6ff",
                  border: "1px solid #bfdbfe",
                }}
              >
                <span style={{ fontSize: "0.88rem", color: "#1e40af" }}>
                  <strong>Top AI Action:</strong> Override & assign nearest
                  responder to{" "}
                  <strong>{aiBriefing.hotspotRequest.requestId}</strong> (
                  {aiBriefing.hotspotRequest.category} ·{" "}
                  {aiBriefing.hotspotArea})
                </span>
                <button
                  type="button"
                  className="sos-button"
                  disabled={onlineVolunteers.length === 0}
                  style={{
                    padding: "6px 12px",
                    fontSize: "0.85rem",
                    opacity: onlineVolunteers.length === 0 ? 0.55 : 1,
                    cursor:
                      onlineVolunteers.length === 0 ? "not-allowed" : "pointer",
                  }}
                  onClick={() => {
                    const best = getRankedVolunteersForRequest(
                      aiBriefing.hotspotRequest
                    ).find((v) => v.availability === "Available");
                    if (!best) {
                      alert("No online field volunteers available to dispatch.");
                      return;
                    }
                    onAssignVolunteer(
                      aiBriefing.hotspotRequest._id,
                      best.optionValue
                    );
                  }}
                >
                  {onlineVolunteers.length > 0
                    ? "Approve AI Dispatch"
                    : "No Online Volunteers"}
                </button>
              </div>
            )}
        </div>
      )}

      {/* Stats Summary */}
      <div
        className="stats-grid"
        style={{ marginTop: "16px", marginBottom: "20px" }}
      >
        <div className="stat-card">
          <h2>{requests.length}</h2>
          <p>Total Requests</p>
        </div>
        <div className="stat-card">
          <h2>{newCount}</h2>
          <p>Broadcasting / New</p>
        </div>
        <div className="stat-card">
          <h2>{activeCount}</h2>
          <p>Accepted / In Progress</p>
        </div>
        <div className="stat-card">
          <h2>{resolvedCount}</h2>
          <p>Resolved</p>
        </div>
      </div>

      {/* Coordinator Admin Forms */}
      {currentUser.role === "Coordinator" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "16px",
            marginBottom: "20px",
          }}
        >
          <div className="request-card">
            <h3>Publish Emergency Alert</h3>
            <form
              onSubmit={handleAlertSubmit}
              style={{ display: "grid", gap: "10px", marginTop: "10px" }}
            >
              <input
                placeholder="Alert Title (e.g., Cyclone Watch)"
                value={alertTitle}
                onChange={(e) => setAlertTitle(e.target.value)}
                required
                style={{
                  padding: "8px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                }}
              />
              <div style={{ display: "flex", gap: "10px" }}>
                <select
                  value={alertSeverity}
                  onChange={(e) => setAlertSeverity(e.target.value)}
                  style={{ padding: "8px", borderRadius: "6px" }}
                >
                  <option value="High">High Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="Low">Low Priority</option>
                </select>
                <input
                  placeholder="Affected Area"
                  value={alertArea}
                  onChange={(e) => setAlertArea(e.target.value)}
                  required
                  style={{
                    flex: 1,
                    padding: "8px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                  }}
                />
              </div>
              <input
                placeholder="Recommended safety instruction..."
                value={alertMessage}
                onChange={(e) => setAlertMessage(e.target.value)}
                required
                style={{
                  padding: "8px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                }}
              />
              <button
                type="submit"
                className="sos-button"
                style={{
                  padding: "8px 14px",
                  fontSize: "0.9rem",
                  width: "fit-content",
                }}
              >
                Publish Alert
              </button>
            </form>
          </div>

          <div className="request-card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <h3 style={{ margin: 0 }}>Add Safe Shelter</h3>
              <button
                type="button"
                onClick={handleAiDraftShelter}
                disabled={!hasActiveSOS}
                style={{
                  padding: "6px 12px",
                  fontSize: "0.8rem",
                  borderRadius: "6px",
                  border: "1px solid #a3cfbb",
                  backgroundColor: hasActiveSOS ? "#eaf5ef" : "#f1f5f9",
                  color: hasActiveSOS ? "#0f5132" : "#64748b",
                  fontWeight: "700",
                  opacity: !hasActiveSOS ? 0.55 : 1,
                  cursor: !hasActiveSOS ? "not-allowed" : "pointer",
                }}
              >
                {hasActiveSOS ? "AI Suggest from SOS" : "No Active SOS"}
              </button>
            </div>
            <form
              onSubmit={handleShelterSubmit}
              style={{ display: "grid", gap: "10px", marginTop: "10px" }}
            >
              <input
                placeholder="Shelter Name (e.g., Rajarhat Relief Camp)"
                value={shelterName}
                onChange={(e) => setShelterName(e.target.value)}
                required
                style={{
                  padding: "8px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                }}
              />
              <input
                placeholder="Area / Address"
                value={shelterArea}
                onChange={(e) => setShelterArea(e.target.value)}
                required
                style={{
                  padding: "8px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                }}
              />
              <input
                placeholder="Capacity (e.g., 100 / 150 spaces available)"
                value={shelterCapacity}
                onChange={(e) => setShelterCapacity(e.target.value)}
                required
                style={{
                  padding: "8px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                }}
              />
              <input
                placeholder="Facilities (e.g., Water, First Aid, Power)"
                value={shelterFacilities}
                onChange={(e) => setShelterFacilities(e.target.value)}
                required
                style={{
                  padding: "8px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                }}
              />
              <button
                type="submit"
                className="sos-button"
                style={{
                  padding: "8px 14px",
                  fontSize: "0.9rem",
                  width: "fit-content",
                }}
              >
                Add Shelter
              </button>
            </form>
          </div>
        </div>
      )}

      <h3>All SOS Requests (Live Control Queue)</h3>
      {requests.length === 0 ? (
        <div className="empty-state">
          <Users size={45} />
          <h3>No incoming SOS requests</h3>
          <p>Submitted SOS requests will appear here for coordination.</p>
        </div>
      ) : (
        requests.map((request) => {
          const priority = request.priority || "High";
          const isResolved = request.status === "Resolved";
          const rankedVolunteers = getRankedVolunteersForRequest(request);
          const nearestShelter = !isResolved
            ? findNearestShelter(request)
            : null;
          const availableRanked = rankedVolunteers.filter(
            (v) => v.availability === "Available"
          );
          const allOptions = availableRanked.map((v) => ({
            value: v.optionValue,
            label: v.optionLabel,
          }));

          const defaultChoice = allOptions[0]?.value || "";
          const currentChoice =
            selectedVolunteers[request._id] ||
            (request.assignedVolunteer &&
            request.assignedVolunteer !== "Unassigned" &&
            !request.assignedVolunteer.startsWith("Team ")
              ? request.assignedVolunteer
              : defaultChoice);

          return (
            <div
              className="request-card"
              key={request._id}
              style={{
                opacity: isResolved ? 0.72 : 1,
                borderLeft: isResolved
                  ? "4px solid #94a3b8"
                  : "4px solid var(--green-civic)",
              }}
            >
              <h3>
                {request.category} — {request.requestId}
                <span style={getPriorityStyle(priority)}>
                  AI Priority: {priority} ({request.priorityScore || 70}/100)
                </span>
              </h3>

              <p>
                <strong>Requester:</strong> {request.name} ({request.phone})
              </p>
              <p>
                <strong>Location:</strong> {request.location} ·{" "}
                <strong>People:</strong> {request.people}
              </p>
              <p>
                <strong>Description:</strong>{" "}
                {request.description || "Voice note attached"}
              </p>
              {request.dispatchReason && (
                <p style={{ fontSize: "0.86rem", color: "#475569" }}>
                  <strong>AI Triage Reason:</strong> {request.dispatchReason}
                  {request.estimatedEta ? ` · ETA: ${request.estimatedEta}` : ""}
                </p>
              )}
              {request.voiceMessage && (
                <div style={{ marginTop: "8px", marginBottom: "8px" }}>
                  <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                    Voice Message:
                  </span>
                  <audio
                    controls
                    src={request.voiceMessage}
                    style={{ width: "100%", height: "36px", marginTop: "4px" }}
                  />
                </div>
              )}
              <p>
                <strong>AI Nearest Responder:</strong>{" "}
                {availableRanked[0] ? (
                  `${availableRanked[0].name} (${availableRanked[0].proximityLabel})`
                ) : (
                  <span style={{ color: "#b45309", fontWeight: "600" }}>
                    No volunteer online right now (Suggested specialty:{" "}
                    {request.recommendedTeam || "Rescue Unit"})
                  </span>
                )}
              </p>
              {!isResolved && (
                <p>
                  <strong>AI Nearest Safe Shelter:</strong>{" "}
                  {nearestShelter ? (
                    <span style={{ color: "#0f5132", fontWeight: "700" }}>
                      {nearestShelter.shelter.name} (
                      {nearestShelter.shelter.area}
                      {nearestShelter.distanceKm !== null
                        ? ` · ${nearestShelter.distanceKm.toFixed(1)} km away`
                        : " · Same Sector"}
                      )
                    </span>
                  ) : (
                    <span style={{ color: "#b45309", fontWeight: "600" }}>
                      No open shelter within 15 km — Relief camp recommended
                    </span>
                  )}
                </p>
              )}

              {request.ambulanceNeeded && (
                <p>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "3px 10px",
                      borderRadius: "999px",
                      backgroundColor: "#fee2e2",
                      color: "#b91c1c",
                      fontWeight: "700",
                      fontSize: "0.82rem",
                    }}
                  >
                    Ambulance Requested
                  </span>
                </p>
              )}

              {currentUser.role === "Coordinator" &&
                request.ambulanceNeeded &&
                !isResolved &&
                (() => {
                  const nearestHospital = findNearestHospital(request);
                  return (
                    <div
                      style={{
                        marginTop: "8px",
                        marginBottom: "10px",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        backgroundColor: "#fef2f2",
                        border: "1px solid #fecaca",
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div style={{ fontSize: "0.86rem", color: "#7f1d1d" }}>
                        <strong>Nearest Hospital Ambulance (Demo):</strong>{" "}
                        {nearestHospital.name}
                        {nearestHospital.distanceKm !== null
                          ? ` (${nearestHospital.distanceKm.toFixed(1)} km away)`
                          : ` (${nearestHospital.area})`}
                      </div>
                      <a
                        href={`tel:${nearestHospital.phone}`}
                        onClick={(e) => {
                          e.preventDefault();
                          alert(
                            `DEMO: Calling Ambulance at ${nearestHospital.name}\nPhone: ${nearestHospital.phone}\nPatient Location: ${request.location}`
                          );
                        }}
                        style={{
                          padding: "7px 12px",
                          backgroundColor: "#dc2626",
                          color: "#ffffff",
                          borderRadius: "6px",
                          textDecoration: "none",
                          fontSize: "0.84rem",
                          fontWeight: "700",
                        }}
                      >
                        Call Ambulance ({nearestHospital.phone})
                      </a>
                    </div>
                  );
                })()}

              <p>
                <strong>Assigned Volunteer:</strong>{" "}
                {request.assignedVolunteer || "Unassigned"}
              </p>
              <p>
                <strong>Current Status:</strong>{" "}
                <strong>{request.status}</strong> ·{" "}
                <strong>Live Tracking:</strong>{" "}
                <span style={{ color: "#1d4ed8", fontWeight: "700" }}>
                  {request.trackingStage || "Broadcasting to Nearby Responders"}
                </span>
                {request.reachedAt && (
                  <span
                    style={{
                      color: "#15803d",
                      marginLeft: "8px",
                      fontWeight: "700",
                    }}
                  >
                    ✓ Reached at{" "}
                    {new Date(request.reachedAt).toLocaleTimeString()}
                  </span>
                )}
              </p>

              <div style={{ display: "flex", gap: "10px", margin: "10px 0" }}>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    request.location
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: "6px 12px",
                    backgroundColor: "#eff6ff",
                    color: "#1d4ed8",
                    border: "1px solid #bfdbfe",
                    borderRadius: "6px",
                    textDecoration: "none",
                    fontSize: "0.85rem",
                    fontWeight: "600",
                  }}
                >
                  Open Route in Maps
                </a>
                <a
                  href={`tel:${request.phone}`}
                  style={{
                    padding: "6px 12px",
                    backgroundColor: "#f0fdf4",
                    color: "#15803d",
                    border: "1px solid #bbf7d0",
                    borderRadius: "6px",
                    textDecoration: "none",
                    fontSize: "0.85rem",
                    fontWeight: "600",
                  }}
                >
                  Call Resident ({request.phone})
                </a>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "10px",
                  marginTop: "12px",
                  alignItems: "center",
                }}
              >
                {currentUser.role === "Coordinator" ? (
                  <>
                    <select
                      value={currentChoice}
                      disabled={allOptions.length === 0}
                      onChange={(e) =>
                        setSelectedVolunteers({
                          ...selectedVolunteers,
                          [request._id]: e.target.value,
                        })
                      }
                      style={{ padding: "8px", borderRadius: "6px" }}
                    >
                      {allOptions.length === 0 ? (
                        <option value="">No Online Volunteers</option>
                      ) : (
                        allOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))
                      )}
                    </select>

                    <button
                      className="sos-button"
                      disabled={allOptions.length === 0 || !currentChoice}
                      style={{
                        padding: "8px 14px",
                        fontSize: "0.9rem",
                        opacity:
                          allOptions.length === 0 || !currentChoice ? 0.5 : 1,
                        cursor:
                          allOptions.length === 0 || !currentChoice
                            ? "not-allowed"
                            : "pointer",
                      }}
                      onClick={() =>
                        onAssignVolunteer(request._id, currentChoice)
                      }
                    >
                      {allOptions.length === 0
                        ? "Awaiting Volunteer"
                        : "Override / Assign"}
                    </button>
                  </>
                ) : (
                  request.status === "New" && (
                    <button
                      className="sos-button"
                      style={{
                        padding: "8px 14px",
                        fontSize: "0.9rem",
                        backgroundColor: "#16a34a",
                      }}
                      onClick={() => handleRapidoAccept(request._id)}
                    >
                      Accept SOS Request
                    </button>
                  )
                )}

                <select
                  value={request.status}
                  onChange={(e) => onStatusUpdate(request._id, e.target.value)}
                  style={{ padding: "8px", borderRadius: "6px" }}
                >
                  <option value="New">Status: New</option>
                  <option value="Assigned">Status: Assigned</option>
                  <option value="In progress">Status: In progress</option>
                  <option value="Resolved">Status: Resolved</option>
                </select>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export default Coordinator;