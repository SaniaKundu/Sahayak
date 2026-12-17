import { useState } from "react";
import { X, Send, MapPin } from "lucide-react";
import TextAndVoiceInput from "./TextAndVoiceInput";

function SOSForm({ onClose, onSubmit, currentUser }) {
  const [formData, setFormData] = useState({
    name: currentUser?.name || "",
    phone: currentUser?.phone || "",
    category: "Medical Support",
    location: "",
    description: "",
    voiceMessage: "",
    people: "1",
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
          alert("Could not detect location automatically. Please type your address manually.");
        }
      } catch (e) {
        alert("Unable to fetch location. Please type your area/street manually.");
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

    if (!formData.description.trim() && !formData.voiceMessage) {
      alert("Please describe your emergency by typing or recording a voice note.");
      return;
    }

    onSubmit(formData);
  };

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
            <option>Medical Support</option>
            <option>Rescue / Trapped</option>
            <option>Food & Water</option>
            <option>Evacuation Support</option>
            <option>Other</option>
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