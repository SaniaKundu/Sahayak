import { useState, useRef, useEffect } from "react";

export default function TextAndVoiceInput({
  description,
  onDescriptionChange,
  onAudioChange,
}) {
  const [isDictating, setIsDictating] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [isRecording, setIsRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState(null);
  const [error, setError] = useState("");

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  // 1. Voice-to-Text (live preview + appends finalized text to description)
  const toggleDictation = () => {
    setError("");
    setInterimText("");

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError(
        "Speech-to-text is not supported in this browser. Please use Google Chrome or Microsoft Edge."
      );
      return;
    }

    if (isDictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsDictating(false);
      return;
    }

    // Avoid mic conflict if voice note recording is running
    if (isRecording) {
      stopRecording();
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let finalChunk = "";
      let liveChunk = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += transcript + " ";
        } else {
          liveChunk += transcript;
        }
      }

      setInterimText(liveChunk.trim());

      if (finalChunk.trim()) {
        onDescriptionChange((prev) =>
          prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim()
        );
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech") {
        setError("No speech detected. Speak clearly closer to the mic and try again.");
      } else if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("Microphone permission denied. Allow mic access in your browser address bar.");
      } else if (event.error === "network") {
        setError("Network error during speech recognition. Check your internet connection.");
      } else if (event.error !== "aborted") {
        setError(`Speech recognition error: ${event.error}`);
      }
      setIsDictating(false);
      setInterimText("");
    };

    recognition.onend = () => {
      setIsDictating(false);
      setInterimText("");
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setIsDictating(true);
    } catch {
      setError("Could not start microphone. Please wait a second and try again.");
      setIsDictating(false);
    }
  };

  // 2. Audio Voice Note (attaches playable audio)
  const startRecording = async () => {
    setError("");

    // Avoid mic conflict if dictation is running
    if (isDictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsDictating(false);
    }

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

      {/* Typed message box (also receives finalized voice-to-text) */}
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

      {/* Live speech preview while talking */}
      {isDictating && (
        <div
          style={{
            fontSize: "13px",
            color: "#0f766e",
            backgroundColor: "#f0fdfa",
            border: "1px solid #99f6e4",
            borderRadius: "6px",
            padding: "6px 10px",
          }}
        >
          <strong>Listening ({language}):</strong>{" "}
          {interimText || "Speak now..."}
        </div>
      )}

      {/* Action buttons row */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          disabled={isDictating}
          style={{ padding: "8px", borderRadius: "6px", border: "1px solid #d1d5db" }}
        >
          <option value="en-IN">English (India)</option>
          <option value="en-US">English (US)</option>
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