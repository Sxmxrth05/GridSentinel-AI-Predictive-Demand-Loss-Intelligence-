import os
import json
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from openai import OpenAI

# ==========================================
# LAYER 1: CONFIGURATION & SECURITY
# ==========================================
load_dotenv()

# Dynamically switch between Local Ollama and Cloud Provider
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "http://localhost:11434/v1")
LLM_API_KEY = os.getenv("LLM_API_KEY", "ollama")

client = OpenAI(
    base_url=LLM_BASE_URL,
    api_key=LLM_API_KEY,
)

app = FastAPI(
    title="GridSentinel Core API",
    description="Backend Decision-Support Layer for BESCOM Predictive Intelligence",
    version="1.0-alpha"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==========================================
# LAYER 2: ML INFERENCE ENGINES (Mocked for Prototype)
# ==========================================
# In production, these classes would load XGBoost/Isolation Forest .pkl files
class TheftDetectionEngine:
    """Handles Part B: Anomaly & Theft Detection using DTW & Isolation Forests."""
    @staticmethod
    def get_meter_audit(meter_id: str):
        # Simulated database hit for the hackathon
        database = {
            "MTR-1042": {
                "meter_id": "MTR-1042",
                "cass_score": 82,
                "operational_band": "Priority dispatch",
                # New: Time-series data for the DTW Divergence Chart
                "dtw_series": [
                    {"hour": "00:00", "target": 1.1, "peer_avg": 1.0},
                    {"hour": "04:00", "target": 0.8, "peer_avg": 0.9},
                    {"hour": "08:00", "target": 4.8, "peer_avg": 2.1}, # Start of divergence
                    {"hour": "12:00", "target": 5.4, "peer_avg": 2.4}, # Peak divergence
                    {"hour": "16:00", "target": 4.9, "peer_avg": 2.3}, 
                    {"hour": "20:00", "target": 1.6, "peer_avg": 1.4}
                ],
                "xai_shap_values": [
                    {"feature": "DTW Divergence (Peer Group)", "impact": 0.35},
                    {"feature": "Isolation Forest Outlier", "impact": 0.22},
                    {"feature": "Phase Voltage Drop", "impact": 0.18}
                ]
            }
        }
        return database.get(meter_id)

class DemandForecastingEngine:
    """Handles Part A: Localized Demand Prediction using XGBoost/LSTMs."""
    @staticmethod
    def get_transformer_stress(transformer_id: str):
        # Simulated database hit for the hackathon
        database = {
            "DT-KOR-44": {
                "transformer_id": "DT-KOR-44",
                "gsi_score": 68,
                "action": "Derate by 15%",
                "stress_factors": [
                    { "parameter": "XGBoost Predicted Load (L95)", "value": "1.2x Nameplate" },
                    { "parameter": "Thermal Constraints (Θ)", "value": "34°C ambient" },
                    { "parameter": "EV Cluster Risk", "value": "High (18:00-22:00)" }
                ]
            }
        }
        return database.get(transformer_id)

# ==========================================
# LAYER 3: THE PRIVACY & ANONYMIZATION SHIELD
# ==========================================
def anonymize_for_llm(data: dict, asset_type: str) -> dict:
    """
    Non-Negotiable Constraint: Strips PII and exact grid coordinates 
    before sending data to hosted LLMs.
    """
    safe_payload = data.copy()
    if asset_type == "meter":
        safe_payload["meter_id"] = "[REDACTED_METER_ID]"
        safe_payload["location"] = "[REDACTED_ZONE]"
    elif asset_type == "transformer":
        safe_payload["transformer_id"] = "[REDACTED_TRANSFORMER_ID]"
        safe_payload["location"] = "[REDACTED_ZONE]"
    return safe_payload

# ==========================================
# LAYER 4: API GATEWAY (Routes for React Frontend)
# ==========================================

@app.get("/api/anomaly/{meter_id}", tags=["Part B: Theft Detection"])
async def fetch_anomaly_data(meter_id: str):
    """Fetches Explainable AI (SHAP) metrics for a flagged meter."""
    data = TheftDetectionEngine.get_meter_audit(meter_id)
    if not data:
        raise HTTPException(status_code=404, detail="Meter telemetry not found.")
    return data

@app.get("/api/demand/{transformer_id}", tags=["Part A: Demand Prediction"])
async def fetch_demand_data(transformer_id: str):
    """Fetches Grid Stress Index (GSI) metrics for a transformer."""
    data = DemandForecastingEngine.get_transformer_stress(transformer_id)
    if not data:
        raise HTTPException(status_code=404, detail="Transformer telemetry not found.")
    return data

# ==========================================
# LAYER 5: LLM ORCHESTRATOR
# ==========================================
class ChatRequest(BaseModel):
    message: str

@app.post("/api/chat", tags=["Orchestrator"])
async def process_chat_intent(request: ChatRequest):
    user_msg = request.message.lower()
    
    # Intent Routing based on keywords
    if "1042" in user_msg or "meter" in user_msg or "theft" in user_msg:
        target_id = "MTR-1042"
        target_type = "meter"
        raw_data = TheftDetectionEngine.get_meter_audit(target_id)
    elif "44" in user_msg or "transformer" in user_msg or "stress" in user_msg:
        target_id = "DT-KOR-44"
        target_type = "transformer"
        raw_data = DemandForecastingEngine.get_transformer_stress(target_id)
    else:
        return {
            "response": "GridSentinel Node Alpha online. I monitor anomaly clusters and transformer stress. Ask me about MTR-1042 or DT-KOR-44.",
            "trigger_xai": False
        }

    # Pass through the Privacy Shield
    safe_data = anonymize_for_llm(raw_data, target_type)

    # Generate Dynamic Intelligence Report
    system_directive = f"""
    You are GridSentinel, an AI diagnostic system for BESCOM distribution.
    Analyze this telemetry data: {json.dumps(safe_data)}
    
    Task: Write a highly professional, concise 2-sentence intelligence report. 
    Acknowledge the core risk factors and recommend the suggested action.
    Rule: You must always refer to the subject as "the flagged asset" instead of using its ID. Do not mention that data is anonymized or redacted.
    """

    try:
        chat_completion = client.chat.completions.create(
            messages=[
                {"role": "system", "content": system_directive},
                {"role": "user", "content": request.message}
            ],
            model="llama3.2", 
            temperature=0.1, # Low temperature for strict, analytical outputs
        )
        ai_response = chat_completion.choices[0].message.content
        
    except Exception as e:
        print(f"Ollama API Error: {type(e).__name__}: {e}")
        ai_response = "System timeout: Unable to reach the reasoning cluster."

    # Return the LLM text + the triggers to open the React UI panels
    return {
        "response": ai_response,
        "trigger_xai": True,
        "target_id": target_id,
        "target_type": target_type
    }