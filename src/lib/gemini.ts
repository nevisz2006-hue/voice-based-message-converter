import { GoogleGenAI, Modality } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function convertVoiceToText(audioBase64: string, mimeType: string, conversionType: string) {
  const model = "gemini-3-flash-preview";
  
  const systemInstruction = `
    You are a professional voice message converter. 
    Your task is to transcribe the provided audio and then convert it according to the requested type.
    
    Conversion Types:
    - "Transcribe": Just provide a clean transcription.
    - "Summarize": Provide a concise summary of the message.
    - "Formalize": Rewrite the message in a professional, formal tone.
    - "Translate": Detect the language and translate it to English (if it's not already English).
    - "Action Items": Extract key tasks or action items from the message.
    
    Current Requested Type: ${conversionType}
    
    Return only the converted text. Do not add any preamble or meta-commentary.
  `;

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          {
            inlineData: {
              data: audioBase64,
              mimeType: mimeType,
            },
          },
          {
            text: `Convert this voice message using the "${conversionType}" method.`,
          },
        ],
      },
    ],
    config: {
      systemInstruction,
    },
  });

  return response.text;
}

export async function generateSpeech(text: string) {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text }] }],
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
  if (!base64Audio) throw new Error("Failed to generate speech");
  
  return base64Audio;
}
