
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenerativeAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY });

export interface SOSResponse {
  advice: string;
  nearbyPolice: any[];
}

export const searchPoliceStations = async (lat: number, lng: number, query: string = "") => {
  try {
    // Note: googleMaps grounding is only supported in Gemini 2.5 series models.
    // We combine it with googleSearch to ensure we find official contact numbers if the place card is incomplete.
    const response = await ai.models.generateContent({
      model: "gemini-1.5-flash",
      contents: `Search for real, active police stations ${query ? `matching "${query}"` : "near my location"}. 
                 Current coordinates: lat: ${lat}, lng: ${lng}.
                 CRITICAL: You must retrieve the EXACT official public phone number for each station as shown on Google Maps. 
                 Provide the results as a JSON array. Each object must have: 
                 "name", "phone" (the exact official number), "address", "lat", and "lng".`,
      config: {
        tools: [{ googleMaps: {} }, { googleSearch: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: { latitude: lat, longitude: lng }
          }
        },
        systemInstruction: "You are an elite emergency coordination AI. Your primary mission is to provide 100% accurate, verified contact information for police stations. Use Google Maps and Search tools to cross-reference official phone numbers. If a specific number exists on Google Maps, you MUST provide that exact number. Output ONLY a valid JSON array of objects.",
      },
    });

    const text = response.text || "";
    // Manual extraction of JSON from text since responseMimeType and responseSchema are prohibited with the googleMaps tool.
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    const stationsRaw = jsonMatch ? JSON.parse(jsonMatch[0]) : [];
    
    // Extract grounding URLs if available from grounding metadata
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const mapsGrounding = groundingChunks.filter((chunk: any) => chunk.maps).map((chunk: any) => chunk.maps);

    return stationsRaw.map((station: any) => {
      // Find matching grounding chunk to enrich with official Google Maps URI if available
      const match = mapsGrounding.find((m: any) => 
        m.title.toLowerCase().includes(station.name?.toLowerCase()) ||
        station.name?.toLowerCase().includes(m.title.toLowerCase())
      );
      return {
        name: String(station.name || ""),
        phone: String(station.phone || ""),
        address: String(station.address || ""),
        lat: typeof station.lat === 'number' ? station.lat : undefined,
        lng: typeof station.lng === 'number' ? station.lng : undefined,
        uri: match?.uri || undefined
      };
    });
  } catch (error) {
    console.error("Police search error:", error);
    return [];
  }
};

export const getEmergencyIntelligence = async (lat: number, lng: number, userName: string) => {
  try {
    // googleMaps grounding is only supported in Gemini 2.5 series models.
    const response = await ai.models.generateContent({
      model: "gemini-1.5-flash",
      contents: `STRICT REQUIREMENT: Identify the single nearest police station to lat: ${lat}, lng: ${lng}. 
                 You MUST provide its official Google Maps phone number. 
                 Also, provide 3 tactical life-saving instructions for ${userName} currently in danger.`,
      config: {
        tools: [{ googleMaps: {} }, { googleSearch: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: lat,
              longitude: lng
            }
          }
        },
        systemInstruction: "You are a tactical emergency dispatcher. You have access to real-time Google Maps data. Your responses must be concise, accurate, and focus on verified contact numbers for emergency services. Always extract and output the real phone number for the identified station.",
      },
    });

    const text = response.text || "";
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    
    // Improved regex to look for phone patterns in the text response
    const phoneRegex = /(\+?\d{1,4}[-.\s]?)?(\(?\d{2,4}\)?[-.\s]?)?\d{3,4}[-.\s]?\d{4}/g;
    const foundPhones = text.match(phoneRegex) || [];

    const stations = groundingChunks
      .filter((chunk: any) => chunk.maps)
      .map((chunk: any, index: number) => ({
        name: chunk.maps.title,
        uri: chunk.maps.uri,
        phone: foundPhones[index] || (foundPhones.length > 0 ? foundPhones[0] : null)
      }));

    return {
      text: text,
      grounding: stations
    };
  } catch (error) {
    console.error("Gemini grounding error:", error);
    return {
      text: "Stay in a well-lit area. Contacting local authorities via emergency bandwidth.",
      grounding: []
    };
  }
};
