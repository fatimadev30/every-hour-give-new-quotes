import { GoogleGenAI, Type, Modality } from "@google/genai";

const fallbackQuotes = [
    "Every moment is a fresh beginning.",
    "The journey of a thousand miles begins with a single step.",
    "Believe you can and you're halfway there.",
    "The secret of getting ahead is getting started.",
    "Your limitation is only your imagination."
];

export async function getMotivationalQuotes(previousQuotes?: string[]): Promise<string[]> {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      throw new Error("API_KEY environment variable not set.");
    }
    const ai = new GoogleGenAI({ apiKey });

    try {
        const prompt = `Generate 5 short, unique motivational quotes. Each quote must be under 20 words. They should be original, inspiring, and have a friendly tone. Do not repeat any of the following quotes: "${(previousQuotes || []).join(', ')}".`;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.STRING,
                    },
                },
            },
        });

        const quotes = JSON.parse(response.text.trim());
        
        if (!quotes || quotes.length === 0) {
            return fallbackQuotes;
        }
        return quotes;
    } catch (error) {
        console.error("Error fetching motivational quotes:", error);
        return fallbackQuotes;
    }
}

export async function getQuoteAudio(quote: string): Promise<string> {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      console.error("API_KEY environment variable not set for TTS.");
      return "";
    }
    const ai = new GoogleGenAI({ apiKey });

    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash-preview-tts",
            contents: [{ parts: [{ text: quote }] }],
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                    voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: 'Kore' },
                    },
                },
            },
        });
        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        return base64Audio || "";
    } catch (error) {
        console.error(`Error fetching audio for quote: "${quote}"`, error);
        return "";
    }
}
