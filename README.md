# GuardianLink V2 — Wearable Silent Emergency Alert Companion

Web companion application for the **Wearable Silent Emergency Alert Band** (an ECE Embedded + IoT personal safety project built around an **ESP32-C3-MINI-1 + ICM-42605 motion sensor** hardware architecture).

**Live Deployment:** [guardian-link-v2.vercel.app](https://guardian-link-v2.vercel.app)

---

## Features
- **Hands-Free Wearable Integration:** Pairs with the wearable SOS band state (`paired`, `connected`, `battery telemetry`) for silent emergency triggering.
- **7-Second SOS Cancellation Countdown:** Prevents false alarms before dispatching alerts.
- **Live Geolocation & Nearest Police Directory:** Captures GPS coordinates and looks up nearby emergency stations.
- **AI Emergency Guidance:** Integrates `@google/genai` (`geminiService`) to provide contextual safety instructions during active alerts.
- **Emergency Contact Management:** Configure guardian contacts (`+91` / custom prefix) and local emergency numbers (`112`).

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite
- **AI Intelligence:** Google Gemini (`@google/genai`)
- **Hardware Target:** ESP32-C3-MINI-1, ICM-42605 IMU, TP4056 Li-Po Power Management

## Run Locally
```bash
npm install
# Add GEMINI_API_KEY in .env.local
npm run dev
```

---

## Development Note
Wearable SOS hardware architecture (`ESP32-C3-MINI-1` + `ICM-42605`) and safety requirements designed by **Sriram C.**; the React/TypeScript companion web app was built using **AI-assisted prototyping** (Google AI Studio).
