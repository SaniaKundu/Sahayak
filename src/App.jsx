import { useState, useEffect } from "react";
import {
  Home as HomeIcon,
  Bell,
  ShieldCheck,
  MapPin,
  ClipboardList,
  Users,
  Menu,
  X,
  Heart,
} from "lucide-react";

import "./App.css";
import SOSForm from "./components/SOSForm";
import Home from "./pages/Home";
import Alerts from "./pages/Alerts";
import SafetyGuide from "./pages/SafetyGuide";
import Shelters from "./pages/Shelters";
import MyRequests from "./pages/MyRequests";
import Coordinator from "./pages/Coordinator";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";
const API_URL = `${API_BASE}/api/requests`;
const ALERTS_URL = `${API_BASE}/api/alerts`;
const SHELTERS_URL = `${API_BASE}/api/shelters`;
const AUTH_URL = `${API_BASE}/api/auth/login`;

function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem("sahayak_user");
    return saved ? JSON.parse(saved) : null;
  });

  const [activePage, setActivePage] = useState("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSOS, setShowSOS] = useState(false);

  const [requests, setRequests] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [offlineDrafts, setOfflineDrafts] = useState(() => {
    const saved = localStorage.getItem("sahayak_offline_drafts");
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const fetchRequests = async () => {
    try {
      const response = await fetch(API_URL);
      const data = await response.json();
      if (response.ok) {
        setRequests(data);
        localStorage.setItem("sahayak_cached_requests", JSON.stringify(data));
      }
    } catch (error) {
      const cached = localStorage.getItem("sahayak_cached_requests");
      if (cached) setRequests(JSON.parse(cached));
    }
  };

  const fetchAlerts = async () => {
    try {
      const response = await fetch(ALERTS_URL);
      const data = await response.json();
      if (response.ok) {
        setAlerts(data);
        localStorage.setItem("sahayak_cached_alerts", JSON.stringify(data));
      }
    } catch (error) {
      const cached = localStorage.getItem("sahayak_cached_alerts");
      if (cached) setAlerts(JSON.parse(cached));
    }
  };

  const fetchShelters = async () => {
    try {
      const response = await fetch(SHELTERS_URL);
      const data = await response.json();
      if (response.ok) {
        setShelters(data);
        localStorage.setItem("sahayak_cached_shelters", JSON.stringify(data));
      }
    } catch (error) {
      const cached = localStorage.getItem("sahayak_cached_shelters");
      if (cached) setShelters(JSON.parse(cached));
    }
  };

  useEffect(() => {
    fetchRequests();
    fetchAlerts();
    fetchShelters();

    // Live sync every 5 seconds for Rapido-style SOS pings & responder tracking
    const liveSyncInterval = setInterval(() => {
      fetchRequests();
    }, 5000);

    return () => clearInterval(liveSyncInterval);
  }, []);

  const handleLogin = async (loginData) => {
    try {
      const response = await fetch(AUTH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });
      const data = await response.json();
      if (!response.ok) {
        alert(data.message || "Sign-in failed");
        return;
      }
      setCurrentUser(data.user);
      localStorage.setItem("sahayak_user", JSON.stringify(data.user));
    } catch (error) {
      alert("Cannot connect to backend server on port 5000.");
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem("sahayak_user");
    setActivePage("Home");
  };

  const handleSOSSubmit = async (formData) => {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          people: Number(formData.people),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        alert("Failed to submit SOS: " + (data.message || "Server error"));
        return;
      }

      setRequests((previous) => [data.request, ...previous]);
      setShowSOS(false);

      alert(
        `SOS submitted successfully!\nRequest ID: ${data.request.requestId}\nAI Triage Priority: ${data.request.priority || "High"} (Score: ${data.request.priorityScore || 70}/100)`
      );
      setActivePage("My Requests");
    } catch (error) {
      const draftRequest = {
        ...formData,
        requestId: "DRAFT-" + Date.now().toString().slice(-6),
        status: "Saved Locally (Not Delivered)",
        createdAt: new Date().toISOString(),
      };
      const updatedDrafts = [draftRequest, ...offlineDrafts];
      setOfflineDrafts(updatedDrafts);
      localStorage.setItem(
        "sahayak_offline_drafts",
        JSON.stringify(updatedDrafts)
      );
      setShowSOS(false);
      alert(
        "Offline mode: SOS saved as a local draft (" +
          draftRequest.requestId +
          "). It will sync once connection returns."
      );
      setActivePage("My Requests");
    }
  };

  const handleSyncDrafts = async () => {
    if (offlineDrafts.length === 0) return;

    const remainingDrafts = [];
    for (const draft of offlineDrafts) {
      try {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: draft.name,
            phone: draft.phone,
            category: draft.category,
            location: draft.location,
            people: Number(draft.people),
            description: draft.description,
          }),
        });
        const data = await response.json();
        if (response.ok) {
          setRequests((prev) => [data.request, ...prev]);
        } else {
          remainingDrafts.push(draft);
        }
      } catch (err) {
        remainingDrafts.push(draft);
      }
    }

    setOfflineDrafts(remainingDrafts);
    localStorage.setItem(
      "sahayak_offline_drafts",
      JSON.stringify(remainingDrafts)
    );
    if (remainingDrafts.length === 0) {
      alert("All offline SOS drafts delivered to the server!");
    }
  };

  const handlePublishAlert = async (alertForm) => {
    try {
      const response = await fetch(ALERTS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(alertForm),
      });
      const data = await response.json();
      if (!response.ok) {
        alert("Failed to publish alert: " + (data.message || "Error"));
        return;
      }
      setAlerts((prev) => [data.alert, ...prev]);
      alert("Alert published to live feed!");
    } catch (error) {
      alert("Cannot connect to backend server.");
    }
  };

  const handleAddShelter = async (shelterForm) => {
    try {
      const response = await fetch(SHELTERS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shelterForm),
      });
      const data = await response.json();
      if (!response.ok) {
        alert("Failed to add shelter: " + (data.message || "Error"));
        return;
      }
      setShelters((prev) => [data.shelter, ...prev]);
      alert("New safe shelter added to live directory!");
    } catch (error) {
      alert("Cannot connect to backend server.");
    }
  };

  const handleStatusUpdate = async (id, newStatus) => {
    try {
      const response = await fetch(`${API_URL}/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await response.json();

      if (!response.ok) {
        alert("Failed to update status: " + (data.message || "Error"));
        return;
      }

      setRequests((previous) =>
        previous.map((req) => (req._id === id ? data.request : req))
      );
    } catch (error) {
      alert("Could not connect to backend server.");
    }
  };

  const handleAssignVolunteer = async (id, volunteerName) => {
    try {
      const response = await fetch(`${API_URL}/${id}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volunteer: volunteerName }),
      });

      const data = await response.json();

      if (!response.ok) {
        alert("Failed to assign volunteer: " + (data.message || "Error"));
        return;
      }

      setRequests((previous) =>
        previous.map((req) => (req._id === id ? data.request : req))
      );
      alert(`Assigned ${volunteerName} to ${data.request.requestId}`);
    } catch (error) {
      alert("Could not connect to backend server.");
    }
  };

  if (!currentUser) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const navigation = [
    { name: "Home", icon: HomeIcon },
    { name: "Alerts", icon: Bell },
    { name: "Safety Guide", icon: ShieldCheck },
    { name: "Shelters", icon: MapPin },
    { name: "My Requests", icon: ClipboardList },
    ...(currentUser.role !== "Resident"
      ? [
          {
            name: "Coordinator",
            label:
              currentUser.role === "Volunteer"
                ? "Field Response"
                : "Coordinator",
            icon: Users,
          },
        ]
      : []),
  ];

  const userInitial = currentUser.name
    ? currentUser.name.charAt(0).toUpperCase()
    : "U";

  return (
    <div className="app">
      {/* Sidebar */}
      <aside className={`sidebar ${menuOpen ? "show" : ""}`}>
        <div className="logo">
          <div className="logo-icon">
            <Heart size={25} />
          </div>
          <div>
            <h2>SAHAYAK</h2>
            <p>Emergency Assistance</p>
          </div>
        </div>

        <div className="nav-title">MAIN MENU</div>

        {navigation.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.name}
              className={`nav-item ${
                activePage === item.name ? "active" : ""
              }`}
              onClick={() => {
                setActivePage(item.name);
                setMenuOpen(false);
              }}
            >
              <Icon size={19} />
              <span>{item.label || item.name}</span>
            </button>
          );
        })}

        <div className="sidebar-bottom">
          <p>SAHAYAK © 2026</p>
          <small>Community Disaster Network</small>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        <header className="topbar">
          <button
            className="menu-button"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>

          <div>
            <h3>
              {activePage === "Coordinator" && currentUser.role === "Volunteer"
                ? "Field Response"
                : activePage}
            </h3>
            <p>Community Emergency Response Platform</p>
          </div>

          <div className="user-profile" style={{ gap: "10px" }}>
            <div className="user-avatar">{userInitial}</div>
            <div>
              <span style={{ display: "block", fontWeight: "600" }}>
                {currentUser.name}
              </span>
              <small style={{ fontSize: "0.75rem", color: "#64748b" }}>
                {isOffline ? "Offline Mode" : currentUser.role}
              </small>
            </div>
            <button
              onClick={handleLogout}
              style={{
                padding: "5px 10px",
                fontSize: "0.8rem",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#f8fafc",
                cursor: "pointer",
              }}
            >
              Switch Role
            </button>
          </div>
        </header>

        {isOffline && (
          <div
            style={{
              backgroundColor: "#fef3c7",
              color: "#92400e",
              padding: "10px 18px",
              fontSize: "0.9rem",
              borderBottom: "1px solid #f59e0b",
            }}
          >
            <strong>Offline / Low-Network Mode:</strong> Showing cached alerts,
            shelters, and safety guide. New SOS requests are saved locally and
            will sync when connectivity returns.
          </div>
        )}

        <div className="page-content">
          {activePage === "Home" && (
            <Home
              onSendSOS={() => setShowSOS(true)}
              requestCount={requests.length}
              alertCount={alerts.length}
              shelterCount={shelters.length}
              currentUser={currentUser}
            />
          )}
          {activePage === "Alerts" && <Alerts alerts={alerts} />}
          {activePage === "Safety Guide" && <SafetyGuide />}
          {activePage === "Shelters" && <Shelters shelters={shelters} />}
          {activePage === "My Requests" && (
            <MyRequests
              requests={requests}
              offlineDrafts={offlineDrafts}
              onSyncDrafts={handleSyncDrafts}
              currentUser={currentUser}
            />
          )}
         {activePage === "Coordinator" && (
            <Coordinator
              requests={requests}
              shelters={shelters}
              currentUser={currentUser}
              onStatusUpdate={handleStatusUpdate}
              onAssignVolunteer={handleAssignVolunteer}
              onPublishAlert={handlePublishAlert}
              onAddShelter={handleAddShelter}
            />
          )}
        </div>

        {showSOS && (
          <SOSForm
            onClose={() => setShowSOS(false)}
            onSubmit={handleSOSSubmit}
            currentUser={currentUser}
          />
        )}
      </main>
    </div>
  );
}

