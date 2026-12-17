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
    # Critical
    ("earthquake building collapsed people trapped under rubble debris", "Critical"),
    ("strong earthquake tremor wall collapse injured inside house", "Critical"),
    ("fire breakout heavy smoke flames gas cylinder leak blast", "Critical"),
    ("short circuit fire burning house trapped inside urgent rescue", "Critical"),
    ("severe bleeding unconscious heart attack chest pain cannot breathe", "Critical"),
    ("pregnant woman in labor critical injury accident heavy blood loss", "Critical"),
    ("elderly person fainted stroke symptoms unconscious medical emergency", "Critical"),
    ("landslide buried house people trapped under mud and boulders", "Critical"),
    ("cyclone storm roof blown off live electric wire fallen trapped", "Critical"),
    ("children trapped in flooded ground floor water entering fast drowning", "Critical"),
    # High
    ("earthquake cracks in wall need urgent evacuation and safety check", "High"),
    ("stranded on rooftop flood water rising around house need boat", "High"),
    ("landslide blocked main road mudslide vehicles stranded need rescue", "High"),
    ("cyclone heavy wind fallen tree blocking exit power outage", "High"),
    ("broken leg fracture injured in storm need ambulance transport", "High"),
    ("diabetic patient ran out of insulin oxygen battery low urgent help", "High"),
    ("family of 5 stuck without clean drinking water or baby food", "High"),
    ("fire smoke nearby need evacuation and fire extinguisher support", "High"),
    # Moderate
    ("waterlogging outside street need update on safe route", "Moderate"),
    ("need food packets and drinking water for 2 days", "Moderate"),
    ("minor cut first aid kit needed at local community hall", "Moderate"),
    ("looking for nearest safe shelter location for family", "Moderate"),
    ("phone battery low need charging station and dry clothes", "Moderate"),
    ("requesting blanket and basic ration supplies after storm", "Moderate"),
    ("area feels unsafe after rain requesting guidance and help", "Moderate"),
]

texts = [item[0] for item in TRAINING_DATA]
labels = [item[1] for item in TRAINING_DATA]

model = make_pipeline(TfidfVectorizer(), LogisticRegression())
model.fit(texts, labels)

# 1. Category base risk (max 40 pts)
CATEGORY_BASE_SCORES = {
    "Fire Breakouts": 38,
    "Earthquake": 38,
    "Landslides": 36,
    "Medical Emergencies": 35,
    "Cyclones": 33,
    "Floods": 31,
    "Others": 20,
}

# 2. Severity & urgency keywords (English + regional transliterations, max 30 pts)
URGENCY_KEYWORDS = {
    "trapped": 12,
    "collapsed": 12,
    "collapse": 10,
    "rubble": 10,
    "buried": 12,
    "drowning": 12,
    "drown": 10,
    "unconscious": 12,
    "fainted": 10,
    "bleeding": 11,
    "blood": 9,
    "rokto": 9,
    "heart attack": 12,
    "chest pain": 11,
    "cannot breathe": 12,
    "breathing": 9,
    "stroke": 12,
    "seizure": 10,
    "blast": 12,
    "explosion": 12,
    "cylinder": 10,
    "gas leak": 11,
    "flames": 10,
    "flame": 9,
    "burning": 10,
    "agun": 10,
    "aag": 10,
    "smoke": 8,
    "dhua": 8,
    "injured": 9,
    "injury": 8,
    "fracture": 8,
    "live wire": 10,
    "electric": 7,
    "bhookamp": 8,
    "bhumikompo": 8,
    "bonna": 8,
    "dhos": 8,
    "jhor": 7,
    "rising water": 9,
    "submerged": 9,
    "stranded": 8,
    "blocked": 6,
    "urgent": 5,
    "bachao": 6,
}

# 3. Vulnerability terms (contributes to group/vulnerability score, max 20 pts total)
VULNERABILITY_KEYWORDS = [
    "child",
    "children",
    "baby",
    "infant",
    "elderly",
    "senior",
    "pregnant",
    "disabled",
    "wheelchair",
    "oxygen",
    "diabetic",
    "insulin",
    "asthma",
]

