import { useState } from "react";
import { X, Send, MapPin, Sparkles } from "lucide-react";
import TextAndVoiceInput from "./TextAndVoiceInput";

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

const CATEGORY_SUGGESTIONS = {
  Earthquake: [
    "Strong earthquake tremors felt; building has visible cracks and people need urgent rescue.",
    "Trapped inside damaged structure after earthquake; need immediate evacuation and help.",
    "Wall collapsed due to earthquake shaking; injured person needs urgent assistance.",
  ],
  Floods: [
    "Severe flooding and rising water entering the house; need urgent rescue.",
    "Road completely submerged in waterlogging; stranded and need boat evacuation.",
    "Flood water trapped our family indoors; need immediate help and drinking water.",
  ],
  Landslides: [
    "Landslide blocked the main road with mud and boulders; trapped and need urgent help.",
    "Hillside debris and mud sliding near houses; urgent evacuation required.",
    "Road buried under landslide debris; people stranded and need rescue support.",
  ],
  Cyclones: [
    "Heavy cyclone winds damaged the roof and cut power; need urgent shelter and help.",
    "Fallen tree and live electric wire blocking exit during cyclone storm; need rescue.",
    "Severe storm surge and strong winds hitting the area; trapped indoors and need help.",
  ],
  "Fire Breakouts": [
    "Fire breakout with heavy smoke spreading quickly; people trapped and need urgent rescue.",
    "Gas cylinder leak and flames inside the building; immediate fire rescue needed.",
    "Short circuit sparked a fire; flames visible and urgent evacuation help required.",
  ],
  "Medical Emergencies": [
    "Urgent medical emergency: person is unconscious and needs an ambulance immediately.",
    "Severe chest pain and breathing difficulty; need urgent medical assistance.",
    "Accident with heavy bleeding and injury; immediate ambulance and doctor needed.",
  ],
  Others: [
    "Urgent emergency situation here; need immediate rescue and assistance.",
    "Area feels unsafe with immediate danger; please send help urgently.",
    "Stranded and need emergency support, water, and safe shelter.",
  ],
};

function generateAISuggestion(category, location, people) {
  const shortLoc = location
    ? location.split(",")[0].split("(")[0].trim()
    : "our current location";
  const count = Number(people) || 1;
  const peopleText = count === 1 ? "1 person needs" : `${count} people need`;

  const templates = {
    Earthquake: `Strong earthquake tremors hit ${shortLoc}. There is structural damage/rubble and ${peopleText} urgent rescue and safety assistance.`,
    Floods: `Heavy flooding and rising water reported at ${shortLoc}. ${peopleText} urgent evacuation and boat/rescue support immediately.`,
    Landslides: `Landslide with mud and debris has blocked access near ${shortLoc}. ${peopleText} urgent rescue and safe evacuation.`,
    Cyclones: `Severe cyclone winds and storm damage reported at ${shortLoc} (power/tree hazards). ${peopleText} urgent shelter and rescue help.`,
    "Fire Breakouts": `Active fire breakout with heavy smoke at ${shortLoc}. ${peopleText} immediate fire rescue and evacuation assistance.`,
    "Medical Emergencies": `Urgent medical emergency at ${shortLoc}. ${peopleText} an ambulance and immediate medical attention right away.`,
    Others: `Urgent emergency reported at ${shortLoc}. ${peopleText} immediate help and rescue assistance.`,
  };

  return templates[category] || templates.Others;
}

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

