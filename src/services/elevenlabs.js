export const synthesizeSpeech = async (text, voiceId, apiKey) => {
  const activeApiKey = apiKey || import.meta.env.VITE_ELEVENLABS_API_KEY || '';
  const activeVoiceId = voiceId || import.meta.env.VITE_ELEVENLABS_VOICE_ID || '';

  if (!activeApiKey || !activeVoiceId) {
    return null;
  }

  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${activeVoiceId}`,
      {
        method: 'POST',
        headers: {
          'Accept': 'audio/mpeg',
          'xi-api-key': activeApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          }
        }),
      }
    );

    if (!response.ok) {
      return null;
    }

    const audioBlob = await response.blob();
    return URL.createObjectURL(audioBlob);
  } catch {
    return null;
  }
};
