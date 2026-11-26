export type VoiceProviderType = 'edge' | 'elevenlabs' | 'custom_server';

export interface ClonedVoiceProfile {
  id: string;
  name: string;
  provider: 'elevenlabs' | 'custom_server';
  voiceId: string;
  serverUrl?: string;
  serverEngine?: 'colab' | 'huggingface' | 'runpod';
  sampleFileName?: string;
  referenceAudioBase64?: string;
  referenceTranscript?: string;
  createdAt: string;
}

const STORAGE_CLONED_VOICES_KEY = 'potrica_cloned_voices_v1';

export function loadClonedVoices(): ClonedVoiceProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_CLONED_VOICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveClonedVoices(voices: ClonedVoiceProfile[]): void {
  try {
    localStorage.setItem(STORAGE_CLONED_VOICES_KEY, JSON.stringify(voices));
  } catch (e) {
    console.warn('Could not save cloned voices to localStorage:', e);
  }
}

export function readAudioFileAsBase64(file: File): Promise<{
  base64: string;
  mimeType: string;
  fileName: string;
}> {
  return new Promise((resolve, reject) => {
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('অডিও ফাইল ৮ মেগাবাইটের কম হতে হবে (১০–৬০ সেকেন্ড যথেষ্ট)'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('অডিও ফাইল পড়তে সমস্যা হয়েছে'));
    reader.onload = () => {
      resolve({
        base64: String(reader.result || ''),
        mimeType: file.type || 'audio/mpeg',
        fileName: file.name,
      });
    };
    reader.readAsDataURL(file);
  });
}
