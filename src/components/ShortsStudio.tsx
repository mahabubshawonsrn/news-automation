import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Download,
  Copy,
  Check,
  Video,
  Mic,
  Sparkles,
  Smartphone,
  Terminal,
  Youtube,
  Send,
  Key,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  Gauge,
  FastForward,
  Sliders,
  Film,
  Upload,
  Trash2,
  Wand2,
  Share2,
  Square,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { SampleArticle } from '../data/sampleArticles';
import { AppCredentials } from './CredentialsModal';
import { renderPhotoCardBase64 } from '../utils/photoCardRenderer';
import {
  NewsPageProfile,
  DEFAULT_LOGO_URL,
  buildRenderOptionsFromPage,
} from '../types/newsPage';
import {
  ClonedVoiceProfile,
  loadClonedVoices,
  saveClonedVoices,
  readAudioFileAsBase64,
} from '../types/voiceClone';
import {
  buildColabNotebookJson,
  COLAB_FASTAPI_PYTHON,
  HUGGINGFACE_SPACE_APP_PY,
  HUGGINGFACE_REQUIREMENTS_TXT,
} from '../utils/voiceCloneTemplates';
import { buildCleanFacebookCaption } from '../utils/captionSanitizer';

interface ShortsStudioProps {
  currentArticle: SampleArticle;
  credentials?: AppCredentials;
  onOpenCredentials?: () => void;
  activePage: NewsPageProfile;
}

// Utility: Strip unwanted greetings from voiceover scripts
export const cleanScriptGreeting = (text: string): string => {
  if (!text) return '';
  return text
    .replace(
      /^(নমস্কার[,\s]*শুনছেন আজকের বিশেষ সংবাদ[।!?,\s]*|নমস্কার[,\s]*শুনছেন আজকের বিশেষ খবর[।!?,\s]*|নমস্কার[।!?,\s]*|সুপ্রিয় দর্শক[।!?,\s]*|সুপ্রিয় দর্শক[।!?,\s]*)/i,
      ''
    )
    .trim();
};

export type BangladeshiVoiceId =
  | 'bn-BD-PradeepNeural'
  | 'bn-BD-PradeepNeural:deep'
  | 'bn-BD-NabanitaNeural'
  | 'bn-BD-NabanitaNeural:energetic';

export const BANGLADESHI_VOICE_MODELS: {
  id: BangladeshiVoiceId;
  name: string;
  banglaTitle: string;
  role: string;
  gender: 'male' | 'female';
}[] = [
  {
    id: 'bn-BD-PradeepNeural',
    name: 'Pradeep',
    banglaTitle: 'প্রদীপ (বাংলাদেশি পুরুষ)',
    role: 'নিউজ অ্যাঙ্কর · প্রমিত (bn-BD)',
    gender: 'male',
  },
  {
    id: 'bn-BD-PradeepNeural:deep',
    name: 'Pradeep Deep',
    banglaTitle: 'প্রদীপ গম্ভীর',
    role: 'ব্রেকিং / ডকুমেন্টারি (bn-BD)',
    gender: 'male',
  },
  {
    id: 'bn-BD-NabanitaNeural',
    name: 'Nabanita',
    banglaTitle: 'নবনীতা (বাংলাদেশি নারী)',
    role: 'নিউজ পাঠিকা · স্পষ্ট (bn-BD)',
    gender: 'female',
  },
  {
    id: 'bn-BD-NabanitaNeural:energetic',
    name: 'Nabanita Crisp',
    banglaTitle: 'নবনীতা প্রাণবন্ত',
    role: 'রিলস ও শর্টস হোস্ট (bn-BD)',
    gender: 'female',
  },
];

