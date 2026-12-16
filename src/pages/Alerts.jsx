import { Bell, AlertTriangle } from "lucide-react";

function Alerts({ alerts }) {
  return (
    <div className="content-card">
      <h2>Emergency Alerts</h2>
      <p>Verified local warnings and real-time community safety updates.</p>

      {alerts.length === 0 ? (
        <div className="empty-state">
          <Bell size={45} />
          <h3>No active alerts</h3>
          <p>All clear at the moment.</p>
        </div>
      ) : (
        alerts.map((alertItem) => (
          <div
            className="alert-box"
            key={alertItem._id}
            style={{ marginBottom: "14px" }}
          >
            <AlertTriangle />
            <div>
              <h3>
                {alertItem.title}{" "}
                <small style={{ fontSize: "0.8rem", opacity: 0.8 }}>
                  ({alertItem.severity} Priority · {alertItem.area})
                </small>
              </h3>
              <p>{alertItem.message}</p>
              <span>
                Verified Alert ·{" "}
                {new Date(alertItem.createdAt).toLocaleString()}
              </span>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default Alerts;