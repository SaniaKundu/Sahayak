import { useState, useRef } from "react";

export default function TextAndVoiceInput({
  description,
  onDescriptionChange,
  onAudioChange,
}) {
  const [isDictating, setIsDictating] = useState(false);
  const [language, setLanguage] = useState("en-IN");
  const [isRecording, setIsRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState(null);
  const [error, setError] = useState("");

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  // 1. Voice-to-Text (fills the typed message box)
  const toggleDictation = () => {
    setError("");
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Speech-to-text is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    if (isDictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsDictating(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.interimResults = false;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let spokenText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        spokenText += event.results[i][0].transcript + " ";
      }
      onDescriptionChange((prev) =>
        prev ? `${prev.trim()} ${spokenText.trim()}` : spokenText.trim()
      );
    };

    recognition.onerror = () => {
      setError("Could not capture speech. Check microphone permission.");
      setIsDictating(false);
    };

    recognition.onend = () => {
      setIsDictating(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsDictating(true);
  };

  // 2. Audio Voice Note (attaches playable audio)
  const startRecording = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);

        const reader = new FileReader();
        reader.onloadend = () => onAudioChange(reader.result);
        reader.readAsDataURL(blob);

        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      setError("Microphone access denied. Please allow mic permission.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const clearRecording = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    onAudioChange("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", margin: "12px 0" }}>
      <label style={{ fontWeight: 600 }}>
        Emergency Description (Type or Speak)
      </label>

      {/* Typed message box (also receives voice-to-text) */}
      <textarea
        rows={4}
        placeholder="Type your emergency details here, or tap Speak to Type..."
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        style={{
          width: "100%",
          padding: "10px",
          borderRadius: "8px",
          border: "1px solid #d1d5db",
          fontSize: "14px",
        }}
      />

      {/* Action buttons row */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          style={{ padding: "8px", borderRadius: "6px", border: "1px solid #d1d5db" }}
        >
          <option value="en-IN">English (India)</option>
          <option value="bn-IN">বাংলা (Bengali)</option>
          <option value="hi-IN">हिन्दी (Hindi)</option>
        </select>

        <button
          type="button"
          onClick={toggleDictation}
          style={{
            padding: "8px 12px",
            borderRadius: "6px",
            border: "none",
            cursor: "pointer",
            color: "#fff",
            backgroundColor: isDictating ? "#dc2626" : "#0f766e",
          }}
        >
          {isDictating ? "⏹ Stop Voice Typing" : "🎙 Speak to Type"}
        </button>

        {!audioUrl ? (
          <button
            type="button"
            onClick={isRecording ? stopRecording : startRecording}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "none",
              cursor: "pointer",
              color: "#fff",
              backgroundColor: isRecording ? "#dc2626" : "#15803d",
            }}
          >
            {isRecording ? "⏹ Stop Audio Note" : "🎤 Record Voice Note"}
          </button>
        ) : (
          <button
            type="button"
            onClick={clearRecording}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #dc2626",
              background: "transparent",
              color: "#dc2626",
              cursor: "pointer",
            }}
          >
            🗑 Remove Audio Note
          </button>
        )}
      </div>

      {/* Preview of recorded audio */}
      {audioUrl && (
        <audio controls src={audioUrl} style={{ width: "100%", marginTop: "4px" }} />
      )}

      {error && <p style={{ color: "#dc2626", fontSize: "13px", margin: 0 }}>{error}</p>}
    </div>
  );
}