function LoginScreen({ onLogin }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("Resident");

  const handleSubmit = (e) => {
    e.preventDefault();
    onLogin({ name, phone, role });
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#f1f5f9",
        padding: "20px",
      }}
    >
      <div
        className="content-card"
        style={{ maxWidth: "430px", width: "100%", padding: "28px" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginBottom: "18px",
          }}
        >
          <div className="logo-icon">
            <Heart size={25} />
          </div>
          <div>
            <h2 style={{ margin: 0 }}>SAHAYAK</h2>
            <p style={{ margin: 0, color: "#64748b", fontSize: "0.9rem" }}>
              Emergency Support & Coordination Platform
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: "12px" }}>
          <label style={{ fontWeight: "600", fontSize: "0.9rem" }}>
            Full Name
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your name"
            required
            style={{
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />

          <label style={{ fontWeight: "600", fontSize: "0.9rem" }}>
            Mobile Number
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Enter 10-digit mobile number"
            required
            style={{
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />

          <label style={{ fontWeight: "600", fontSize: "0.9rem" }}>
            Access Role
          </label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            style={{
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          >
            <option value="Resident">Resident (Send SOS & View Alerts)</option>
            <option value="Volunteer">Volunteer (Field Response Team)</option>
            <option value="Coordinator">
              Coordinator (Manage Dispatch & Alerts)
            </option>
          </select>

          <button
            type="submit"
            className="sos-button"
            style={{ justifyContent: "center", marginTop: "8px" }}
          >
            Continue to SAHAYAK
          </button>
        </form>
      </div>
    </div>
  );
}

export default App;