function SOSForm({ onClose, onSubmit, currentUser }) {
  const [formData, setFormData] = useState({
    name: currentUser?.name || "",
    phone: currentUser?.phone || "",
    category: "Earthquake",
    location: "",
    description: "",
    voiceMessage: "",
    people: "1",
    ambulanceNeeded: false,
  });

  const [locating, setLocating] = useState(false);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  // Supports both direct string input (typing) and updater function (voice-to-text)
  const handleDescriptionChange = (valueOrUpdater) => {
    setFormData((prev) => ({
      ...prev,
      description:
        typeof valueOrUpdater === "function"
          ? valueOrUpdater(prev.description)
          : valueOrUpdater,
    }));
  };

  const handleAudioChange = (audioData) => {
    setFormData((prev) => ({
      ...prev,
      voiceMessage: audioData,
    }));
  };

  const handleApplyAISuggestion = () => {
    const suggested = generateAISuggestion(
      formData.category,
      formData.location,
      formData.people
    );
    setFormData((prev) => ({
      ...prev,
      description: suggested,
    }));
  };

  const reverseGeocode = async (latitude, longitude) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
      );
      const data = await res.json();
      const placeName =
        data.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

      setFormData((prev) => ({
        ...prev,
        location: `${placeName} (GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
      }));
    } catch (err) {
      setFormData((prev) => ({
        ...prev,
        location: `GPS Coordinates: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
      }));
    }
  };

  const handleDetectLocation = () => {
    setLocating(true);

    const fallbackToNetworkLocation = async () => {
      try {
        const res = await fetch("https://ipapi.co/json/");
        const data = await res.json();
        if (data && data.city) {
          setFormData((prev) => ({
            ...prev,
            location: `${data.city}, ${data.region}, ${data.country_name} (Approx. ${data.latitude}, ${data.longitude})`,
          }));
        } else {
          alert(
            "Could not detect location automatically. Please type your address manually."
          );
        }
      } catch (e) {
        alert(
          "Unable to fetch location. Please type your area/street manually."
        );
      } finally {
        setLocating(false);
      }
    };

    if (!navigator.geolocation) {
      fallbackToNetworkLocation();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        await reverseGeocode(
          position.coords.latitude,
          position.coords.longitude
        );
        setLocating(false);
      },
      () => {
        // Fallback to approximate network location if laptop GPS/Windows location is blocked
        fallbackToNetworkLocation();
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const check = validateDescriptionForCategory(
      formData.category,
      formData.description,
      Boolean(formData.voiceMessage)
    );

    if (!check.valid) {
      alert(check.message);
      return;
    }

    onSubmit(formData);
  };

  const quickSuggestions =
    CATEGORY_SUGGESTIONS[formData.category] || CATEGORY_SUGGESTIONS.Others;

  return (
    <div className="modal-overlay">
      <div className="sos-form">
        <div className="form-header">
          <div>
            <h2>Emergency SOS</h2>
            <p>Submit your request for immediate assistance</p>
          </div>

          <button onClick={onClose} className="close-btn">
            <X />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label>Full Name</label>
          <input
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="Enter your full name"
            required
          />

          <label>Phone Number</label>
          <input
            name="phone"
            type="tel"
            value={formData.phone}
            onChange={handleChange}
            placeholder="Enter active phone number"
            required
          />

          <label>Emergency Category</label>
          <select
            name="category"
            value={formData.category}
            onChange={handleChange}
          >
            <option value="Earthquake">Earthquake</option>
            <option value="Floods">Floods</option>
            <option value="Landslides">Landslides</option>
            <option value="Cyclones">Cyclones</option>
            <option value="Fire Breakouts">Fire Breakouts</option>
            <option value="Medical Emergencies">Medical Emergencies</option>
            <option value="Others">Others</option>
          </select>

          <label>Current Location</label>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <input
              name="location"
              value={formData.location}
              onChange={handleChange}
              placeholder="Enter street/area or use GPS"
              required
              style={{ flex: 1 }}
            />
            <button
              type="button"
              onClick={handleDetectLocation}
              disabled={locating}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #2563eb",
                backgroundColor: "#eff6ff",
                color: "#1d4ed8",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "4px",
                whiteSpace: "nowrap",
              }}
            >
              <MapPin size={16} />
              {locating ? "Locating..." : "Use GPS"}
            </button>
          </div>

          <label>Number of People</label>
          <input
            name="people"
            type="number"
            min="1"
            value={formData.people}
            onChange={handleChange}
            required
          />

          <label>Do you need an Ambulance?</label>
          <div style={{ display: "flex", gap: "10px", marginBottom: "10px" }}>
            <button
              type="button"
              onClick={() =>
                setFormData((prev) => ({ ...prev, ambulanceNeeded: true }))
              }
              style={{
                flex: 1,
                padding: "9px 12px",
                borderRadius: "8px",
                border: formData.ambulanceNeeded
                  ? "2px solid #dc2626"
                  : "1px solid #cbd5e1",
                backgroundColor: formData.ambulanceNeeded
                  ? "#fef2f2"
                  : "#ffffff",
                color: formData.ambulanceNeeded ? "#b91c1c" : "#334155",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >
              Yes, Ambulance Needed
            </button>
            <button
              type="button"
              onClick={() =>
                setFormData((prev) => ({ ...prev, ambulanceNeeded: false }))
              }
              style={{
                flex: 1,
                padding: "9px 12px",
                borderRadius: "8px",
                border: !formData.ambulanceNeeded
                  ? "2px solid #16a34a"
                  : "1px solid #cbd5e1",
                backgroundColor: !formData.ambulanceNeeded
                  ? "#f0fdf4"
                  : "#ffffff",
                color: !formData.ambulanceNeeded ? "#15803d" : "#334155",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >
              No
            </button>
          </div>

          {/* AI Suggested Descriptions based on selected category */}
          <div
            style={{
              backgroundColor: "#f0f9ff",
              border: "1px solid #bae6fd",
              borderRadius: "8px",
              padding: "10px",
              marginTop: "6px",
              marginBottom: "10px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
                marginBottom: "8px",
              }}
            >
              <span
                style={{
                  fontSize: "0.82rem",
                  fontWeight: 700,
                  color: "#0369a1",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <Sparkles size={14} />
                AI Suggestions for {formData.category}
              </span>
              <button
                type="button"
                onClick={handleApplyAISuggestion}
                style={{
                  padding: "5px 10px",
                  borderRadius: "6px",
                  border: "1px solid #0284c7",
                  backgroundColor: "#0284c7",
                  color: "#ffffff",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Auto-Fill with AI
              </button>
            </div>

            <div style={{ display: "grid", gap: "6px" }}>
              {quickSuggestions.map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => handleDescriptionChange(text)}
                  style={{
                    textAlign: "left",
                    padding: "6px 9px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    backgroundColor: "#ffffff",
                    color: "#334155",
                    fontSize: "0.8rem",
                    cursor: "pointer",
                    lineHeight: "1.35",
                  }}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          <TextAndVoiceInput
            description={formData.description}
            onDescriptionChange={handleDescriptionChange}
            onAudioChange={handleAudioChange}
          />

          <button type="submit" className="submit-sos">
            <Send size={18} />
            Submit SOS Request
          </button>
        </form>
      </div>
    </div>
  );
}

export default SOSForm;