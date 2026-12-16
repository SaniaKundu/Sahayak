export function getPriorityStyle(priority) {
  if (priority === "Critical") {
    return {
      backgroundColor: "#fee2e2",
      color: "#b91c1c",
      padding: "3px 10px",
      borderRadius: "12px",
      fontSize: "0.8rem",
      fontWeight: "bold",
      marginLeft: "8px",
    };
  }
  if (priority === "Moderate") {
    return {
      backgroundColor: "#dcfce7",
      color: "#15803d",
      padding: "3px 10px",
      borderRadius: "12px",
      fontSize: "0.8rem",
      fontWeight: "bold",
      marginLeft: "8px",
    };
  }
  return {
    backgroundColor: "#fef3c7",
    color: "#b45309",
    padding: "3px 10px",
    borderRadius: "12px",
    fontSize: "0.8rem",
    fontWeight: "bold",
    marginLeft: "8px",
  };
}