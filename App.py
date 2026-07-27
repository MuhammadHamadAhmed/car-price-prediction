from flask import Flask, request, jsonify
from flask_cors import CORS
import joblib
import pandas as pd
import numpy as np
from flask import send_from_directory
import os

app = Flask(__name__, static_folder="frontend/dist", static_url_path="")
CORS(app)  
@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_react(path):
    if path and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, "index.html")


# --- Load model, pipeline, aur dataset ek baar hi (startup pe) ---
model = joblib.load("CarPriceModel.pkl")
pipeline = joblib.load("Pipeline.pkl")
df = pd.read_csv("pakwheel_cars_final_v3.csv")

def build_input_df(data):
    battery = data.get("Battery_kWh")

    battery_value = (
        np.nan if battery in [None, "", 0, "0"]
        else float(battery)
    )

    model = data.get("Model")
    engine_cc = data.get("Engine_CC")
    km_driven = data.get("Km_Driven")

    return pd.DataFrame([{
        "Company": data["Company"],
        "Car_Model": data["Car_Model"],
        "Model": int(model) if model not in [None, ""] else None,
        "Variant": data["Variant"],
        "Engine_CC": float(engine_cc) if engine_cc not in [None, ""] else None,
        "Km_Driven": float(km_driven) if km_driven not in [None, ""] else None,
        "Engine_type": data["Engine_type"],
        "Transmission": data["Transmission"],
        "Battery_kWh": battery_value
    }])


def predict_price_lakh(input_df):
    """Model log1p(price) par train hua hai — is liye raw model.predict()
    ka output seedha 'Lac' nahi hai, balke log-scale value hai. Har jagah
    prediction chahiye, isi function se guzaro taake expm1() kabhi miss
    na ho."""
    transformed = pipeline.transform(input_df)
    prediction_log = model.predict(transformed)[0]
    prediction = np.expm1(prediction_log)
    return float(prediction)


@app.route("/predict", methods=["POST"])
def predict():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "No JSON data received"}), 400
        input_df = build_input_df(data)

        prediction = predict_price_lakh(input_df)

        return jsonify({"estimated_price": round(prediction, 2)})

    except KeyError as e:
        return jsonify({"error": f"Missing field: {str(e)}"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route("/similar-cars", methods=["POST"])
def similar_cars():
    try:
        data = request.get_json()

        # Step 1: Prediction nikalna (price range ke liye zaroori hai)
        input_df = build_input_df(data)
        predicted_price = predict_price_lakh(input_df)

        # --- Type 1: Same Company + Car_Model matches ---
        same_car = df[
            (df["Company"].str.lower() == data["Company"].lower()) &
            (df["Car_Model"].str.lower() == data["Car_Model"].lower())
        ]
        same_car_result = same_car[[
            "Company", "Car_Model", "Model", "Variant",
            "Engine_CC", "Km_Driven", "Engine_type", "Transmission", "prices"
        ]].head(10).to_dict(orient="records")

        # --- Type 2: Price range matches (±15%), kisi bhi Company/Model ---
        lower_bound = predicted_price * 0.85
        upper_bound = predicted_price * 1.15

        price_range_matches = df[
            (df["prices"] >= lower_bound) &
            (df["prices"] <= upper_bound)
        ]
        # Same car ko is list se exclude karte hain taake duplicate na ho
        price_range_matches = price_range_matches[
            ~((price_range_matches["Company"].str.lower() == data["Company"].lower()) &
              (price_range_matches["Car_Model"].str.lower() == data["Car_Model"].lower()))
        ]
        price_range_result = price_range_matches[[
            "Company", "Car_Model", "Model", "Variant",
            "Engine_CC", "Km_Driven", "Engine_type", "Transmission", "prices"
        ]].sort_values(
            by="prices", key=lambda x: (x - predicted_price).abs()
        ).head(10).to_dict(orient="records")

        return jsonify({
            "predicted_price": round(predicted_price, 2),
            "same_car_matches": {
                "count": len(same_car),
                "cars": same_car_result
            },
            "price_range_matches": {
                "range": [round(lower_bound, 2), round(upper_bound, 2)],
                "count": len(price_range_matches),
                "cars": price_range_result
            }
        })

    except KeyError as e:
        return jsonify({"error": f"Missing field: {str(e)}"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route("/market-range", methods=["POST"])
def market_range():
    try:
        data = request.get_json()
        company = data["Company"]
        car_model = data["Car_Model"]

        matches = df[
            (df["Company"].str.lower() == company.lower()) &
            (df["Car_Model"].str.lower() == car_model.lower())
        ]

        if matches.empty:
            return jsonify({
                "message": "Is car ke liye market data available nahi",
                "min_price": None,
                "max_price": None,
                "avg_price": None
            }), 200

        return jsonify({
            "count": len(matches),
            "min_price": round(float(matches["prices"].min()), 2),
            "max_price": round(float(matches["prices"].max()), 2),
            "avg_price": round(float(matches["prices"].mean()), 2)
        })

    except KeyError as e:
        return jsonify({"error": f"Missing field: {str(e)}"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route("/price-comparison", methods=["POST"])
def price_comparison():
    try:
        data = request.get_json()

        # Step 1: Prediction nikalna
        input_df = build_input_df(data)
        predicted_price = round(predict_price_lakh(input_df), 2)

        # Step 2: Market data nikalna
        matches = df[
            (df["Company"].str.lower() == data["Company"].lower()) &
            (df["Car_Model"].str.lower() == data["Car_Model"].lower())
        ]

        if matches.empty:
            return jsonify({
                "estimated_price": predicted_price,
                "comparison": "Market data available nahi is car ke liye"
            })

        avg_price = float(matches["prices"].mean())
        min_price = float(matches["prices"].min())
        max_price = float(matches["prices"].max())

        # Step 3: Comparison logic
        if predicted_price > max_price:
            verdict = "Estimated price market ke max se zyada hai (overpriced)"
        elif predicted_price < min_price:
            verdict = "Estimated price market ke min se kam hai (underpriced)"
        elif predicted_price > avg_price:
            verdict = "Estimated price average se thodi zyada hai"
        elif predicted_price < avg_price:
            verdict = "Estimated price average se thodi kam hai"
        else:
            verdict = "Estimated price average ke barabar hai"

        return jsonify({
            "estimated_price": predicted_price,
            "market_min": round(min_price, 2),
            "market_max": round(max_price, 2),
            "market_avg": round(avg_price, 2),
            "verdict": verdict
        })

    except KeyError as e:
        return jsonify({"error": f"Missing field: {str(e)}"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route("/options", methods=["GET"])
def get_options():
    return jsonify({
        "companies": sorted(df["Company"].dropna().unique().tolist()),
        "engine_types": sorted(df["Engine_type"].dropna().unique().tolist()),
        "transmissions": sorted(df["Transmission"].dropna().unique().tolist())
    })


@app.route("/car-models/<company>", methods=["GET"])
def get_car_models(company):
    matches = df[df["Company"].str.lower() == company.lower()]
    models = sorted(matches["Car_Model"].dropna().unique().tolist())
    return jsonify({"car_models": models})


@app.route("/variants/<company>/<car_model>", methods=["GET"])
def get_variants(company, car_model):
    matches = df[
        (df["Company"].str.lower() == company.lower()) &
        (df["Car_Model"].str.lower() == car_model.lower())
    ]
    variants = sorted(matches["Variant"].dropna().unique().tolist())
    return jsonify({"variants": variants})


if __name__ == "__main__":
    app.run(debug=True, port=5000)