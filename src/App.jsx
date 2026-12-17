import { useState, useEffect } from "react";
import {
  Home as HomeIcon,
  Bell,
  ShieldCheck,
  MapPin,
  ClipboardList,
  Users,
  User as UserIcon,
  LogOut,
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
const AUTH_BASE = `${API_BASE}/api/auth`;

// Helper: attach JWT token to protected API requests
function getAuthHeaders(token) {
  const activeToken = token || localStorage.getItem("sahayak_token");
  return {
    "Content-Type": "application/json",
    ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
  };
}

function App() {
  const [token, setToken] = useState(() =>
    localStorage.getItem("sahayak_token")
  );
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

  const handleLogout = () => {
    setCurrentUser(null);
    setToken(null);
    setRequests([]);
    localStorage.removeItem("sahayak_user");
    localStorage.removeItem("sahayak_token");
    localStorage.removeItem("sahayak_cached_requests");
    setActivePage("Home");
  };

  const fetchRequests = async (activeToken = token) => {
    if (!activeToken) return;
    try {
      const response = await fetch(API_URL, {
        headers: getAuthHeaders(activeToken),
      });
      if (response.status === 401) {
        // Token expired or invalid -> force clean logout
        handleLogout();
        return;
      }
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

  // Verify saved session on load & refresh latest profile
  useEffect(() => {
    if (!token) return;

    const verifySession = async () => {
      try {
        const res = await fetch(`${AUTH_BASE}/me`, {
          headers: getAuthHeaders(token),
        });
        if (res.status === 401) {
          handleLogout();
          return;
        }
        const data = await res.json();
        if (res.ok && data.user) {
          setCurrentUser(data.user);
          localStorage.setItem("sahayak_user", JSON.stringify(data.user));
        }
      } catch {
        // Keep cached user while offline
      }
    };

    verifySession();
  }, [token]);

  useEffect(() => {
    fetchAlerts();
    fetchShelters();

    if (!token) return;
    fetchRequests(token);

    // Live sync every 5 seconds for Rapido-style SOS pings & responder tracking
    const liveSyncInterval = setInterval(() => {
      fetchRequests(token);
    }, 5000);

    return () => clearInterval(liveSyncInterval);
  }, [token]);

  const handleAuthSuccess = (newToken, user) => {
    setToken(newToken);
    setCurrentUser(user);
    localStorage.setItem("sahayak_token", newToken);
    localStorage.setItem("sahayak_user", JSON.stringify(user));
    setActivePage("Home");
  };

  const handleLogin = async ({ phone, password }) => {
    try {
      const response = await fetch(`${AUTH_BASE}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        return { error: data.message || "Login failed." };
      }
      handleAuthSuccess(data.token, data.user);
      return { ok: true };
    } catch {
      return { error: "Cannot connect to backend server." };
    }
  };

  const handleRegister = async (registerData) => {
    try {
      const response = await fetch(`${AUTH_BASE}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(registerData),
      });
      const data = await response.json();
      if (!response.ok) {
        return { error: data.message || "Registration failed." };
      }
      handleAuthSuccess(data.token, data.user);
      return { ok: true };
    } catch {
      return { error: "Cannot connect to backend server." };
    }
  };

  const handleUpdateProfile = async (profileData) => {
    try {
      const response = await fetch(`${AUTH_BASE}/profile`, {
        method: "PATCH",
        headers: getAuthHeaders(token),
        body: JSON.stringify(profileData),
      });
      const data = await response.json();
      if (!response.ok) {
        return { error: data.message || "Failed to update profile." };
      }
      setCurrentUser(data.user);
      localStorage.setItem("sahayak_user", JSON.stringify(data.user));
      if (data.token) {
        setToken(data.token);
        localStorage.setItem("sahayak_token", data.token);
      }
      return { ok: true, message: data.message || "Profile updated!" };
    } catch {
      return { error: "Cannot connect to backend server." };
    }
  };

  const handleSOSSubmit = async (formData) => {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: getAuthHeaders(token),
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
          headers: getAuthHeaders(token),
          body: JSON.stringify({
            name: draft.name,
            phone: draft.phone,
            category: draft.category,
            location: draft.location,
            people: Number(draft.people),
            description: draft.description || "",
            voiceMessage: draft.voiceMessage || "",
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
        headers: getAuthHeaders(token),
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
        headers: getAuthHeaders(token),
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
        headers: getAuthHeaders(token),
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
        headers: getAuthHeaders(token),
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

  if (!currentUser || !token) {
    return (
      <AuthScreen onLogin={handleLogin} onRegister={handleRegister} />
    );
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
    { name: "Profile", icon: UserIcon },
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
            <button
              type="button"
              onClick={() => setActivePage("Profile")}
              title="View Profile"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 0,
                textAlign: "left",
              }}
            >
              <div className="user-avatar">{userInitial}</div>
              <div>
                <span style={{ display: "block", fontWeight: "600" }}>
                  {currentUser.name}
                </span>
                <small style={{ fontSize: "0.75rem", color: "#64748b" }}>
                  {isOffline ? "Offline Mode" : currentUser.role}
                </small>
              </div>
            </button>
            <button
              onClick={handleLogout}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                padding: "6px 10px",
                fontSize: "0.8rem",
                borderRadius: "6px",
                border: "1px solid #fecaca",
                backgroundColor: "#fef2f2",
                color: "#b91c1c",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <LogOut size={14} />
              <span>Logout</span>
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
          {activePage === "Profile" && (
            <ProfileView
              currentUser={currentUser}
              onUpdateProfile={handleUpdateProfile}
              onLogout={handleLogout}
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

function AuthScreen({ onLogin, onRegister }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Resident");
  const [area, setArea] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const strongPasswordRegex =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

  const passwordChecks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const cleanPhone = phone.trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    if (mode === "register" && !strongPasswordRegex.test(password)) {
      setError(
        "Password must be at least 8 characters and include an uppercase letter, lowercase letter, number, and special character."
      );
      return;
    }

    setLoading(true);

    const result =
      mode === "login"
        ? await onLogin({ phone: cleanPhone, password })
        : await onRegister({
            name,
            phone: cleanPhone,
            email,
            password,
            role,
            area,
            inviteCode,
          });

    setLoading(false);
    if (result?.error) {
      setError(result.error);
    }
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
        style={{ maxWidth: "440px", width: "100%", padding: "28px" }}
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

        {/* Mode Switcher Tabs */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "8px",
            marginBottom: "16px",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            style={{
              padding: "9px",
              borderRadius: "8px",
              border: mode === "login" ? "none" : "1px solid #cbd5e1",
              backgroundColor: mode === "login" ? "#0f766e" : "#f8fafc",
              color: mode === "login" ? "#fff" : "#334155",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
            }}
            style={{
              padding: "9px",
              borderRadius: "8px",
              border: mode === "register" ? "none" : "1px solid #cbd5e1",
              backgroundColor: mode === "register" ? "#0f766e" : "#f8fafc",
              color: mode === "register" ? "#fff" : "#334155",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Register
          </button>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: "#fef2f2",
              color: "#b91c1c",
              border: "1px solid #fecaca",
              padding: "9px 12px",
              borderRadius: "8px",
              fontSize: "0.85rem",
              marginBottom: "12px",
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: "10px" }}>
          {mode === "register" && (
            <>
              <label style={{ fontWeight: "600", fontSize: "0.88rem" }}>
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
            </>
          )}

          <label style={{ fontWeight: "600", fontSize: "0.88rem" }}>
            Mobile Number
          </label>
          <input
            type="tel"
            inputMode="numeric"
            pattern="[0-9]{10}"
            maxLength={10}
            value={phone}
            onChange={(e) =>
              setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
            }
            placeholder="Enter 10-digit mobile number"
            title="Enter a valid 10-digit mobile number"
            required
            style={{
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />

          {mode === "register" && (
            <>
              <label style={{ fontWeight: "600", fontSize: "0.88rem" }}>
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                style={{
                  padding: "10px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              />
            </>
          )}

          <label style={{ fontWeight: "600", fontSize: "0.88rem" }}>
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              mode === "register"
                ? "Min 8 chars, A-Z, a-z, 0-9, symbol"
                : "Enter password"
            }
            minLength={mode === "register" ? 8 : undefined}
            required
            style={{
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />

          {mode === "register" && (
            <div
              style={{
                fontSize: "0.78rem",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "4px 10px",
                color: "#64748b",
              }}
            >
              <span
                style={{
                  color: passwordChecks.length ? "#15803d" : "#64748b",
                }}
              >
                {passwordChecks.length ? "✓" : "○"} 8+ characters
              </span>
              <span
                style={{
                  color: passwordChecks.upper ? "#15803d" : "#64748b",
                }}
              >
                {passwordChecks.upper ? "✓" : "○"} 1 uppercase (A–Z)
              </span>
              <span
                style={{
                  color: passwordChecks.lower ? "#15803d" : "#64748b",
                }}
              >
                {passwordChecks.lower ? "✓" : "○"} 1 lowercase (a–z)
              </span>
              <span
                style={{
                  color: passwordChecks.number ? "#15803d" : "#64748b",
                }}
              >
                {passwordChecks.number ? "✓" : "○"} 1 number (0–9)
              </span>
              <span
                style={{
                  color: passwordChecks.special ? "#15803d" : "#64748b",
                }}
              >
                {passwordChecks.special ? "✓" : "○"} 1 symbol (!@#$...)
              </span>
            </div>
          )}

          {mode === "register" && (
            <>
              <label style={{ fontWeight: "600", fontSize: "0.88rem" }}>
                Area / Locality (Optional)
              </label>
              <input
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g., Salt Lake, Newtown, Bhangar"
                style={{
                  padding: "10px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              />

              <label style={{ fontWeight: "600", fontSize: "0.88rem" }}>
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
                <option value="Resident">
                  Resident (Send SOS & View Alerts)
                </option>
                <option value="Volunteer">
                  Volunteer (Field Response Team)
                </option>
                <option value="Coordinator">
                  Coordinator (Manage Dispatch & Alerts)
                </option>
              </select>

              {role === "Coordinator" && (
                <>
                  <label style={{ fontWeight: "600", fontSize: "0.88rem" }}>
                    Coordinator Invite Code
                  </label>
                  <input
                    type="password"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Enter invite code (if required)"
                    style={{
                      padding: "10px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                    }}
                  />
                </>
              )}
            </>
          )}

          <button
            type="submit"
            className="sos-button"
            disabled={loading}
            style={{ justifyContent: "center", marginTop: "8px" }}
          >
            {loading
              ? "Please wait..."
              : mode === "login"
              ? "Sign In to SAHAYAK"
              : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}

function ProfileView({ currentUser, onUpdateProfile, onLogout }) {
  const [name, setName] = useState(currentUser.name || "");
  const [email, setEmail] = useState(currentUser.email || "");
  const [area, setArea] = useState(currentUser.area || "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    setSaving(true);
    const result = await onUpdateProfile({ name, email, area });
    setSaving(false);
    if (result?.error) {
      setError(result.error);
    } else {
      setMessage(result?.message || "Profile updated successfully!");
    }
  };

  return (
    <div className="content-card" style={{ maxWidth: "560px" }}>
      <h2>My Profile</h2>
      <p>Manage your personal details and account privacy settings.</p>

      <div
        className="request-card"
        style={{ marginTop: "16px", marginBottom: "18px" }}
      >
        <p>
          <strong>Role:</strong> {currentUser.role}
        </p>
        <p>
          <strong>Mobile Number:</strong> {currentUser.phone}
        </p>
        <p>
          <strong>Account Status:</strong> Active & Protected
        </p>
        {currentUser.createdAt && (
          <small style={{ color: "#64748b" }}>
            Member since {new Date(currentUser.createdAt).toLocaleDateString()}
          </small>
        )}
      </div>

      {message && (
        <div
          style={{
            backgroundColor: "#f0fdf4",
            color: "#15803d",
            border: "1px solid #bbf7d0",
            padding: "9px 12px",
            borderRadius: "8px",
            fontSize: "0.85rem",
            marginBottom: "12px",
          }}
        >
          {message}
        </div>
      )}
      {error && (
        <div
          style={{
            backgroundColor: "#fef2f2",
            color: "#b91c1c",
            border: "1px solid #fecaca",
            padding: "9px 12px",
            borderRadius: "8px",
            fontSize: "0.85rem",
            marginBottom: "12px",
          }}
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSave} style={{ display: "grid", gap: "10px" }}>
        <label style={{ fontWeight: 600, fontSize: "0.9rem" }}>Full Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          style={{
            padding: "10px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
          }}
        />

        <label style={{ fontWeight: 600, fontSize: "0.9rem" }}>Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Optional email address"
          style={{
            padding: "10px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
          }}
        />

        <label style={{ fontWeight: 600, fontSize: "0.9rem" }}>
          Default Area / Locality
        </label>
        <input
          value={area}
          onChange={(e) => setArea(e.target.value)}
          placeholder="e.g., Salt Lake, Newtown, Bhangar"
          style={{
            padding: "10px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
          }}
        />

        <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
          <button type="submit" className="sos-button" disabled={saving}>
            {saving ? "Saving..." : "Save Changes"}
          </button>
          <button
            type="button"
            onClick={onLogout}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "10px 16px",
              borderRadius: "8px",
              border: "1px solid #fecaca",
              backgroundColor: "#fef2f2",
              color: "#b91c1c",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <LogOut size={16} />
            <span>Log Out</span>
          </button>
        </div>
      </form>
    </div>
  );
}

export default App;