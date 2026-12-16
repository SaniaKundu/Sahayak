from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

app = FastAPI(title="SAHAYAK AI Triage & Dispatch Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

TRAINING_DATA = [
    ("severe bleeding unconscious heart attack chest pain cannot breathe", "Critical"),
    ("trapped under collapsed roof building collapse drowning rising water", "Critical"),
    ("pregnant woman in labor critical injury accident heavy blood loss", "Critical"),
    ("elderly person fainted high fever stroke symptoms unconscious", "Critical"),
    ("children trapped in flooded ground floor water entering fast", "Critical"),
    ("fire breakout smoke inhalation burns need immediate rescue", "Critical"),
    ("broken leg fracture injured in storm need ambulance transport", "High"),
    ("stranded on rooftop flood water around house need evacuation", "High"),
    ("diabetic patient ran out of insulin medicine urgent help", "High"),
    ("family of 5 stuck without clean drinking water or baby food", "High"),
    ("power outage medical oxygen concentrator battery running low", "High"),
    ("road blocked fallen tree elderly couple needs evacuation to shelter", "High"),
    ("need food packets and drinking water for 2 days", "Moderate"),
    ("minor cut first aid kit needed at local community hall", "Moderate"),
    ("looking for nearest safe shelter location for family", "Moderate"),
    ("phone battery low need charging station and dry clothes", "Moderate"),
    ("waterlogging outside street need update on safe route", "Moderate"),
    ("requesting blanket and basic ration supplies", "Moderate"),
]

texts = [item[0] for item in TRAINING_DATA]
labels = [item[1] for item in TRAINING_DATA]

model = make_pipeline(TfidfVectorizer(), LogisticRegression())
model.fit(texts, labels)


class SOSInput(BaseModel):
    category: str
    description: str
    people: int = 1


@app.get("/")
def root():
    return {"status": "SAHAYAK AI Triage & Dispatch Service is running!"}


@app.post("/predict-priority")
def predict_priority(data: SOSInput):
    combined_text = f"{data.category} {data.description}".lower()

    predicted_priority = model.predict([combined_text])[0]
    probabilities = model.predict_proba([combined_text])[0]
    confidence = float(max(probabilities))

    if data.people >= 5 and predicted_priority == "Moderate":
        predicted_priority = "High"
    if data.people >= 8 or "Rescue / Trapped" in data.category:
        if predicted_priority == "High":
            predicted_priority = "Critical"

    base_scores = {"Critical": 90, "High": 72, "Moderate": 45}
    score = min(100, base_scores[predicted_priority] + min(data.people * 2, 10))

    # Smart responder matching based on emergency category and urgency
    responder_directory = {
        "Medical Support": {
            "team": "Team Alpha - Medical Unit",
            "eta": "8-12 mins",
            "reason": "Nearest EMT & trauma-equipped unit matched to medical urgency"
        },
        "Rescue / Trapped": {
            "team": "Team Bravo - Rescue Squad",
            "eta": "10-15 mins",
            "reason": "Swift-water & structural extraction squad prioritized"
        },
        "Food & Water": {
            "team": "Team Charlie - Food & Relief",
            "eta": "20-25 mins",
            "reason": "Mobile supply van stocked for multi-person ration delivery"
        },
        "Evacuation Support": {
            "team": "Team Bravo - Rescue Squad",
            "eta": "12-18 mins",
            "reason": "High-clearance transport vehicle assigned for safe shelter transfer"
        }
    }

    match = responder_directory.get(
        data.category,
        {
            "team": "Rohan Das - Field Volunteer",
            "eta": "15 mins",
            "reason": "Closest available community first-responder"
        }
    )

    return {
        "priority": predicted_priority,
        "priorityScore": score,
        "confidence": round(confidence * 100, 1),
        "recommendedTeam": match["team"],
        "estimatedEta": match["eta"],
        "dispatchReason": match["reason"]
    }