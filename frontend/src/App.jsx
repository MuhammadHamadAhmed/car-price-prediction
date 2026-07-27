import { useState, useEffect } from "react";
import axios from "axios";
import "./App.css";

const API_BASE = "";

function App() {
  // Dropdown options (backend se aayenge)
  const [companies, setCompanies] = useState([]);
  const [carModels, setCarModels] = useState([]);
  const [variants, setVariants] = useState([]);
  const [engineTypes, setEngineTypes] = useState([]);
  const [transmissions, setTransmissions] = useState([]);

  // Form values
  const [formData, setFormData] = useState({
    Company: "",
    Car_Model: "",
    Variant: "",
    Model: "",
    Engine_CC: "",
    Km_Driven: "",
    Engine_type: "",
    Transmission: "",
    Battery_kWh: ""
  });

  // Loading + result states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [similarCars, setSimilarCars] = useState(null);

  // --- Step 1: Page load hote hi companies/engine_types/transmissions load karo ---
  useEffect(() => {
    axios.get(`${API_BASE}/options`)
      .then((res) => {
        setCompanies(res.data.companies);
        setEngineTypes(res.data.engine_types);
        setTransmissions(res.data.transmissions);
      })
      .catch(() => setError("Options load nahi ho payin. Flask server chal raha hai?"));
  }, []);

  // --- Step 2: Company change hone pe Car_Model dropdown update karo ---
  const handleCompanyChange = (company) => {
    setFormData({ ...formData, Company: company, Car_Model: "", Variant: "" });
    setCarModels([]);
    setVariants([]);

    if (company) {
      axios.get(`${API_BASE}/car-models/${encodeURIComponent(company)}`)
        .then((res) => setCarModels(res.data.car_models))
        .catch(() => setError("Car models load nahi ho paye."));
    }
  };

  // --- Step 3: Car_Model change hone pe Variant dropdown update karo ---
  const handleCarModelChange = (carModel) => {
    setFormData({ ...formData, Car_Model: carModel, Variant: "" });
    setVariants([]);

    if (carModel) {
      axios.get(`${API_BASE}/variants/${encodeURIComponent(formData.Company)}/${encodeURIComponent(carModel)}`)
        .then((res) => setVariants(res.data.variants))
        .catch(() => setError("Variants load nahi hue."));
    }
  };

  // --- Baaki fields ke liye generic handler ---
  const handleChange = (field, value) => {
    setFormData({ ...formData, [field]: value });
  };

  // --- Step 4: Submit — predict + similar-cars dono call karo ---
  const handleSubmit = async () => {
    setError("");
    setResult(null);
    setSimilarCars(null);
    setLoading(true);

    const payload = {
      ...formData,
      Model: Number(formData.Model),
      Engine_CC: Number(formData.Engine_CC),
      Km_Driven: Number(formData.Km_Driven),
      Battery_kWh: formData.Battery_kWh === "" ? null : Number(formData.Battery_kWh)
    };

    try {
      const [comparisonRes, similarRes] = await Promise.all([
        axios.post(`${API_BASE}/price-comparison`, payload),
        axios.post(`${API_BASE}/similar-cars`, payload)
      ]);
      setResult(comparisonRes.data);
      setSimilarCars(similarRes.data);
    } catch (err) {
      setError(err.response?.data?.error || "Prediction fail ho gayi. Fields check karein.");
    } finally {
      setLoading(false);
    }
  };

  const isFormComplete = formData.Company && formData.Car_Model && formData.Variant &&
    formData.Model && formData.Engine_CC && formData.Km_Driven &&
    formData.Engine_type && formData.Transmission;

  return (
    <div className="page">
      <header className="header">
        <h1>Car Price Predictor</h1>
        <p className="subtitle">XGBoost-powered valuation from PakWheels market data</p>
      </header>

      <div className="grid">
        {/* LEFT: FORM */}
        <div className="card form-card">
          <h2>Car details</h2>

          <div className="field">
            <label>Company</label>
            <input
              list="companies-list"
              placeholder="Type to search..."
              value={formData.Company}
              onChange={(e) => handleCompanyChange(e.target.value)}
            />
            <datalist id="companies-list">
              {companies.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>

          <div className="field">
            <label>Car model</label>
            <input
              list="car-models-list"
              placeholder="Type to search..."
              value={formData.Car_Model}
              onChange={(e) => handleCarModelChange(e.target.value)}
              disabled={!formData.Company}
            />
            <datalist id="car-models-list">
              {carModels.map((m) => <option key={m} value={m} />)}
            </datalist>
          </div>

          <div className="field">
            <label>Variant</label>
            <input
              list="variants-list"
              placeholder="Type to search..."
              value={formData.Variant}
              onChange={(e) => handleChange("Variant", e.target.value)}
              disabled={!formData.Car_Model}
            />
            <datalist id="variants-list">
              {variants.map((v) => <option key={v} value={v} />)}
            </datalist>
          </div>

          <div className="row-2">
            <div className="field">
              <label>Year</label>
              <input type="number" placeholder="2019" value={formData.Model} onChange={(e) => handleChange("Model", e.target.value)} />
            </div>
            <div className="field">
              <label>Km driven</label>
              <input type="number" placeholder="26755" value={formData.Km_Driven} onChange={(e) => handleChange("Km_Driven", e.target.value)} />
            </div>
          </div>

          <div className="row-2">
            <div className="field">
              <label>Engine CC</label>
              <input type="number" placeholder="1500" value={formData.Engine_CC} onChange={(e) => handleChange("Engine_CC", e.target.value)} />
            </div>
            <div className="field">
              <label>Battery kWh (optional)</label>
              <input type="number" placeholder="—" value={formData.Battery_kWh} onChange={(e) => handleChange("Battery_kWh", e.target.value)} />
            </div>
          </div>

          <div className="row-2">
            <div className="field">
              <label>Engine type</label>
              <select value={formData.Engine_type} onChange={(e) => handleChange("Engine_type", e.target.value)}>
                <option value="">Select</option>
                {engineTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Transmission</label>
              <select value={formData.Transmission} onChange={(e) => handleChange("Transmission", e.target.value)}>
                <option value="">Select</option>
                {transmissions.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <button className="submit-btn" onClick={handleSubmit} disabled={!isFormComplete || loading}>
            {loading ? <span className="spinner"></span> : "Predict price"}
          </button>

          {error && <p className="error-text">{error}</p>}
        </div>

        {/* RIGHT: RESULTS */}
        <div className="results-col">
          {loading && (
            <div className="card center-card">
              <span className="spinner spinner-lg"></span>
              <p className="loading-text">Calculating estimate...</p>
            </div>
          )}

          {!loading && !result && (
            <div className="card center-card">
              <p className="placeholder-text">Fill the form and hit predict to see the valuation.</p>
            </div>
          )}

          {!loading && result && (
            <>
              <div className="card price-card">
                <label>Estimated price</label>
                <h2 className="price-value">PKR {result.estimated_price} lac</h2>
                {result.verdict && <p className="verdict">{result.verdict}</p>}
              </div>

              {result.market_min !== undefined && (
                <div className="card">
                  <label>Market range</label>
                  <p className="range-hint">
                    Similar cars bik rahi hain <strong>{result.market_min}</strong> se <strong>{result.market_max}</strong> lac ke darmiyan
                  </p>
                  <Gauge min={result.market_min} max={result.market_max} value={result.estimated_price} avg={result.market_avg} />
                  <div className="gauge-labels">
                    <span>Min<br/>{result.market_min}</span>
                    <span className="gauge-avg-label">Average<br/>{result.market_avg}</span>
                    <span>Max<br/>{result.market_max}</span>
                  </div>
                  <p className="range-hint" style={{marginTop: "8px"}}>
                    Safed line aapki car ki estimated price ({result.estimated_price}) dikha rahi hai is range mein.
                  </p>
                </div>
              )}

              {similarCars?.same_car_matches?.cars?.length > 0 && (
                <div className="card">
                  <label>Isi car ki dusri listings ({similarCars.same_car_matches.count})</label>
                  <div className="similar-list">
                    {similarCars.same_car_matches.cars.slice(0, 5).map((c, i) => (
                      <div className="similar-row" key={i}>
                        <span>{c.Company} {c.Car_Model} {c.Model} — {c.Variant}</span>
                        <span className="similar-price">{c.prices} lac</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {similarCars?.price_range_matches?.cars?.length > 0 && (
                <div className="card">
                  <label>Isi budget mein doosri cars ({similarCars.price_range_matches.count})</label>
                  <div className="similar-list">
                    {similarCars.price_range_matches.cars.slice(0, 5).map((c, i) => (
                      <div className="similar-row" key={i}>
                        <span>{c.Company} {c.Car_Model} {c.Model}</span>
                        <span className="similar-price">{c.prices} lac</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Gauge component: speedometer-style market range indicator ---
function Gauge({ min, max, value, avg }) {
  const percent = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  return (
    <div className="gauge-track">
      <div className="gauge-fill" style={{ width: `${percent}%` }}></div>
      <div className="gauge-needle" style={{ left: `${percent}%` }}></div>
    </div>
  );
}

export default App;