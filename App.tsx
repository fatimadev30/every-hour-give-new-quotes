import React, { useState, useEffect, useRef } from 'react';
import { getMotivationalQuotes, getQuoteAudio } from './services/geminiService';

// Audio decoding utilities as per guidelines
function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  // The TTS model returns mono audio at 24000 sample rate
  const numChannels = 1;
  const sampleRate = 24000;
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }
  return buffer;
}


const LoadingSpinner: React.FC = () => (
  <div className="flex flex-col items-center justify-center space-y-4">
    <div className="w-16 h-16 border-4 border-dashed rounded-full animate-spin border-white/80"></div>
    <p className="text-white/90 text-lg tracking-wider">Brewing some inspiration...</p>
  </div>
);

const App: React.FC = () => {
  const [quotes, setQuotes] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(true);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBuffersRef = useRef<(AudioBuffer | null)[]>([]);

  useEffect(() => {
    const fetchAndPrepare = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const previousQuotesRaw = localStorage.getItem('lastQuotes');
        const previousQuotes = previousQuotesRaw ? JSON.parse(previousQuotesRaw) : undefined;
        const newQuotes = await getMotivationalQuotes(previousQuotes);
        setQuotes(newQuotes);
        localStorage.setItem('lastQuotes', JSON.stringify(newQuotes));
        setIsLoading(false);
        
        // Fetch audio after quotes are loaded
        setIsLoadingAudio(true);
        const audioDataPromises = newQuotes.map(quote => getQuoteAudio(quote));

        // Process audio
        Promise.all(audioDataPromises).then(async base64AudioDataArray => {
            if (!audioContextRef.current) {
                audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
            }
            const decodedBuffers = await Promise.all(
                base64AudioDataArray.map(base64 => {
                    if(base64) return decodeAudioData(decode(base64), audioContextRef.current!);
                    return Promise.resolve(null);
                })
            );
            audioBuffersRef.current = decodedBuffers;
        }).catch(err => {
            console.error("Audio generation failed:", err)
        }).finally(() => {
            setIsLoadingAudio(false);
        });

      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "An unknown error occurred.";
        setError(errorMessage);
        setQuotes(["The best way to predict the future is to create it."]); // Fallback
        setIsLoading(false);
        setIsLoadingAudio(false);
      }
    };

    fetchAndPrepare();
  }, []);

  const stopPlayback = () => {
    if (sourceNodeRef.current) {
        sourceNodeRef.current.onended = null;
        sourceNodeRef.current.stop();
        sourceNodeRef.current = null;
    }
    setIsSpeaking(false);
  };

  const handleNavigation = (direction: 'next' | 'prev') => {
    stopPlayback();
    if (direction === 'next') {
        setCurrentIndex((prev) => (prev + 1) % quotes.length);
    } else {
        setCurrentIndex((prev) => (prev - 1 + quotes.length) % quotes.length);
    }
  };

  const handlePlayPause = () => {
    if (!audioContextRef.current || audioBuffersRef.current.length === 0) return;

    if (isSpeaking) {
      stopPlayback();
    } else {
      const audioBuffer = audioBuffersRef.current[currentIndex];
      if (!audioBuffer) return;

      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);
      source.start();
      source.onended = () => {
        setIsSpeaking(false);
        sourceNodeRef.current = null;
      };
      sourceNodeRef.current = source;
      setIsSpeaking(true);
    }
  };

  useEffect(() => {
    return () => {
      stopPlayback();
      audioContextRef.current?.close().catch(console.error);
    };
  }, []);

  return (
    <main className="flex items-center justify-center min-h-screen bg-gradient-to-br from-gray-900 via-purple-900 to-violet-600 font-sans text-white p-4">
      <div className="w-full max-w-2xl text-center bg-white/10 backdrop-blur-md rounded-2xl shadow-2xl p-8 md:p-12 border border-white/20 transition-all duration-500 ease-in-out">
        {isLoading ? (
          <LoadingSpinner />
        ) : (
          <div className="flex flex-col items-center space-y-8">
            <div className="relative w-full min-h-[200px] md:min-h-[250px] flex items-center justify-center">
              <button onClick={() => handleNavigation('prev')} aria-label="Previous quote" className="absolute z-10 left-0 top-1/2 -translate-y-1/2 p-2 rounded-full hover:bg-white/20 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
              </button>
              
              <p 
                key={currentIndex + '_text'}
                className="text-2xl md:text-3xl font-semibold tracking-tight animate-fade-in-up px-10"
              >
                "{quotes[currentIndex]}"
              </p>

              <button onClick={() => handleNavigation('next')} aria-label="Next quote" className="absolute z-10 right-0 top-1/2 -translate-y-1/2 p-2 rounded-full hover:bg-white/20 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
              </button>
            </div>

            <div className="flex space-x-2">
                {quotes.map((_, index) => (
                    <div key={index} className={`w-3 h-3 rounded-full transition-colors ${currentIndex === index ? 'bg-white' : 'bg-white/40'}`}></div>
                ))}
            </div>

            {error && (
              <div className="text-red-300 text-lg">
                <p>Oops! Could not fetch new inspiration, showing fallback quotes.</p>
              </div>
            )}
            {audioBuffersRef.current.length > 0 && (
                <button
                    onClick={handlePlayPause}
                    disabled={isLoadingAudio}
                    className="flex items-center justify-center gap-3 px-6 py-3 bg-white/20 rounded-full text-lg font-semibold border border-white/30 hover:bg-white/30 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-white/50"
                    aria-label={isSpeaking ? "Pause quote" : "Read quote aloud"}
                >
                    {isLoadingAudio ? (
                        <>
                            <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span>Loading Audio...</span>
                        </>
                    ) : isSpeaking ? (
                        <>
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span>Pause</span>
                        </>
                    ) : (
                        <>
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span>Read Aloud</span>
                        </>
                    )}
                </button>
            )}
            <p className="text-base md:text-lg text-white/80 pt-4 border-t border-white/20 w-full max-w-md">
              <span className="mr-2">⏳</span>A new set of quotes will appear after one hour!
            </p>
          </div>
        )}
      </div>
    </main>
  );
};

export default App;