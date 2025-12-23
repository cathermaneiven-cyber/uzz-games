
import { GoogleGenAI, Type } from "@google/genai";
import { AICritique, SearchReference, PaletteResult } from "../types";

// Always use process.env.API_KEY directly for initialization as per guidelines
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeArt = async (imageDataBase64: string): Promise<AICritique | null> => {
  try {
    const model = 'gemini-3-flash-preview';
    
    const imagePart = {
      inlineData: {
        mimeType: 'image/png',
        data: imageDataBase64.split(',')[1],
      },
    };

    const prompt = `Analyze this digital drawing. 
    Provide a critique including:
    1. A brief analysis of the composition and technique.
    2. Three specific suggestions for what to add or change next.
    3. An estimation of the artistic style.
    Return the response in a structured JSON format.`;

    const response = await ai.models.generateContent({
      model,
      contents: { parts: [imagePart, { text: prompt }] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            analysis: { type: Type.STRING },
            suggestions: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING } 
            },
            styleGuess: { type: Type.STRING }
          },
          required: ["analysis", "suggestions", "styleGuess"]
        }
      }
    });

    if (!response.text) return null;
    return JSON.parse(response.text.trim()) as AICritique;
  } catch (error) {
    console.error("Gemini Art Critique Error:", error);
    return null;
  }
};

export const getCreativePrompt = async (currentTopic?: string): Promise<string> => {
  try {
    const model = 'gemini-3-flash-preview';
    const prompt = currentTopic 
      ? `The user is drawing something related to "${currentTopic}". Give them a one-sentence creative challenge to enhance their piece.`
      : "Give me a unique, short drawing prompt that blends two unexpected concepts (e.g., 'a clockwork dragonfly' or 'underwater jazz club').";

    const response = await ai.models.generateContent({
      model,
      contents: prompt
    });

    return response.text || "Draw something that makes you feel peaceful.";
  } catch (error) {
    return "Draw a futuristic cityscape reclaimed by nature.";
  }
};

export const generateSticker = async (prompt: string): Promise<string | null> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            text: `A high-quality, professional digital sticker of: ${prompt}. Clean edges, vibrant colors, isolated on a solid dark background, artistic style.`,
          },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Sticker Generation Error:", error);
    return null;
  }
};

export const searchArtReferences = async (query: string): Promise<{ text: string, links: SearchReference[] }> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Find artistic references, styles, or artists related to: ${query}. Provide a helpful overview for an artist to use as inspiration.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const links: SearchReference[] = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (chunks) {
      chunks.forEach((chunk: any) => {
        if (chunk.web) {
          links.push({
            title: chunk.web.title || "Reference Source",
            uri: chunk.web.uri
          });
        }
      });
    }

    return {
      text: response.text || "Found some interesting references for you.",
      links: links.slice(0, 5) // Return top 5 unique links
    };
  } catch (error) {
    console.error("Search Grounding Error:", error);
    return { text: "Error searching the web. Please try again.", links: [] };
  }
};

export const generatePalette = async (mood: string): Promise<PaletteResult | null> => {
  try {
    const prompt = `Generate a professional 5-color hexadecimal palette for the mood: "${mood}". Return as JSON.`;
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            colors: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "5 hex color strings"
            },
            theme: { type: Type.STRING }
          },
          required: ["colors", "theme"]
        }
      }
    });

    if (!response.text) return null;
    return JSON.parse(response.text.trim()) as PaletteResult;
  } catch (error) {
    console.error("Palette Generation Error:", error);
    return null;
  }
};
