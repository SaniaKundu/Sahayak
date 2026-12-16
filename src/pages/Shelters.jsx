import { useState } from "react";
import { MapPin } from "lucide-react";

function Shelters({ shelters }) {
  const [searchTerm, setSearchTerm] = useState("");

  const filteredShelters = shelters.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.area.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="content-card">
      <h2>Safe Shelters Directory</h2>
      <p>Verified emergency shelters, relief camps, and live capacity.</p>

      <input
        type="text"
        placeholder="Search shelter by name or area (e.g. Newtown, Kolkata)..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        style={{
          width: "100%",
          padding: "10px",
          marginTop: "12px",
          marginBottom: "16px",
          borderRadius: "8px",
          border: "1px solid #cbd5e1",
        }}
      />

      {filteredShelters.length === 0 ? (
        <p>No matching shelters found.</p>
      ) : (
        filteredShelters.map((shelter) => (
          <div
            className="shelter-card"
            key={shelter._id}
            style={{ marginBottom: "12px" }}
          >
            <MapPin />
            <div>
              <h3>
                {shelter.name} — <small>{shelter.status}</small>
              </h3>
              <p>
                <strong>Area:</strong> {shelter.area} ·{" "}
                <strong>Capacity:</strong> {shelter.capacity}
              </p>
              <p>
                <strong>Facilities:</strong> {shelter.facilities}
              </p>
              <div
                style={{
                  marginTop: "8px",
                  display: "flex",
                  gap: "12px",
                  alignItems: "center",
                }}
              >
                <small>{shelter.verifiedBy}</small>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${shelter.name}, ${shelter.area}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: "4px 10px",
                    backgroundColor: "#eff6ff",
                    color: "#1d4ed8",
                    border: "1px solid #bfdbfe",
                    borderRadius: "6px",
                    textDecoration: "none",
                    fontSize: "0.8rem",
                    fontWeight: "600",
                  }}
                >
                  Get Directions
                </a>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default Shelters;