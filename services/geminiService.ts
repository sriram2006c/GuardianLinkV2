import { GoogleGenerativeAI } from "@google/generative-ai"; // Fixed package name

// Remove the curly braces and the 'apiKey:' label
const ai = new GoogleGenerativeAI(import.meta.env.VITE_GEMINI_API_KEY);

export interface SOSResponse {
  advice: string;
  nearbyPolice: any[];
}

export const searchPoliceStations = async (lat: number, lng: number, query: string = "") => {
  try {
    const model = ai.getGenerativeModel({
      model: "gemini-1.5-flash",
      // System instructions help guide the AI's behavior
      systemInstruction: "You are an elite emergency coordination AI. Provide 100% accurate, verified contact information for police stations. Output ONLY a valid JSON array.",
    });

    const response = await model.generateContent({
      contents: [{
        role: "user",
        parts: [{
          text: `Search for real, active police stations ${query ? `matching "${query}"` : "near my location"}. 
                 Current coordinates: lat: ${lat}, lng: ${lng}.
                 Provide: "name", "phone", "address", "lat", and "lng" in a JSON array.`
        }]
      }],
      // FIX: Changed 'googleSearch' to 'googleSearchRetrieval'
      tools: [{
        googleSearchRetrieval: {} 
      }]
    });

    const text = response.response.text();
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    return jsonMatch ? JSON.parse(jsonMatch[0]) : [];
    
  } catch (error) {
    console.error("Police search error:", error);
    return [];
  }
};

export const getEmergencyIntelligence = async (lat: number, lng: number, userName: string) => {
  try {
    const model = ai.getGenerativeModel({
      model: "gemini-1.5-flash",
      systemInstruction: "You are a tactical emergency dispatcher. Your responses must be concise and focus on verified contact numbers.",
    });

    const response = await model.generateContent(`STRICT REQUIREMENT: Identify the single nearest police station to lat: ${lat}, lng: ${lng}. You MUST provide its official phone number and 3 tactical instructions for ${userName}.`);

    return {
      text: response.response.text(),
      grounding: []
    };
  } catch (error) {
    console.error("Gemini grounding error:", error);
    return {
      text: "Stay in a well-lit area. Contacting local authorities.",
      grounding: []
    };
  }
};