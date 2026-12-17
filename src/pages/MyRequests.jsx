import { ClipboardList } from "lucide-react";
import { getPriorityStyle } from "../utils/priorityStyle";

function MyRequests({ requests, offlineDrafts, onSyncDrafts, currentUser }) {
  const myRequests =
    currentUser?.role === "Resident"
      ? requests.filter(
          (req) =>
            req.name?.trim().toLowerCase() ===
            currentUser.name?.trim().toLowerCase()
        )
      : requests;

  return (
    <div className="content-card">
      <h2>My Help Requests</h2>
      <p>Track your submitted SOS requests and response team assignment.</p>

      {offlineDrafts.length > 0 && (
        <div
          style={{
            backgroundColor: "#fef3c7",
            padding: "12px",
            borderRadius: "8px",
            marginBottom: "16px",
          }}
        >
          <p>
            <strong>{offlineDrafts.length} Offline Draft(s)</strong> saved on
            this device (pending server sync).
          </p>
          <button
            className="sos-button"
            style={{ padding: "6px 12px", fontSize: "0.85rem", marginTop: "8px" }}
            onClick={onSyncDrafts}
          >
            Sync Drafts Now
          </button>
        </div>
      )}

      {offlineDrafts.map((draft) => (
        <div
          className="request-card"
          key={draft.requestId}
          style={{ borderLeft: "4px solid #f59e0b" }}
        >
          <h3>
            {draft.category} — {draft.requestId}
          </h3>
          <p>
            Status: <strong>{draft.status}</strong>
          </p>
          <p>Location: {draft.location}</p>
          <p>
            Description: {draft.description || "Voice note attached"}
          </p>
          {draft.voiceMessage && (
            <div style={{ marginTop: "8px" }}>
              <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                Voice Message:
              </span>
              <audio
                controls
                src={draft.voiceMessage}
                style={{ width: "100%", height: "36px", marginTop: "4px" }}
              />
            </div>
          )}
        </div>
      ))}

      {myRequests.length === 0 && offlineDrafts.length === 0 ? (
        <div className="empty-state">
          <ClipboardList size={45} />
          <h3>No requests yet</h3>
          <p>Submit an SOS request to get started.</p>
        </div>
      ) : (
        myRequests.map((request) => {
          const priority = request.priority || "High";
          return (
            <div className="request-card" key={request._id || request.requestId}>
              <h3>
                {request.category}
                <span style={getPriorityStyle(priority)}>
                  AI Priority: {priority} ({request.priorityScore || 70}/100)
                </span>
              </h3>
              <p>Request ID: {request.requestId}</p>
              <p>Name: {request.name}</p>
              <p>Phone: {request.phone}</p>
              <p>Location: {request.location}</p>
              <p>People: {request.people}</p>
              <p>
                Description: {request.description || "Voice note attached"}
              </p>
              {request.voiceMessage && (
                <div style={{ marginTop: "8px" }}>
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
                Assigned Volunteer:{" "}
                <strong>{request.assignedVolunteer || "Unassigned"}</strong>
              </p>
              <p>
                Estimated Reach Time:{" "}
                <strong>{request.estimatedEta || "10-15 mins"}</strong>
              </p>
              <p>
                Status: <strong>{request.status}</strong>
              </p>
              <small>{new Date(request.createdAt).toLocaleString()}</small>
            </div>
          );
        })
      )}
    </div>
  );
}

export default MyRequests;