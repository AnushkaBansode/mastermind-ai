import { useRef, useState } from 'react';
import { Mic, Square, Upload, Wand2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface VoiceCapturePanelProps {
  transcript: string;
  onTranscriptChange: (value: string) => void;
  onAudioCaptured: (blobOrFile: Blob | null, fileName?: string) => void;
}

export function VoiceCapturePanel({
  transcript,
  onTranscriptChange,
  onAudioCaptured,
}: VoiceCapturePanelProps) {
  const { language, t } = useLanguage();
  const [isRecording, setIsRecording] = useState(false);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [micWarning, setMicWarning] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    setMicWarning(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicWarning(t.intake.voiceUnsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioFileName('recorded-voice.webm');
        onAudioCaptured(blob, 'recorded-voice.webm');
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicWarning(t.intake.voiceUnsupported);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    setMicWarning(null);
    setAudioFileName(file.name);
    onAudioCaptured(file, file.name);
  };

  const populatePreviewTranscript = () => {
    const sample =
      language === 'mr'
        ? 'आमच्या ब्लॉक सी परिसरात कालपासून पाणीपुरवठा बंद आहे आणि तातडीने तपासणी आवश्यक आहे.'
        : language === 'hi'
          ? 'हमारे ब्लॉक सी इलाके में कल से सेवा बाधित है, कृपया शीघ्र कार्रवाई करें।'
          : 'Utility supply in Sample Block C has been disrupted since yesterday morning and needs urgent attention.';
    onTranscriptChange(sample);
  };

  return (
    <div className="midnights-subcard space-y-4 rounded-xl p-5">
      <div>
        <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
          {t.intake.voiceTitle}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-[#171B3D]/75 dark:text-[#D8DCEB]/80">
          {t.intake.voiceSubtitle}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {!isRecording ? (
          <button
            type="button"
            onClick={startRecording}
            className="inline-flex items-center gap-2 rounded-lg border border-[#A78BFA]/45 bg-[#171B3D] px-3.5 py-2 text-xs font-semibold text-[#F5F3FF] shadow-xs transition-all duration-150 hover:bg-[#23295C] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026] dark:hover:brightness-110"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            <span>{t.intake.voiceStart}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.intake.voiceStop}</span>
          </button>
        )}

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#818CF8]/35 bg-white/85 px-3.5 py-2 text-xs font-semibold text-[#171B3D] transition-all duration-150 hover:border-[#A78BFA] hover:bg-[#F5F3FF] dark:border-[#A78BFA]/30 dark:bg-[#171B3D] dark:text-[#D8DCEB] dark:hover:border-[#A78BFA] dark:hover:text-[#F5F3FF]">
          <Upload className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
          <span>{t.intake.voiceUpload}</span>
          <input
            type="file"
            accept="audio/*"
            className="sr-only"
            onChange={(e) => handleFileUpload(e.target.files?.[0])}
          />
        </label>

        <button
          type="button"
          onClick={populatePreviewTranscript}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#A78BFA]/50 bg-[#A78BFA]/15 px-3 py-2 text-xs font-semibold text-[#4C1D95] transition-all duration-150 hover:bg-[#A78BFA]/25 dark:border-[#A78BFA]/45 dark:bg-[#A78BFA]/15 dark:text-[#F5F3FF] dark:hover:bg-[#A78BFA]/25"
        >
          <Wand2 className="h-3.5 w-3.5 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
          <span>{t.intake.voiceTranscribeDemo}</span>
        </button>
      </div>

      {isRecording ? (
        <p role="status" className="text-xs font-medium text-rose-600 dark:text-rose-300">
          {t.intake.voiceRecordingActive}
        </p>
      ) : null}

      {audioFileName ? (
        <p className="text-xs text-[#171B3D]/80 dark:text-[#D8DCEB]">
          Audio ready: <span className="font-semibold text-[#0B1026] dark:text-[#A78BFA]">{audioFileName}</span>
        </p>
      ) : null}

      {micWarning ? (
        <p
          role="alert"
          className="rounded-lg border border-amber-300/80 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-600/50 dark:bg-amber-950/50 dark:text-amber-200"
        >
          {micWarning}
        </p>
      ) : null}

      <div>
        <label
          htmlFor="voice-transcript-editor"
          className="mb-1.5 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
        >
          {t.intake.voiceTranscriptLabel}
        </label>
        <textarea
          id="voice-transcript-editor"
          rows={3}
          value={transcript}
          onChange={(e) => onTranscriptChange(e.target.value)}
          placeholder={t.intake.voiceTranscriptPlaceholder}
          className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2.5 text-sm text-[#0B1026] placeholder:text-[#171B3D]/45 transition-colors focus:border-[#A78BFA] focus:ring-2 focus:ring-[#A78BFA]/20 focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF] dark:placeholder:text-[#D8DCEB]/45"
        />
      </div>
    </div>
  );
}