export const ShortsStudio: React.FC<ShortsStudioProps> = ({
  currentArticle,
  credentials,
  onOpenCredentials,
  activePage,
}) => {
  const [voice, setVoice] = useState<BangladeshiVoiceId>('bn-BD-PradeepNeural');
  const [audioSpeed, setAudioSpeed] = useState<number>(1.2); // Default 1.2x (Fast, crisp news delivery)
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scriptText, setScriptText] = useState(
    cleanScriptGreeting(
      currentArticle.generatedResult?.ytShortsScript ||
        'কৃত্রিম বুদ্ধিমত্তার আন্তর্জাতিক পরিমণ্ডলে বাংলাদেশের নাম উজ্জ্বল করল একদল তরুণ প্রযুক্তিবিদ! তারা তৈরি করেছেন এমন এক যুগান্তকারী এআই প্রযুক্তি, যা সরাসরি স্মার্টফোন ক্যামেরার মাধ্যমে ফসলের যেকোনো রোগবালাই কয়েক সেকেন্ডেই নির্ভুলভাবে শনাক্ত করে সমাধান বাতলে দেবে।'
    )
  );
  const [isSummarizingScript, setIsSummarizingScript] = useState(false);
  const [summaryStatusNote, setSummaryStatusNote] = useState<string | null>(null);
  const [copiedFfmpeg, setCopiedFfmpeg] = useState(false);

  // Dynamic duration estimated from Bengali spoken word count (~2.35 words/sec at 1.0x), scaled to audioSpeed
  const scriptWordCount = scriptText.split(/\s+/).filter(Boolean).length;
  const scriptSentenceCount = scriptText
    .split(/[।!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4).length;
  const estimatedBaseDuration = Math.max(12, Math.round(scriptWordCount / 2.35));
  const effectiveDuration = Math.max(8, Math.round(estimatedBaseDuration / audioSpeed));

  // Video and Audio Download States
  const [isRenderingVideo, setIsRenderingVideo] = useState(false);
  const [renderStatus, setRenderStatus] = useState<string>('');
  const [downloadSuccessUrl, setDownloadSuccessUrl] = useState<string | null>(null);
  const [downloadedBlobUrl, setDownloadedBlobUrl] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [isRenderingAudio, setIsRenderingAudio] = useState(false);
  const [renderedSpeed, setRenderedSpeed] = useState<number | null>(null);
  const [renderedVoice, setRenderedVoice] = useState<string | null>(null);
  const [renderedFilename, setRenderedFilename] = useState<string | null>(null);

  // Voice Cloning States (Demo Audio -> Cloned Custom Voice)
  const [clonedVoices, setClonedVoices] = useState<ClonedVoiceProfile[]>(() => loadClonedVoices());
  const [selectedClonedVoiceId, setSelectedClonedVoiceId] = useState<string | null>(null);
  const [showCloneStudio, setShowCloneStudio] = useState(false);
  const [cloneProvider, setCloneProvider] = useState<'elevenlabs' | 'custom_server'>('custom_server');
  const [cloneVoiceName, setCloneVoiceName] = useState('');
  const [cloneApiKeyInput, setCloneApiKeyInput] = useState(credentials?.elevenLabsApiKey || '');
  const [cloneServerUrlInput, setCloneServerUrlInput] = useState(credentials?.voiceCloneServerUrl || '');
  const [cloneRefTranscript, setCloneRefTranscript] = useState('');
  const [serverEngineChoice, setServerEngineChoice] = useState<'colab' | 'huggingface' | 'runpod'>('colab');
  const [showFreeSetupGuide, setShowFreeSetupGuide] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState<string | null>(null);
  const [isTestingServer, setIsTestingServer] = useState(false);
  const [serverTestResult, setServerTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [demoAudio, setDemoAudio] = useState<{ base64: string; mimeType: string; fileName: string } | null>(null);
  const [isCloningVoice, setIsCloningVoice] = useState(false);
  const [cloneStatus, setCloneStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [isRecordingDemo, setIsRecordingDemo] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const demoFileInputRef = useRef<HTMLInputElement | null>(null);

  // Facebook Reels Live Publish States
  const [fbReelLoading, setFbReelLoading] = useState(false);
  const [fbReelResult, setFbReelResult] = useState<{
    ok: boolean;
    message: string;
    url?: string;
    error?: string;
  } | null>(null);

  // YouTube Live Publish States
  const [ytPublishLoading, setYtPublishLoading] = useState(false);
  const [ytPublishResult, setYtPublishResult] = useState<{
    ok: boolean;
    message: string;
    url?: string;
    error?: string;
  } | null>(null);

  // Live Voice Speed Preview States
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const activeClonedProfile = clonedVoices.find((c) => c.id === selectedClonedVoiceId) || null;

  // Build active TTS routing parameters (supports Edge bn-BD, ElevenLabs Cloned Voice, or Free Colab/HF/RunPod GPU Server)
  const getActiveVoicePayload = () => {
    if (activeClonedProfile) {
      return {
        voice: activeClonedProfile.voiceId,
        voiceProvider: activeClonedProfile.provider,
        clonedVoiceId: activeClonedProfile.voiceId,
        elevenLabsApiKey: cloneApiKeyInput || credentials?.elevenLabsApiKey || '',
        cloneServerUrl: activeClonedProfile.serverUrl || cloneServerUrlInput || credentials?.voiceCloneServerUrl || '',
        referenceAudioBase64: activeClonedProfile.referenceAudioBase64,
        referenceTranscript: activeClonedProfile.referenceTranscript || cloneRefTranscript,
      };
    }
    return {
      voice,
      voiceProvider: 'edge' as const,
    };
  };

  // Cleanly handle built-in voice model changes
  const handleVoiceChange = (newVoice: BangladeshiVoiceId) => {
    setSelectedClonedVoiceId(null);
    setVoice(newVoice);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setIsPlayingPreview(false);
    }
  };

  // Select a custom cloned voice profile
  const handleSelectClonedVoice = (profileId: string) => {
    setSelectedClonedVoiceId(profileId);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setIsPlayingPreview(false);
    }
  };

  // Cleanly handle speed changes and stop preview audio if playing
  const handleSpeedChange = (newSpeed: number) => {
    setAudioSpeed(newSpeed);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setIsPlayingPreview(false);
    }
  };

  const handleListenVoicePreview = async () => {
    if (isPlayingPreview && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setIsPlayingPreview(false);
      return;
    }

    setIsLoadingPreview(true);
    try {
      const clean = cleanScriptGreeting(scriptText);
      const resp = await fetch('/api/video/preview-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          speed: audioSpeed,
          ...getActiveVoicePayload(),
        }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || 'ভয়েস প্রিভিউ লোড হতে সমস্যা হয়েছে');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => setIsPlayingPreview(false);
      audio.onerror = () => setIsPlayingPreview(false);
      await audio.play();
      setIsPlayingPreview(true);
    } catch (e: any) {
      console.warn('Audio preview error:', e);
      setDownloadError(e.message || 'ভয়েস প্রিভিউ লোড হয়নি');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  // Generate Complete, Concise Bengali News Summary for Voiceover (5-7 sentences, ~85-125 words)
  const handleSummarizeNewsScript = async () => {
    setIsSummarizingScript(true);
    setSummaryStatusNote(null);
    setDownloadError(null);
    try {
      const resp = await fetch('/api/ai/summarize-reels-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: currentArticle.title,
          fullText: currentArticle.fullText || currentArticle.summary,
          url: currentArticle.url,
          provider: credentials?.aiProvider || 'gemini',
          apiKey: credentials?.aiApiKey,
          model: credentials?.aiModel,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok || !data.script) {
        throw new Error(data.error || 'সারাংশ তৈরি করা যায়নি');
      }
      setScriptText(cleanScriptGreeting(data.script));
      setRenderedFilename(null);
      setSummaryStatusNote(
        `পূর্ণ সংবাদ সারাংশ তৈরি হয়েছে (${data.sentenceCount} বাক্য · ${data.wordCount} শব্দ · ~${Math.max(8, Math.round((data.estimatedSeconds || 35) / audioSpeed))}s)`
      );
    } catch (e: any) {
      setDownloadError(e.message || 'সংবাদ সারাংশ তৈরিতে সমস্যা হয়েছে');
    } finally {
      setIsSummarizingScript(false);
    }
  };

  // Upload Demo Audio Clip
  const handleDemoAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCloneStatus(null);
    try {
      const result = await readAudioFileAsBase64(file);
      setDemoAudio(result);
      if (!cloneVoiceName) {
        setCloneVoiceName(file.name.replace(/\.[^.]+$/, '').slice(0, 28));
      }
    } catch (err: any) {
      setCloneStatus({ ok: false, message: err.message });
    } finally {
      if (demoFileInputRef.current) demoFileInputRef.current.value = '';
    }
  };

  // Record Voice Demo via Browser Microphone
  const handleToggleMicRecord = async () => {
    if (isRecordingDemo && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecordingDemo(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          setDemoAudio({
            base64: String(reader.result || ''),
            mimeType: 'audio/webm',
            fileName: `mic_demo_${Date.now()}.webm`,
          });
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingDemo(true);
      setCloneStatus(null);
    } catch (err: any) {
      setCloneStatus({ ok: false, message: 'মাইক্রোফোন পারমিশন পাওয়া যায়নি' });
    }
  };

  // Create Cloned Voice from Uploaded/Recorded Demo
  const handleCreateClonedVoice = async () => {
    const cleanName = cloneVoiceName.trim() || `Real Voice ${clonedVoices.length + 1}`;
    if (!demoAudio) {
      setCloneStatus({ ok: false, message: 'প্রথমে ১০–৬০ সেকেন্ডের একটি বাংলা ভয়েস ডেমো আপলোড বা রেকর্ড করুন।' });
      return;
    }

    if (cloneProvider === 'custom_server') {
      const url = (cloneServerUrlInput || credentials?.voiceCloneServerUrl || '').trim();
      if (!url) {
        setCloneStatus({
          ok: false,
          message: 'আপনার Free GPU সার্ভার URL দিন (Google Colab Cloudflare, HuggingFace Space, বা RunPod URL)।',
        });
        return;
      }
      const detectedEngine: 'colab' | 'huggingface' | 'runpod' =
        /huggingface\.co\/spaces|\.hf\.space/i.test(url)
          ? 'huggingface'
          : /runpod/i.test(url)
          ? 'runpod'
          : serverEngineChoice;
      const newProfile: ClonedVoiceProfile = {
        id: `clone_${Date.now()}`,
        name: cleanName,
        provider: 'custom_server',
        voiceId: 'custom_clone',
        serverUrl: url,
        serverEngine: detectedEngine,
        sampleFileName: demoAudio.fileName,
        referenceAudioBase64: demoAudio.base64,
        referenceTranscript: cloneRefTranscript.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      const updated = [newProfile, ...clonedVoices];
      setClonedVoices(updated);
      saveClonedVoices(updated);
      setSelectedClonedVoiceId(newProfile.id);
      setCloneStatus({
        ok: true,
        message: `"${cleanName}" ফ্রি GPU ভয়েস প্রোফাইল সেভ ও সক্রিয় হয়েছে!`,
      });
      return;
    }

    const activeKey = (cloneApiKeyInput || credentials?.elevenLabsApiKey || '').trim();
    if (!activeKey) {
      setCloneStatus({
        ok: false,
        message: 'ElevenLabs API Key প্রয়োজন (Starter+ প্ল্যান)। নিচে কী দিন অথবা Live Keys এ সেভ করুন।',
      });
      return;
    }

    setIsCloningVoice(true);
    setCloneStatus(null);
    try {
      const resp = await fetch('/api/voice/clone-elevenlabs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          audioBase64: demoAudio.base64,
          fileName: demoAudio.fileName,
          mimeType: demoAudio.mimeType,
          apiKey: activeKey,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Voice cloning failed');
      }
      const newProfile: ClonedVoiceProfile = {
        id: `clone_${Date.now()}`,
        name: cleanName,
        provider: 'elevenlabs',
        voiceId: data.voiceId,
        sampleFileName: demoAudio.fileName,
        createdAt: new Date().toISOString(),
      };
      const updated = [newProfile, ...clonedVoices];
      setClonedVoices(updated);
      saveClonedVoices(updated);
      setSelectedClonedVoiceId(newProfile.id);
      setCloneStatus({ ok: true, message: data.message });
    } catch (err: any) {
      setCloneStatus({ ok: false, message: err.message });
    } finally {
      setIsCloningVoice(false);
    }
  };

  const handleDeleteClonedVoice = (id: string) => {
    const updated = clonedVoices.filter((v) => v.id !== id);
    setClonedVoices(updated);
    saveClonedVoices(updated);
    if (selectedClonedVoiceId === id) {
      setSelectedClonedVoiceId(null);
    }
  };

  const handleTestCloneServer = async () => {
    const url = (cloneServerUrlInput || credentials?.voiceCloneServerUrl || '').trim();
    if (!url) {
      setServerTestResult({ ok: false, message: 'প্রথমে Colab / HuggingFace Space / RunPod URL দিন।' });
      return;
    }
    setIsTestingServer(true);
    setServerTestResult(null);
    try {
      const resp = await fetch('/api/voice/test-server', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverUrl: url }),
      });
      const data = await resp.json();
      setServerTestResult({
        ok: Boolean(resp.ok && data.ok),
        message: data.ok ? data.message : data.error || 'সার্ভারে সংযোগ পাওয়া যায়নি',
      });
    } catch (err: any) {
      setServerTestResult({ ok: false, message: err.message });
    } finally {
      setIsTestingServer(false);
    }
  };

  const handleDownloadColabNotebook = () => {
    const content = buildColabNotebookJson();
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Potrica_Free_Bangla_Voice_Clone_Colab.ipynb';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopySnippet = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedTemplate(key);
    setTimeout(() => setCopiedTemplate(null), 2000);
  };

  const animationFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  // Sync and clean script when article changes
  useEffect(() => {
    if (currentArticle.generatedResult?.ytShortsScript) {
      setScriptText(cleanScriptGreeting(currentArticle.generatedResult.ytShortsScript));
      setIsPlaying(false);
      setProgress(0);
      setDownloadSuccessUrl(null);
      setDownloadError(null);
    }
  }, [currentArticle]);

  // Handle Playback Timer Simulation (strictly silent in browser, scaled to audioSpeed)
  useEffect(() => {
    if (isPlaying) {
      const step = (timestamp: number) => {
        if (!startTimeRef.current) startTimeRef.current = timestamp;
        const elapsed = (timestamp - startTimeRef.current) / 1000;
        const currentProg = Math.min(elapsed / effectiveDuration, 1.0);
        setProgress(currentProg);

        if (currentProg < 1.0) {
          animationFrameRef.current = requestAnimationFrame(step);
        } else {
          setIsPlaying(false);
          startTimeRef.current = null;
        }
      };
      animationFrameRef.current = requestAnimationFrame(step);
    } else {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      startTimeRef.current = null;
    }
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isPlaying, effectiveDuration]);

  const togglePlay = () => {
    if (progress >= 1) {
      setProgress(0);
    }
    setIsPlaying(!isPlaying);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setProgress(0);
  };

  // Video Rendering & Download Handler (With Full Spoken Bengali Voiceover Sound)
  const handleDownloadVideo = async () => {
    setIsRenderingVideo(true);
    setDownloadError(null);
    setDownloadSuccessUrl(null);
    setRenderStatus(`১/২: ${audioSpeed}x স্পিডে বাংলা ভয়েসওভার অডিও তৈরি হচ্ছে...`);

    try {
      // Step 1: Render high-resolution photo card canvas to embed into 1080x1920 video
      let photoCardBase64: string | undefined;
      try {
        photoCardBase64 = await renderPhotoCardBase64(
          currentArticle,
          activePage.name,
          buildRenderOptionsFromPage(activePage)
        );
      } catch (canvasErr) {
        console.warn('Canvas card generation skipped, falling back to article image:', canvasErr);
      }

      setRenderStatus(`২/২: ${audioSpeed}x অডিও ও ফটো কার্ড ফ্রেম সহ 1080x1920 MP4 ভিডিও রেন্ডার হচ্ছে...`);

      // Step 2: Trigger backend FFmpeg composite with audio
      const cleanScript = cleanScriptGreeting(scriptText);
      const res = await fetch('/api/video/render-shorts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: currentArticle.generatedResult?.seoTitle || currentArticle.title,
          scriptText: cleanScript,
          photoCardBase64,
          imageUrl: currentArticle.imageUrl,
          speed: audioSpeed,
          ...getActiveVoicePayload(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'ভিডিও তৈরি করতে সমস্যা হয়েছে');
      }

      setDownloadSuccessUrl(data.downloadUrl);
      setRenderedFilename(data.filename || null);
      setRenderedSpeed(data.speed || audioSpeed);
      setRenderedVoice(selectedClonedVoiceId || (data.voice as string) || voice);
      setRenderStatus('সম্পন্ন! MP4 ফাইল প্রস্তুত হচ্ছে...');

      // Step 3: Fetch verified binary Blob to guarantee file integrity across all browsers & iframes
      const videoResp = await fetch(data.downloadUrl);
      if (!videoResp.ok) throw new Error('ভিডিও ফাইল ডাউনলোড করতে ব্যর্থ হয়েছে');
      const videoBlob = await videoResp.blob();
      const objectUrl = URL.createObjectURL(videoBlob);
      setDownloadedBlobUrl(objectUrl);

      const safeSlug = (activePage.name || 'news').toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'news';
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${safeSlug}_reel_${Date.now()}.mp4`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      console.error('Video download failed:', err);
      setDownloadError(err.message || 'ভিডিও তৈরি ও ডাউনলোড করতে ত্রুটি দেখা দিয়েছে');
    } finally {
      setIsRenderingVideo(false);
    }
  };

  // Audio-Only Download Handler (Spoken MP3)
  const handleDownloadAudioOnly = async () => {
    setIsRenderingAudio(true);
    setDownloadError(null);
    try {
      const cleanScript = cleanScriptGreeting(scriptText);
      const res = await fetch('/api/video/render-shorts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: currentArticle.title,
          scriptText: cleanScript,
          imageUrl: currentArticle.imageUrl,
          speed: audioSpeed,
          ...getActiveVoicePayload(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'অডিও সিন্থেসিস ব্যর্থ হয়েছে');
      }

      const audioResp = await fetch(data.audioUrl);
      if (!audioResp.ok) throw new Error('অডিও ফাইল ডাউনলোড ব্যর্থ হয়েছে');
      const audioBlob = await audioResp.blob();
      const audioBlobUrl = URL.createObjectURL(audioBlob);

      const safeSlug = (activePage.name || 'news').toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'news';
      const link = document.createElement('a');
      link.href = audioBlobUrl;
      link.download = `${safeSlug}_voiceover_${Date.now()}.mp3`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      setDownloadError(err.message || 'অডিও ডাউনলোড করতে সমস্যা হয়েছে');
    } finally {
      setIsRenderingAudio(false);
    }
  };

  // Direct Live Facebook Reels Publish Handler (Meta Graph API v20.0 /video_reels)
  const handlePublishFacebookReel = async () => {
    const fbPageId = activePage.fbPageId || credentials?.fbPageId;
    const fbAccessToken = activePage.fbAccessToken || credentials?.fbAccessToken;
    const websiteBase = activePage.websiteBaseUrl || credentials?.websiteBaseUrl;

    if (!fbPageId || !fbAccessToken) {
      setFbReelResult({
        ok: false,
        message: 'Facebook Page ID ও Access Token প্রয়োজন',
        error: 'অনুগ্রহ করে "Live Keys" বা পেজ ম্যানেজারে আপনার ফেসবুক Page ID ও Access Token যুক্ত করুন।',
      });
      onOpenCredentials?.();
      return;
    }

    setFbReelLoading(true);
    setFbReelResult(null);

    try {
      let photoCardBase64: string | undefined;
      try {
        photoCardBase64 = await renderPhotoCardBase64(
          currentArticle,
          activePage.name,
          buildRenderOptionsFromPage(activePage)
        );
      } catch {}

      let cleanScript = cleanScriptGreeting(scriptText);
      if (cleanScript.split(/\s+/).filter(Boolean).length < 45 || cleanScript.includes('...')) {
        try {
          const sumRes = await fetch('/api/ai/summarize-reels-script', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: currentArticle.title,
              fullText: currentArticle.fullText || currentArticle.summary,
              url: currentArticle.url,
              provider: credentials?.aiProvider || 'gemini',
              apiKey: credentials?.aiApiKey,
              model: credentials?.aiModel,
            }),
          });
          const sumData = await sumRes.json();
          if (sumRes.ok && sumData.ok && sumData.script) {
            cleanScript = cleanScriptGreeting(sumData.script);
            setScriptText(cleanScript);
          }
        } catch {}
      }

      const caption = buildCleanFacebookCaption({
        baseCaption: currentArticle.generatedResult?.fbCaption || currentArticle.generatedResult?.fbHeadline,
        fallbackTitle: currentArticle.title,
        pageName: activePage.name,
        sourceUrl: currentArticle.url,
        websiteBaseUrl: websiteBase,
        isReel: true,
      });

      const canReuseRendered =
        renderedFilename &&
        renderedSpeed !== null &&
        Math.abs(renderedSpeed - audioSpeed) < 0.02 &&
        renderedVoice === (selectedClonedVoiceId || voice) &&
        cleanScript === cleanScriptGreeting(scriptText);

      const res = await fetch('/api/facebook/publish-reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId: fbPageId,
          pageAccessToken: fbAccessToken,
          caption,
          videoFilename: canReuseRendered ? renderedFilename : undefined,
          title: currentArticle.generatedResult?.seoTitle || currentArticle.title,
          scriptText: cleanScript,
          photoCardBase64,
          imageUrl: currentArticle.imageUrl,
          sourceUrl: currentArticle.url,
          websiteBaseUrl: websiteBase,
          speed: audioSpeed,
          ...getActiveVoicePayload(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.ok) {
        setFbReelResult({
          ok: true,
          message: `সফলভাবে "${activePage.name}" পেজে Facebook Reel পাবলিশ হয়েছে!`,
          url: data.reelUrl,
        });
      } else {
        setFbReelResult({
          ok: false,
          message: 'Facebook Reel পাবলিশ ব্যর্থ হয়েছে',
          error: data.error || 'Meta Video Reels API ত্রুটি',
        });
      }
    } catch (err: any) {
      setFbReelResult({
        ok: false,
        message: 'সার্ভার সংযোগ সমস্যা',
        error: err.message,
      });
    } finally {
      setFbReelLoading(false);
    }
  };

  // Direct Live YouTube Shorts Dispatch
  const handlePublishToYouTube = async () => {
    if (!credentials?.ytClientId || !credentials?.ytClientSecret || !credentials?.ytRefreshToken) {
      setYtPublishResult({
        ok: false,
        message: 'YouTube OAuth তথ্য প্রয়োজন',
        error: 'অনুগ্রহ করে "Configure Keys" এ ক্লিক করে YouTube Client ID, Secret এবং Refresh Token দিন।',
      });
      onOpenCredentials?.();
      return;
    }

    setYtPublishLoading(true);
    setYtPublishResult(null);
    try {
      const title = (currentArticle.generatedResult?.seoTitle || currentArticle.title).substring(0, 95);
      const res = await fetch('/api/youtube/publish-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: credentials.ytClientId,
          clientSecret: credentials.ytClientSecret,
          refreshToken: credentials.ytRefreshToken,
          title,
          description: `${cleanScriptGreeting(scriptText)}\n\n#${activePage.name.replace(/\s+/g, '')} #News #Shorts #BanglaNews`,
          tags: [activePage.name, 'Bangla News', 'Shorts', 'Bangladesh'],
          privacyStatus: credentials.ytPrivacyStatus || 'public',
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setYtPublishResult({
          ok: true,
          message: `সফলভাবে YouTube Shorts আপলোড হয়েছে! ${data.channelTitle ? `(চ্যানেল: ${data.channelTitle})` : ''}`,
          url: data.watchUrl,
        });
      } else {
        setYtPublishResult({
          ok: false,
          message: 'YouTube Shorts আপলোড ব্যর্থ হয়েছে',
          error: data.error || 'YouTube Data API v3 ত্রুটি',
        });
      }
    } catch (err: any) {
      setYtPublishResult({
        ok: false,
        message: 'সার্ভার সংযোগ সমস্যা',
        error: err.message,
      });
    } finally {
      setYtPublishLoading(false);
    }
  };

  // Split script into timed subtitle chunks
  const sentences = scriptText
    .split(/[।!?]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const currentSentenceIndex = Math.min(
    Math.floor(progress * sentences.length),
    sentences.length - 1
  );
  const currentSubtitle = sentences[currentSentenceIndex] || sentences[0] || '';

  const currentTimeSec = Math.floor(progress * effectiveDuration);
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const ffmpegCommand = `# FFmpeg 1080x1920 (9:16) Vertical Video Rendering Command
ffmpeg -y -loop 1 -i "news_photo.jpg" -i "voiceover_${voice}.mp3" \\
  -filter_complex "\\
    [0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:5,eq=brightness=-0.15[bg];\\
    [0:v]scale=1000:750:force_original_aspect_ratio=decrease,pad=1000:750:(ow-iw)/2:(oh-ih)/2:black[fg];\\
    [bg][fg]overlay=(W-w)/2:320[comp];\\
    [comp]subtitles='subtitles.srt':force_style='FontName=Kalpurush,FontSize=24,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=3,Outline=3,Alignment=2,MarginV=260'[v]" \\
  -map "[v]" -map 1:a \\
  -c:v libx264 -pix_fmt yuv420p -preset veryfast -crf 22 \\
  -c:a aac -b:a 192k -t 48.5 -shortest output_shorts.mp4
`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                Facebook Reels &amp; YouTube Shorts
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                🇧🇩 Bangladeshi (bn-BD) + Demo Voice Cloning
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Facebook Reels &amp; YouTube Shorts Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ১০৮০x১৯২০ ভার্টিক্যাল MP4 তৈরি করে সরাসরি <strong>Facebook Reels</strong> ও <strong>YouTube Shorts</strong>-এ পাবলিশ করুন — এবং বাস্তব মানুষের ডেমো অডিও থেকে ভয়েস ক্লোন ব্যবহার করুন।
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCloneStudio((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
              showCloneStudio
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Demo থেকে বাস্তব ভয়েস ক্লোন করুন</span>
            {showCloneStudio ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Voice Model Selector Grid (Built-in bn-BD + Cloned Voices from Demo) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 p-2 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-800">
          {BANGLADESHI_VOICE_MODELS.map((model) => {
            const isSelected = !selectedClonedVoiceId && voice === model.id;
            return (
              <button
                key={model.id}
                onClick={() => handleVoiceChange(model.id)}
                className={`flex items-start gap-2.5 p-2.5 rounded-lg text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm ring-2 ring-emerald-500 dark:ring-emerald-600'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-900/50'
                }`}
              >
                <div
                  className={`p-1.5 rounded-md shrink-0 mt-0.5 ${
                    model.gender === 'male'
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                      : 'bg-pink-50 dark:bg-pink-950/60 text-pink-600 dark:text-pink-400'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{model.banglaTitle}</div>
                  <div className="text-[10.5px] opacity-80 truncate">{model.role}</div>
                </div>
              </button>
            );
          })}

          {clonedVoices.map((cv) => {
            const isSelected = selectedClonedVoiceId === cv.id;
            return (
              <div
                key={cv.id}
                onClick={() => handleSelectClonedVoice(cv.id)}
                className={`flex items-start justify-between gap-2 p-2.5 rounded-lg text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm ring-2 ring-indigo-500'
                    : 'bg-indigo-50/50 dark:bg-indigo-950/20 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900/60'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <div className="p-1.5 rounded-md shrink-0 mt-0.5 bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                    <Wand2 className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{cv.name}</div>
                    <div className="text-[10px] text-indigo-600 dark:text-indigo-400 truncate">
                      {cv.provider === 'elevenlabs'
                        ? 'Cloned · ElevenLabs'
                        : cv.serverEngine === 'huggingface'
                        ? 'Free · HF Space'
                        : cv.serverEngine === 'runpod'
                        ? 'Cloned · RunPod GPU'
                        : 'Free · Colab T4 GPU'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    handleDeleteClonedVoice(cv.id);
                  }}
                  className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                  title="মুছে ফেলুন"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Expandable Zero-Shot Demo-to-Voice Cloning Studio */}
        {showCloneStudio && (
          <div className="p-5 rounded-2xl border border-indigo-300 dark:border-indigo-900 bg-gradient-to-br from-indigo-50/60 via-white to-slate-50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-950 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-indigo-200/70 dark:border-indigo-900/60">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-indigo-600" />
                  <span>Real Human Demo Voice Cloning (Microsoft Edge-TTS + Free GPU + ElevenLabs)</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Microsoft Edge-TTS (<code className="font-mono">bn-BD</code>) সবসময় ফ্রি ও চালু থাকবে — এর সাথে $0 খরচে <strong>Google Colab T4 / HuggingFace Space</strong> অথবা <strong>ElevenLabs</strong> দিয়ে আসল কণ্ঠ ক্লোন করুন।
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold shrink-0">
                <button
                  type="button"
                  onClick={() => setCloneProvider('custom_server')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    cloneProvider === 'custom_server'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Free GPU ($0 Colab / HF)
                </button>
                <button
                  type="button"
                  onClick={() => setCloneProvider('elevenlabs')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    cloneProvider === 'elevenlabs'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ElevenLabs Clone
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* Step 1: Upload or Record Demo Audio */}
              <div className="md:col-span-5 space-y-2.5 p-3.5 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-800 bg-white/80 dark:bg-slate-950/60">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  ১. বাস্তব ভয়েস ডেমো দিন (১০–৩০ সেকেন্ড)
                </div>
                <input
                  ref={demoFileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleDemoAudioUpload}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => demoFileInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>অডিও আপলোড (MP3/WAV)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMicRecord}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      isRecordingDemo
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300'
                    }`}
                  >
                    {isRecordingDemo ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-rose-500" />}
                    <span>{isRecordingDemo ? 'থামান' : 'রেকর্ড'}</span>
                  </button>
                </div>

                {demoAudio ? (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 truncate">
                      ✓ লোড হয়েছে: {demoAudio.fileName}
                    </div>
                    <audio controls src={demoAudio.base64} className="w-full h-8" />
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    টিপস: নয়েজ-মুক্ত ঘরে সংবাদ পাঠের মতো করে ১০–২০ সেকেন্ডের অডিও দিলে Banglabox (Chatterbox Bangla) ও ElevenLabs সবচেয়ে প্রাকৃতিক বাংলা কণ্ঠ তৈরি করে।
                  </p>
                )}

                {cloneProvider === 'custom_server' && (
                  <div className="pt-1">
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      ডেমোতে যা বলা হয়েছে (Optional — কাস্টম IndicF5 স্পেসের জন্য)
                    </label>
                    <input
                      type="text"
                      value={cloneRefTranscript}
                      onChange={(e) => setCloneRefTranscript(e.target.value)}
                      placeholder="Banglabox Colab-এ এটি ফাঁকা রাখলেও অটো কাজ করবে..."
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>

              {/* Step 2: Engine Config + Clone Trigger */}
              <div className="md:col-span-7 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      ক্লোনড ভয়েসের নাম
                    </label>
                    <input
                      type="text"
                      value={cloneVoiceName}
                      onChange={(e) => setCloneVoiceName(e.target.value)}
                      placeholder="যেমন: আমার নিউজ ভয়েস / রিয়েল অ্যাঙ্কর"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>

                  {cloneProvider === 'elevenlabs' ? (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        ElevenLabs API Key
                      </label>
                      <input
                        type="password"
                        value={cloneApiKeyInput}
                        onChange={(e) => setCloneApiKeyInput(e.target.value)}
                        placeholder="sk_... (Starter+ Instant Clone)"
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Free GPU Server URL (Colab / HF / RunPod)
                        </label>
                        <div className="flex items-center gap-1 text-[10px]">
                          {(['colab', 'huggingface', 'runpod'] as const).map((eng) => (
                            <button
                              key={eng}
                              type="button"
                              onClick={() => setServerEngineChoice(eng)}
                              className={`px-1.5 py-0.5 rounded font-semibold uppercase cursor-pointer ${
                                serverEngineChoice === eng
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {eng === 'huggingface' ? 'HF' : eng}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          value={cloneServerUrlInput}
                          onChange={(e) => {
                            setCloneServerUrlInput(e.target.value);
                            setServerTestResult(null);
                          }}
                          placeholder="https://xxx.trycloudflare.com/tts বা https://user-space.hf.space"
                          className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={handleTestCloneServer}
                          disabled={isTestingServer}
                          className="px-2.5 py-2 text-xs font-bold rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer shrink-0"
                        >
                          {isTestingServer ? '...' : 'Test'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {cloneProvider === 'custom_server' && serverTestResult && (
                  <div
                    className={`px-3 py-2 rounded-lg text-[11px] font-medium border ${
                      serverTestResult.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {serverTestResult.message}
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-100/90 dark:bg-slate-800/70 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed space-y-2">
                  {cloneProvider === 'elevenlabs' ? (
                    <span>
                      <strong>ElevenLabs Multilingual v2:</strong> বাংলায় সরাসরি কাজ করে এবং ১০–৩০ সেকেন্ডের ডেমো থেকে সবচেয়ে বাস্তব মানুষের মতো ভয়েস তৈরি করে (Starter+ API Key প্রয়োজন)।
                    </span>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>সেরা $0 ফ্রি সমাধান: Google Colab Free T4 GPU + Banglabox Chatterbox</strong> (100% আনগেটেড, কোনো HF টোকেন বা ক্রেডিট কার্ড লাগবে না)। সার্ভার বন্ধ থাকলে অটোমেটিক Microsoft <code className="font-mono">bn-BD</code> চলবে।
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowFreeSetupGuide((v) => !v)}
                          className="text-emerald-700 dark:text-emerald-400 font-bold underline cursor-pointer shrink-0"
                        >
                          {showFreeSetupGuide ? 'সেটআপ গাইড লুকান' : 'ফ্রি Colab / HF সেটআপ ও ফাইল নিন'}
                        </button>
                      </div>

                      {showFreeSetupGuide && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={handleDownloadColabNotebook}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>1-Click Download Colab Notebook (.ipynb)</span>
                            </button>
                            <a
                              href="https://colab.research.google.com/"
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold hover:bg-slate-50"
                            >
                              <span>Open Google Colab</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopySnippet(COLAB_FASTAPI_PYTHON, 'colab_py')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                            >
                              {copiedTemplate === 'colab_py' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                              <span>Copy Colab/RunPod Script</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopySnippet(
                                  `${HUGGINGFACE_SPACE_APP_PY}\n\n# requirements.txt:\n${HUGGINGFACE_REQUIREMENTS_TXT}`,
                                  'hf_app'
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                            >
                              {copiedTemplate === 'hf_app' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                              <span>Copy HF Space app.py</span>
                            </button>
                          </div>
                          <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                            <li><strong>Download Colab Notebook</strong> ক্লিক করুন এবং <strong>Google Colab</strong>-এ আপলোড করুন।</li>
                            <li>Colab-এ <strong>Runtime → Change runtime type → T4 GPU</strong> সিলেক্ট করে <strong>Run All</strong> চাপুন।</li>
                            <li>২ মিনিট পর নিচে <code className="font-mono bg-slate-200 dark:bg-slate-900 px-1 rounded">https://xxxx.trycloudflare.com/tts</code> লিংক পাবেন — সেটি উপরের বক্সে পেস্ট করে <strong>Test</strong> চাপুন!</li>
                          </ol>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleCreateClonedVoice}
                    disabled={isCloningVoice}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-sm cursor-pointer"
                  >
                    {isCloningVoice ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>ভয়েস ক্লোন হচ্ছে...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>ডেমো থেকে ভয়েস তৈরি ও সেভ করুন</span>
                      </>
                    )}
                  </button>

                  {cloneStatus && (
                    <span
                      className={`text-xs font-semibold ${
                        cloneStatus.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {cloneStatus.message}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: 9:16 Smartphone Vertical Video Simulator */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <div className="text-xs text-slate-500 mb-2 flex items-center justify-between w-full max-w-[320px] px-1">
            <span className="flex items-center gap-1.5 font-medium">
              <Smartphone className="w-3.5 h-3.5 text-red-500" />
              <span>9:16 Video Simulator</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
              <VolumeX className="w-3 h-3 text-slate-400" />
              <span>Silent Preview</span>
            </span>
          </div>

          {/* Smartphone Frame */}
          <div className="relative w-[280px] sm:w-[320px] aspect-[9/16] rounded-[36px] p-3 bg-slate-950 border-[6px] border-slate-800 shadow-2xl overflow-hidden ring-1 ring-slate-800/80">
            {/* Camera Punch Hole */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 w-14 h-4 bg-slate-950 rounded-full z-30" />

            {/* Video Screen Content */}
            <div className="relative w-full h-full rounded-[26px] overflow-hidden bg-slate-900 flex flex-col justify-between">
              {/* Layer 1: Blurred Background */}
              <div
                className="absolute inset-0 bg-cover bg-center filter blur-md scale-110 opacity-60"
                style={{ backgroundImage: `url(${currentArticle.imageUrl})` }}
              />
              <div className="absolute inset-0 bg-black/40" />

              {/* Layer 2: Top Header Bar inside Video */}
              <div className="relative z-20 pt-6 px-4 flex items-center justify-between text-white text-[11px] font-semibold drop-shadow">
                <span className="bg-red-600 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold">
                  {currentArticle.category}
                </span>
                <div className="flex items-center gap-1.5 text-white font-bold font-mono">
                  <img
                    src={activePage.logoUrl || DEFAULT_LOGO_URL}
                    alt={activePage.name}
                    className="w-4 h-4 object-contain rounded bg-white/90 p-0.5"
                  />
                  <span>{activePage.name}</span>
                </div>
              </div>

              {/* Layer 3: Centered Featured News Photo with subtle Ken Burns zoom */}
              <div className="relative z-10 px-4 my-auto">
                <div className="rounded-xl overflow-hidden border-2 border-white/20 shadow-2xl aspect-[4/3] bg-black">
                  <img
                    src={currentArticle.imageUrl}
                    alt={currentArticle.title}
                    className={`w-full h-full object-cover transition-transform duration-700 ${
                      isPlaying ? 'scale-105' : 'scale-100'
                    }`}
                  />
                </div>
                <div className="mt-2 text-center">
                  <span
                    className="inline-block px-2.5 py-0.5 rounded-full text-white text-[10px] font-bold tracking-wide"
                    style={{ backgroundColor: activePage.designConfig.accentColor || '#dc2626' }}
                  >
                    ব্রেকিং নিউজ • {activePage.name}
                  </span>
                </div>
              </div>

              {/* Layer 4: Burned-in Bengali Subtitle Overlay */}
              <div className="relative z-20 pb-8 px-4 text-center">
                <div className="inline-block bg-black/85 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/10 shadow-lg max-w-[92%]">
                  <p className="text-sm font-bold font-bengali text-white leading-relaxed drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                    {currentSubtitle}
                  </p>
                </div>
              </div>

              {/* Layer 5: Bottom Progress Line */}
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20 z-30">
                <div
                  className="h-full bg-red-600 transition-all duration-100"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
            </div>
          </div>

          {/* Player Controls Bar (Silent In-Browser Simulation) */}
          <div className="w-full max-w-[320px] mt-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-between gap-3">
            <button
              onClick={togglePlay}
              className="w-9 h-9 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors cursor-pointer shadow"
              title={isPlaying ? 'Pause preview' : 'Play preview'}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>

            <button
              onClick={handleReset}
              className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Restart"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <div className="flex-1 text-center font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {formatTime(currentTimeSec)} / {formatTime(effectiveDuration)}
            </div>

            <div
              className="flex items-center gap-1 text-[11px] text-slate-400 font-medium"
              title="In-browser preview is kept silent. Voice audio is synthesized and included when you download."
            >
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              <span>Silent</span>
            </div>
          </div>

          {/* Download Video Action Card (With Full Sound) */}
          <div className="w-full max-w-[320px] mt-3 p-4 rounded-xl border border-red-200 dark:border-red-950/70 bg-gradient-to-br from-red-50/60 via-white to-slate-50 dark:from-red-950/20 dark:via-slate-900 dark:to-slate-950 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-red-600" />
                <span>Export & Download Video</span>
              </span>
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                With Sound
              </span>
            </div>

            <p className="text-[11px] text-slate-500 leading-normal">
              1080x1920 MP4 ভিডিওতে বাংলা স্পোকেন ভয়েসওভার সাউন্ড ও ফটো কার্ড ফ্রেম যুক্ত করে সরাসরি ডাউনলোড করুন।
            </p>

            {/* Active Bangladeshi Voice & Speed Badge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 px-2.5 py-1.5 rounded-lg text-emerald-800 dark:text-emerald-300">
                <span className="flex items-center gap-1.5 font-medium truncate">
                  <Mic className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    {activeClonedProfile
                      ? `🎙️ ${activeClonedProfile.name}`
                      : `🇧🇩 ${BANGLADESHI_VOICE_MODELS.find((v) => v.id === voice)?.banglaTitle || voice}`}
                  </span>
                </span>
                <span className="text-[10px] font-mono opacity-80 shrink-0">
                  {activeClonedProfile ? (activeClonedProfile.provider === 'elevenlabs' ? 'ElevenLabs' : 'Free GPU') : 'bn-BD'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1.5 font-medium">
                  <Gauge className="w-3.5 h-3.5 text-red-500" />
                  <span>ভয়েস স্পিড: <strong className="text-slate-900 dark:text-slate-100">{audioSpeed}x</strong></span>
                </span>
                <span className="text-[10px] text-slate-500 font-mono">
                  দৈর্ঘ্য: ~{effectiveDuration}s
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                onClick={handleDownloadVideo}
                disabled={isRenderingVideo}
                className="w-full py-2.5 px-3 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                {isRenderingVideo ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span className="truncate">{renderStatus || 'ভিডিও তৈরি হচ্ছে...'}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Short (MP4 with Sound)</span>
                  </>
                )}
              </button>

              <button
                onClick={handleDownloadAudioOnly}
                disabled={isRenderingAudio}
                className="w-full py-2 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isRenderingAudio ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>অডিও তৈরি হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-red-500" />
                    <span>Download Voiceover Only (MP3)</span>
                  </>
                )}
              </button>
            </div>

            {downloadSuccessUrl && (
              <div className="space-y-2">
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium truncate">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>সাউন্ড সহ MP4 ভিডিও ডাউনলোড সম্পন্ন!</span>
                  </span>
                  {downloadedBlobUrl && (
                    <a
                      href={downloadedBlobUrl}
                      download={`${(activePage.name || 'news').toLowerCase().replace(/[^a-z0-9]+/gi, '_')}_news_short.mp4`}
                      className="underline font-bold hover:text-emerald-900 shrink-0"
                    >
                      আবার ডাউনলোড
                    </a>
                  )}
                </div>

                {downloadedBlobUrl && (
                  <div className="rounded-xl overflow-hidden border border-slate-700 bg-slate-950 p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-300 font-medium px-1">
                      <span className="flex items-center gap-1 text-emerald-400">
                        <Play className="w-3 h-3 fill-current" />
                        <span>Play Downloaded Video ({renderedSpeed ? `${renderedSpeed}x` : `${audioSpeed}x`})</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">1080x1920 MP4</span>
                    </div>
                    <video
                      key={downloadedBlobUrl}
                      controls
                      playsInline
                      src={downloadedBlobUrl}
                      className="w-full aspect-[9/16] max-h-[240px] rounded-lg bg-black object-contain shadow-inner"
                    />
                    {((renderedSpeed !== null && Math.abs(renderedSpeed - audioSpeed) > 0.02) ||
                      (renderedVoice !== null && renderedVoice !== (selectedClonedVoiceId || voice))) && (
                      <div className="p-2 rounded-lg bg-amber-950/80 border border-amber-600/50 text-[10.5px] text-amber-200 mt-1">
                        ⚡ আপনি নতুন ভয়েস বা স্পিড ({activeClonedProfile ? activeClonedProfile.name : BANGLADESHI_VOICE_MODELS.find((v) => v.id === voice)?.name} · {audioSpeed}x) নির্বাচন করেছেন। আপডেট পেতে উপরের <strong>'Download Short'</strong> বাটনে ক্লিক করুন।
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {downloadError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>{downloadError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Spoken Script Editor & FFmpeg Command Inspector */}
        <div className="lg:col-span-7 space-y-6">
          {/* Voiceover Speed & Tempo Controller */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-red-600 dark:text-red-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  ভয়েস স্পিড কন্ট্রোলার (Voiceover Speed & Pacing)
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2.5 py-1 rounded-full bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 font-mono font-bold">
                  {audioSpeed}x স্পিড ({audioSpeed === 1.2 ? 'স্ট্যান্ডার্ড নিউজ' : audioSpeed > 1.2 ? 'দ্রুত' : 'স্বাভাবিক'})
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  ~{effectiveDuration} সে.
                </span>
              </div>
            </div>

            {/* Quick Speed Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium">কুইক স্পিড প্রিসেট:</span>
                <span className="text-[11px] text-slate-400">১.২x স্পিড ইউটিউব শর্টসের জন্য সবচেয়ে প্রাণবন্ত ও এনার্জেটিক</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {[
                  { speed: 1.0, label: '1.0x', desc: 'স্বাভাবিক' },
                  { speed: 1.15, label: '1.15x', desc: 'গতিশীল' },
                  { speed: 1.2, label: '1.2x ★', desc: 'নিউজ স্ট্যান্ডার্ড' },
                  { speed: 1.25, label: '1.25x', desc: 'ব্রেকিং' },
                  { speed: 1.35, label: '1.35x', desc: 'এক্সপ্রেস' },
                  { speed: 1.5, label: '1.5x', desc: 'সুপার ফাস্ট' },
                ].map((item) => (
                  <button
                    key={item.speed}
                    onClick={() => handleSpeedChange(item.speed)}
                    className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-all text-center cursor-pointer ${
                      Math.abs(audioSpeed - item.speed) < 0.01
                        ? 'bg-red-600 text-white font-bold shadow-sm ring-2 ring-red-400 dark:ring-red-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <div>{item.label}</div>
                    <div className="text-[10px] opacity-75">{item.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Precision Slider */}
            <div className="pt-1 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-slate-500" />
                  <span>কাস্টম স্পিড স্লাইডার (Custom Precision Slider):</span>
                </span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {audioSpeed.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min="0.8"
                max="1.6"
                step="0.05"
                value={audioSpeed}
                onChange={(e) => handleSpeedChange(parseFloat(e.target.value))}
                className="w-full accent-red-600 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                <span>0.8x (ধীর)</span>
                <span>1.0x (স্বাভাবিক)</span>
                <span className="text-red-600 font-bold">1.2x (প্রস্তাবিত)</span>
                <span>1.4x (দ্রুত)</span>
                <span>1.6x (সর্বোচ্চ)</span>
              </div>
            </div>

            {/* Live Audio Preview Test Button */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                <span>ভিডিও ডাউনলোড করার আগেই নির্বাচিত স্পিডে কণ্ঠস্বর শুনুন:</span>
              </div>
              <button
                type="button"
                onClick={handleListenVoicePreview}
                disabled={isLoadingPreview}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white shadow-sm disabled:opacity-50 shrink-0"
              >
                {isLoadingPreview ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>অডিও তৈরি হচ্ছে...</span>
                  </>
                ) : isPlayingPreview ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current text-red-500" />
                    <span>অডিও প্রিভিউ থামান</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-red-500" />
                    <span>🔊 {audioSpeed}x স্পিডে অডিও টেস্ট শুনুন</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Script Box */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-red-500" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Spoken Bengali News Summary Voiceover (Reels / Shorts)
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-mono">
                  {scriptWordCount} words · {scriptSentenceCount} বাক্য · ~{effectiveDuration}s
                </span>
                <button
                  type="button"
                  onClick={handleSummarizeNewsScript}
                  disabled={isSummarizingScript}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white transition-colors shadow-sm cursor-pointer"
                >
                  {isSummarizingScript ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>সারাংশ তৈরি হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>পূর্ণ সংবাদ সারাংশ তৈরি করুন</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {summaryStatusNote && (
              <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                ✓ {summaryStatusNote}
              </div>
            )}

            <textarea
              rows={7}
              value={scriptText}
              onChange={(e) => {
                setScriptText(cleanScriptGreeting(e.target.value));
                setSummaryStatusNote(null);
              }}
              placeholder="এখানে বাংলা সংবাদের পূর্ণ সারাংশ স্ক্রিপ্ট লিখুন বা উপরের বাটনে ক্লিক করে স্বয়ংক্রিয় সারাংশ তৈরি করুন..."
              className="w-full text-sm font-bengali p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-red-500 leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500">
              <div className="flex items-center gap-3">
                <span>
                  Active Voice:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {activeClonedProfile
                      ? `${activeClonedProfile.name} (Cloned)`
                      : BANGLADESHI_VOICE_MODELS.find((v) => v.id === voice)?.banglaTitle || voice}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  {activeClonedProfile
                    ? activeClonedProfile.provider === 'elevenlabs'
                      ? 'ElevenLabs Multilingual v2'
                      : 'Free GPU Cloned Voice'
                    : '🇧🇩 Bangladeshi Bengali (bn-BD)'}
                </span>
              </div>
              <div className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Full summary audio included in MP4 & Reels</span>
              </div>
            </div>
          </div>

          {/* Synchronized Subtitle Preview Box */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Word-Synced Subtitle Segments (SRT)</span>
              <span className="font-mono text-slate-500">Total Segments: {sentences.length}</span>
            </div>

            <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
              {sentences.map((sentence, idx) => {
                const isActive = idx === currentSentenceIndex;
                return (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-lg text-xs font-bengali transition-colors flex items-start gap-2.5 ${
                      isActive
                        ? 'bg-red-600 text-white font-bold shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-70 shrink-0 mt-0.5">
                      #{idx + 1}
                    </span>
                    <span className="leading-snug">{sentence}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Facebook Reels Direct Live Publish Card */}
          <div className="p-4 sm:p-5 rounded-2xl border border-blue-200 dark:border-blue-950/60 bg-gradient-to-br from-blue-50/50 via-white to-slate-50 dark:from-blue-950/20 dark:via-slate-900 dark:to-slate-950 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-blue-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Publish Facebook Reels ({activePage.name})
                  </h4>
                  {(activePage.fbPageId || credentials?.fbPageId) &&
                  (activePage.fbAccessToken || credentials?.fbAccessToken) ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      Page Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                      Needs Token
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  ৯:১৬ ভার্টিক্যাল ভিডিও সরাসরি {activePage.name} ফেসবুক পেজের Reels-এ আপলোড ও পাবলিশ করুন
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenCredentials}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Key className="w-3 h-3 text-amber-500" />
                  <span>Live Keys</span>
                </button>

                <button
                  type="button"
                  onClick={handlePublishFacebookReel}
                  disabled={fbReelLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  {fbReelLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Publishing Reel...</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Publish Facebook Reel</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {fbReelResult && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-1 ${
                  fbReelResult.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {fbReelResult.ok ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{fbReelResult.message}</span>
                </div>
                {fbReelResult.url && (
                  <a
                    href={fbReelResult.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 underline font-medium hover:text-blue-700"
                  >
                    <span>View Live Facebook Reel</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {fbReelResult.error && (
                  <p className="text-[11px] opacity-90 font-mono">{fbReelResult.error}</p>
                )}
              </div>
            )}
          </div>

          {/* YouTube Shorts Direct Live Publish Card */}
          <div className="p-4 sm:p-5 rounded-2xl border border-red-200 dark:border-red-950/60 bg-gradient-to-br from-red-50/50 via-white to-slate-50 dark:from-red-950/20 dark:via-slate-900 dark:to-slate-950 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Youtube className="w-4 h-4 text-red-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Live YouTube Shorts Dispatch
                  </h4>
                  {credentials?.ytClientId && credentials?.ytRefreshToken ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      OAuth Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                      Needs Setup
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Upload this 9:16 vertical short directly to your connected YouTube channel as a Short
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenCredentials}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Key className="w-3 h-3 text-amber-500" />
                  <span>Configure Keys</span>
                </button>

                <button
                  type="button"
                  onClick={handlePublishToYouTube}
                  disabled={ytPublishLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  {ytPublishLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Uploading to YouTube...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Short Live</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {ytPublishResult && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-1 ${
                  ytPublishResult.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {ytPublishResult.ok ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{ytPublishResult.message}</span>
                </div>
                {ytPublishResult.url && (
                  <a
                    href={ytPublishResult.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400 underline font-medium hover:text-red-700"
                  >
                    <span>View on YouTube</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {ytPublishResult.error && (
                  <p className="text-[11px] opacity-90 font-mono">
                    {ytPublishResult.error}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* FFmpeg Direct Command Generator */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-slate-300 space-y-2">
            <div className="flex items-center justify-between text-slate-500 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5" />
                <span>Production FFmpeg Subprocess Command (video_generator.py)</span>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(ffmpegCommand);
                  setCopiedFfmpeg(true);
                  setTimeout(() => setCopiedFfmpeg(false), 2000);
                }}
                className="flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer"
              >
                {copiedFfmpeg ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedFfmpeg ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap leading-relaxed text-slate-300 text-[11px]">
              {ffmpegCommand}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