# Responder directory mapped to the 7 standardized categories
RESPONDER_DIRECTORY = {
    "Earthquake": {
        "team": "Team Bravo - Structural Rescue Squad",
        "eta": "8-12 mins",
        "reason": "Structural extraction & rubble search unit matched to earthquake risk",
    },
    "Floods": {
        "team": "Team Delta - Water Rescue Unit",
        "eta": "10-15 mins",
        "reason": "Swift-water & boat evacuation squad matched to flood conditions",
    },
    "Landslides": {
        "team": "Team Bravo - Heavy Rescue Squad",
        "eta": "12-18 mins",
        "reason": "Debris-clearing & hill-terrain extraction unit prioritized",
    },
    "Cyclones": {
        "team": "Team Echo - Storm & Shelter Response",
        "eta": "10-15 mins",
        "reason": "High-clearance storm response & emergency shelter transfer unit assigned",
    },
    "Fire Breakouts": {
        "team": "Team Charlie - Fire & Rescue Unit",
        "eta": "6-10 mins",
        "reason": "Rapid fire suppression & smoke evacuation unit prioritized",
    },
    "Medical Emergencies": {
        "team": "Team Alpha - Medical Unit",
        "eta": "6-10 mins",
        "reason": "Nearest EMT & trauma-equipped ambulance unit matched to medical urgency",
    },
    "Others": {
        "team": "Community First-Responder Unit",
        "eta": "12-18 mins",
        "reason": "Closest available field volunteer assigned for assessment & support",
    },
}


class SOSInput(BaseModel):
    category: str
    description: str
    people: int = 1


@app.get("/")
def root():
    return {"status": "SAHAYAK AI Triage & Dispatch Service is running!"}


@app.post("/predict-priority")
def predict_priority(data: SOSInput):
    text_lower = (data.description or "").lower()
    combined_text = f"{data.category} {data.description}".lower()
    people_count = max(1, int(data.people or 1))

    # --- Factor 1: Category Base Risk (0–40 pts) ---
    category_score = CATEGORY_BASE_SCORES.get(data.category, 20)

    # --- Factor 2: Severity & Urgency Keywords (0–30 pts) ---
    matched_urgency = []
    raw_keyword_score = 0
    for kw, pts in URGENCY_KEYWORDS.items():
        if kw in text_lower:
            raw_keyword_score += pts
            matched_urgency.append(kw)
    keyword_score = min(30, raw_keyword_score)

    # --- Factor 3: Group Size & Vulnerability (0–20 pts) ---
    if people_count >= 10:
        people_score = 12
    elif people_count >= 5:
        people_score = 9
    elif people_count >= 3:
        people_score = 6
    elif people_count >= 2:
        people_score = 3
    else:
        people_score = 0

    matched_vuln = [kw for kw in VULNERABILITY_KEYWORDS if kw in text_lower]
    vuln_score = min(8, len(matched_vuln) * 4)
    group_vulnerability_score = min(20, people_score + vuln_score)

    # --- Factor 4: ML Model Prediction Adjustment (0–10 pts) ---
    ml_label = model.predict([combined_text])[0]
    probabilities = model.predict_proba([combined_text])[0]
    confidence = float(max(probabilities))

    ml_weights = {"Critical": 10, "High": 6, "Moderate": 2}
    ml_score = ml_weights.get(ml_label, 4)

    # --- Final Score (0–100) & Priority Tier ---
    total_score = min(
        100, category_score + keyword_score + group_vulnerability_score + ml_score
    )

    if total_score >= 80:
        priority = "Critical"
    elif total_score >= 60:
        priority = "High"
    elif total_score >= 40:
        priority = "Moderate"
    else:
        priority = "Low"

    # --- Explainable Dispatch Reason ---
    reason_parts = [f"{data.category} (+{category_score})"]
    if matched_urgency:
        top_kw = ", ".join(matched_urgency[:3])
        reason_parts.append(f"Urgent terms: {top_kw} (+{keyword_score})")
    if people_count > 1:
        reason_parts.append(f"{people_count} people (+{people_score})")
    if matched_vuln:
        top_vuln = ", ".join(matched_vuln[:2])
        reason_parts.append(f"Vulnerable: {top_vuln} (+{vuln_score})")
    reason_parts.append(f"ML {ml_label} (+{ml_score})")

    match = RESPONDER_DIRECTORY.get(data.category, RESPONDER_DIRECTORY["Others"])
    dispatch_reason = f"{', '.join(reason_parts)} — {match['reason']}"

    return {
        "priority": priority,
        "priorityScore": total_score,
        "confidence": round(confidence * 100, 1),
        "recommendedTeam": match["team"],
        "estimatedEta": match["eta"],
        "dispatchReason": dispatch_reason,
        "scoreBreakdown": {
            "categoryScore": category_score,
            "keywordScore": keyword_score,
            "groupVulnerabilityScore": group_vulnerability_score,
            "mlScore": ml_score,
            "mlPredictedLabel": ml_label,
        },
    }