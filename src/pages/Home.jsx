import {
  Heart,
  AlertTriangle,
  ClipboardList,
  MapPin,
  Users,
} from "lucide-react";

function Home({
  onSendSOS,
  requestCount,
  alertCount,
  shelterCount,
  currentUser,
}) {
  return (
    <>
      <section className="welcome-banner">
        <div>
          <span className="tag">LIVE EMERGENCY RESPONSE NETWORK</span>
          <h1>Hello, {currentUser.name}.</h1>
          <p>
            Request immediate emergency assistance, check verified local
            alerts, and locate open safe shelters nearby.
          </p>

          <button className="sos-button" onClick={onSendSOS}>
            <AlertTriangle size={19} />
            SEND SOS
          </button>
        </div>

        <div className="welcome-icon">
          <Heart size={85} />
        </div>
      </section>

      <h2 className="section-heading">Live System Overview</h2>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon red">
            <AlertTriangle />
          </div>
          <h2>{String(alertCount).padStart(2, "0")}</h2>
          <p>Active Alerts</p>
        </div>

        <div className="stat-card">
          <div className="stat-icon blue">
            <ClipboardList />
          </div>
          <h2>{String(requestCount).padStart(2, "0")}</h2>
          <p>Help Requests</p>
        </div>

        <div className="stat-card">
          <div className="stat-icon green">
            <MapPin />
          </div>
          <h2>{String(shelterCount).padStart(2, "0")}</h2>
          <p>Safe Shelters</p>
        </div>

        <div className="stat-card">
          <div className="stat-icon purple">
            <Users />
          </div>
          <h2>05</h2>
          <p>Response Units</p>
        </div>
      </div>

      <h2 className="section-heading">Emergency Advisory</h2>

      <div className="info-card">
        <AlertTriangle color="#e65b52" />
        <div>
          <h3>Community Safety & Official Helplines</h3>
          <p>
            Use the SEND SOS button with GPS location to notify local response
            teams immediately. In life-threatening situations, also dial your
            national emergency helpline (112).
          </p>
        </div>
      </div>
    </>
  );
}

export default Home;