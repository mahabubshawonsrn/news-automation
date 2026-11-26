import React, { useState, useEffect, useRef } from 'react';
import {
  Sun,
  Sunset,
  CloudSun,
  Moon,
  Flag,
  Share2,
  Download,
  Copy,
  Check,
  RefreshCw,
  Sparkles,
  MapPin,
  Thermometer,
  Wind,
  Droplets,
  Calendar,
  ExternalLink,
  Key,
  AlertCircle,
} from 'lucide-react';
import { AppCredentials } from './CredentialsModal';
import { NewsPageProfile } from '../types/newsPage';

interface WeatherData {
  city: string;
  tempNow: number;
  tempNowBn: string;
  tempMaxBn: string;
  tempMinBn: string;
  humidityBn: string;
  windSpeedBn: string;
  conditionBn: string;
  sunriseBn: string;
  sunsetBn: string;
}

interface DailyRoutineTabProps {
  credentials?: AppCredentials;
  onOpenCredentials?: () => void;
  activePage: NewsPageProfile;
}

export const DailyRoutineTab: React.FC<DailyRoutineTabProps> = ({
  credentials,
  onOpenCredentials,
  activePage,
}) => {
  const [postType, setPostType] = useState<'morning' | 'weather' | 'evening' | 'night' | 'national'>('morning');
  const [selectedCity, setSelectedCity] = useState({ name: 'ঢাকা', lat: 23.8103, lon: 90.4125 });
  const [weather, setWeather] = useState<WeatherData>({
    city: 'ঢাকা',
    tempNow: 26,
    tempNowBn: '২৬',
    tempMaxBn: '৩১',
    tempMinBn: '২৩',
    humidityBn: '৬৫',
    windSpeedBn: '১০',
    conditionBn: 'পরিষ্কার ও রোদেলা',
    sunriseBn: 'সকাল ৫:৫৮',
    sunsetBn: 'বিকাল ৫:২১',
  });
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [postSuccess, setPostSuccess] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const cities = [
    { name: 'ঢাকা', lat: 23.8103, lon: 90.4125 },
    { name: 'চট্টগ্রাম', lat: 22.3569, lon: 91.7832 },
    { name: 'সিলেট', lat: 24.8949, lon: 91.8687 },
    { name: 'রাজশাহী', lat: 24.3745, lon: 88.6042 },
    { name: 'খুলনা', lat: 22.8456, lon: 89.5403 },
  ];

  // National day presets
  const nationalDayPresets = [
    {
      date: '২৬শে মার্চ',
      title: 'মহান স্বাধীনতা ও জাতীয় দিবস',
      subtext: 'রক্তস্নাত ২৬শে মার্চ: বিনম্র শ্রদ্ধা সকল বীর মুক্তিযোদ্ধাদের প্রতি',
      badge: 'স্বাধীনতা দিবস',
      caption: `🇧🇩 মহান স্বাধীনতা ও জাতীয় দিবস 🇧🇩\n\nরক্তস্নাত ২৬শে মার্চ—বাঙালির আত্মপরিচয় ও শৃঙ্খলমুক্তির অবিনাশী দিন। লাখো শহীদের পবিত্র আত্মত্যাগে অর্জিত আমাদের এই প্রিয় মাতৃভূমি।\n\nএই ঐতিহাসিক দিনে সকল বীর মুক্তিযোদ্ধা ও বীরাঙ্গনাদের প্রতি জানাই গভীরতম শ্রদ্ধা ও বিনম্র অভিবাদন। আসুন, মুক্তিযুদ্ধের চেতনায় উদ্বুদ্ধ হয়ে আমরা গড়ে তুলি এক উন্নত, বৈষম্যহীন ও মানবিক বাংলাদেশ।\n\nসবার প্রতি স্বাধীনতা দিবসের রক্তিম শুভেচ্ছা! 🌸❤️\n#IndependenceDay #26March #Bangladesh #Victory #AutoNewsBangla`,
    },
    {
      date: '১৬ই ডিসেম্বর',
      title: 'মহান বিজয় দিবস',
      subtext: '১৬ই ডিসেম্বর: বীর বাঙালির অনন্য অহংকার ও বিজয়ের গৌরবগাথা',
      badge: 'বিজয় দিবস',
      caption: `🇧🇩 শুভ মহান বিজয় দিবস 🇧🇩\n\nদীর্ঘ ৯ মাসের রক্তক্ষয়ী সংগ্রাম আর ৩০ লাখ শহীদের রক্তের বিনিময়ে অর্জিত হয়েছে আমাদের লাল-সবুজের পতাকা। আজ বাঙালি জাতির শ্রেষ্ঠতম অহংকারের দিন।\n\nসকল বীর শহীদ ও বীর মুক্তিযোদ্ধাদের জানাই বিনম্র শ্রদ্ধাঞ্জলি। জয় বাংলা, জয় হোক বাংলাদেশের!\n\n#VictoryDay #16December #BijoyDibas #Bangladesh #AutoNewsBangla`,
    },
    {
      date: '২১শে ফেব্রুয়ারি',
      title: 'মহান শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস',
      subtext: 'রক্তে রাঙানো একুশে ফেব্রুয়ারি, আমি কি ভুলিতে পারি',
      badge: 'একুশে ফেব্রুয়ারি',
      caption: `🥀 অমর একুশে ফেব্রুয়ারি — মহান শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস 🥀\n\n'আমার ভাইয়ের রক্তে রাঙানো একুশে ফেব্রুয়ারি, আমি কি ভুলিতে পারি...'\n\nভাষার জন্য রক্ত দেওয়া পৃথিবীর একমাত্র জাতি আমরা। সালাম, বরকত, রফিক, জব্বারসহ সকল ভাষা শহীদদের প্রতি গভীর শ্রদ্ধা ও বিনম্র ভালোবাসা।\n\nবাংলা ভাষা ও সংস্কৃতির মর্যাদা রক্ষা করাই হোক আমাদের প্রতিদিনের অঙ্গীকার।\n#MotherLanguageDay #EkusheyFebruary #21Feb #BanglaBhasha #AutoNewsBangla`,
    },
    {
      date: 'পহেলা বৈশাখ',
      title: 'শুভ নববর্ষ - শুভ পহেলা বৈশাখ',
      subtext: 'মুছে যাক গ্লানি, ঘুচে যাক জরা—নতুন বছর বয়ে আনুক আনন্দধারা',
      badge: 'পহেলা বৈশাখ',
      caption: `🎉 শুভ নববর্ষ! পহেলা বৈশাখের আন্তরিক শুভেচ্ছা সবাইকে! 🌾\n\n'এসো হে বৈশাখ, এসো এসো...'\nপুরনো বছরের সব দুঃখ, গ্লানি আর ব্যর্থতা মুছে দিয়ে নতুন বছর আপনার জীবনে বয়ে নিয়ে আসুক অফুরন্ত আনন্দ, শান্তি আর সমৃদ্ধি।\n\nনতুন বছরের প্রতিটি দিন কাটুক স্বপ্নপূরণের হাসিতে। শুভ নববর্ষ ১৪৩১! 🌸☀️\n#PohelaBoishakh #ShuvoNoboborsho #BengaliNewYear #Bangladesh #AutoNewsBangla`,
    },
  ];

  const [selectedNatDay, setSelectedNatDay] = useState(nationalDayPresets[0]);

  // Fetch weather data
  useEffect(() => {
    setLoadingWeather(true);
    fetch(`/api/weather/bangladesh?lat=${selectedCity.lat}&lon=${selectedCity.lon}&city=${encodeURIComponent(selectedCity.name)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data.error) {
          setWeather(data);
        }
        setLoadingWeather(false);
      })
      .catch((err) => {
        console.error('Failed to fetch weather', err);
        setLoadingWeather(false);
      });
  }, [selectedCity]);

  // Content configuration based on post type
  const getContent = () => {
    switch (postType) {
      case 'morning':
        return {
          badge: 'শুভ সকাল',
          headline: `শুভ সকাল · সূর্যোদয় ${weather.sunriseBn}`,
          subtext: `আজকের তাপমাত্রা ${weather.tempNowBn}° সে. (${weather.conditionBn}) · দিনটি শুভ হোক`,
          theme: 'morning',
          caption: `🌅 শুভ সকাল! নতুন দিনের স্নিগ্ধ আলোয় আপনার প্রতিটি মুহূর্ত ভরে উঠুক অনাবিল আনন্দে।\n\n📍 আজকের দিনপঞ্জি ও আবহাওয়া বার্তা (${weather.city}):\n☀️ সূর্যোদয়: ${weather.sunriseBn}\n🌇 সূর্যাস্ত: ${weather.sunsetBn}\n🌡️ বর্তমান তাপমাত্রা: ${weather.tempNowBn}° সে. (${weather.conditionBn})\n🌡️ সর্বোচ্চ: ${weather.tempMaxBn}° সে. | সর্বনিম্ন: ${weather.tempMinBn}° সে.\n💧 আর্দ্রতা: ${weather.humidityBn}%\n\nএকটি ইতিবাচক দৃষ্টিভঙ্গি নিয়ে শুরু করুন আজকের দিনটি। ভালো থাকুন, সুস্থ থাকুন! 🌸\n#GoodMorning #ShuvoSokal #Sunrise #WeatherUpdate #Bangladesh #AutoNewsBangla`,
        };
      case 'weather':
        return {
          badge: 'আবহাওয়া বার্তা',
          headline: `আজকের আবহাওয়া: ${weather.conditionBn}`,
          subtext: `তাপমাত্রা ${weather.tempMinBn}° থেকে ${weather.tempMaxBn}° সে. · আর্দ্রতা ${weather.humidityBn}%`,
          theme: 'weather',
          caption: `🌦️ আজকের সার্বিক আবহাওয়া বুলেটিন (${weather.city} ও পার্শ্ববর্তী অঞ্চল):\n\n• আকাশ ও আবহাওয়া: ${weather.conditionBn}\n• বর্তমান তাপমাত্রা: ${weather.tempNowBn}° সেলসিয়াস\n• সর্বোচ্চ তাপমাত্রা: ${weather.tempMaxBn}° সেলসিয়াস\n• সর্বনিম্ন তাপমাত্রা: ${weather.tempMinBn}° সেলসিয়াস\n• বাতাসের আর্দ্রতা: ${weather.humidityBn}%\n• বাতাসের গতি: ${weather.windSpeedBn} কিমি/ঘণ্টা\n• আজকের সূর্যাস্ত: ${weather.sunsetBn}\n\nপ্রয়োজনীয় প্রস্তুতি নিয়ে নিরাপদে কাজে বের হন। সবার দিনটি নিরাপদ ও স্বস্তিদায়ক হোক! ☔☀️\n#WeatherUpdate #DhakaWeather #BangladeshWeather #AutoNewsBangla`,
        };
      case 'evening':
        return {
          badge: 'শুভ সন্ধ্যা',
          headline: `শুভ সন্ধ্যা · সূর্যাস্ত ${weather.sunsetBn}`,
          subtext: `দিনের ক্লান্তির শেষে আপনজনের সান্নিধ্যে কাটুক স্নিগ্ধ সময়`,
          theme: 'evening',
          caption: `🌇 শুভ সন্ধ্যা! গোধূলির রক্তিম আভা ছড়িয়ে বিদায় নিল আরেকটি কর্মমুখর দিন।\n\n📍 আজকের সূর্যাস্তের সময়: ${weather.sunsetBn} (${weather.city})\nসারাদিনের ব্যস্ততা ও ক্লান্তির অবসানে সন্ধ্যার এই স্নিগ্ধ বাতাস আপনার মনকে শান্ত করুক। প্রিয়জনদের সাথে আনন্দময় মুহূর্ত কাটুক।\n\nসবার জন্য রইল একরাশ শুভকামনা ও শুভ সন্ধ্যা! ☕🌆\n#GoodEvening #ShuvoSondha #Sunset #Bangladesh #AutoNewsBangla`,
        };
      case 'night':
        return {
          badge: 'শুভ রাত্রি',
          headline: `শুভ রাত্রি · শান্তির ঘুমে কাটুক রাত`,
          subtext: `আজকের সব ব্যস্ততা ভুলে প্রশান্তির বিশ্রামে প্রস্তুতি নিন`,
          theme: 'night',
          caption: `🌙 শুভ রাত্রি! দিনের কোলাহল পেরিয়ে এবার শান্তির ঘুমে ক্লান্তি মুছে নেওয়ার সময়।\n\nআজকের যা কিছু অপূর্ণ ছিল, আগামীকালের নতুন সূর্য যেন তা পূর্ণতার আলোয় ভরিয়ে দেয়। ইতিবাচক মন নিয়ে ঘুমাতে যান।\n\nসবার জন্য একরাশ প্রশান্তিময় শুভ রাত্রি! 🌌✨\n#GoodNight #ShuvoRatri #SweetDreams #Peace #AutoNewsBangla`,
        };
      case 'national':
        return {
          badge: selectedNatDay.badge,
          headline: selectedNatDay.title,
          subtext: selectedNatDay.subtext,
          theme: 'flag',
          caption: selectedNatDay.caption,
        };
    }
  };

  const content = getContent();

  // Render on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1200;
    const h = 630;
    canvas.width = w;
    canvas.height = h;

    // Background Gradient based on theme
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (content.theme === 'morning') {
      bgGrad.addColorStop(0, '#f59e0b'); // Amber
      bgGrad.addColorStop(0.35, '#d97706');
      bgGrad.addColorStop(0.7, '#1e293b');
      bgGrad.addColorStop(1, '#0f172a');
    } else if (content.theme === 'evening') {
      bgGrad.addColorStop(0, '#e11d48'); // Crimson Rose
      bgGrad.addColorStop(0.4, '#831843');
      bgGrad.addColorStop(0.8, '#1e1b4b');
      bgGrad.addColorStop(1, '#0f172a');
    } else if (content.theme === 'weather') {
      bgGrad.addColorStop(0, '#0284c7'); // Sky blue
      bgGrad.addColorStop(0.5, '#0369a1');
      bgGrad.addColorStop(1, '#0f172a');
    } else if (content.theme === 'flag') {
      // Bottle green with crimson sun
      bgGrad.addColorStop(0, '#006a4e');
      bgGrad.addColorStop(1, '#023a2a');
    } else {
      // Night
      bgGrad.addColorStop(0, '#0a0f24');
      bgGrad.addColorStop(0.5, '#070b1a');
      bgGrad.addColorStop(1, '#02040a');
    }

    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Draw Flag Crimson Sun if national theme
    if (content.theme === 'flag') {
      ctx.fillStyle = 'rgba(244, 42, 65, 0.9)';
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.44, 185, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top subtle vignette
    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.25);
    topGrad.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
    topGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, h * 0.25);

    // Bottom dark text scrim for 100% legibility
    const botGrad = ctx.createLinearGradient(0, h * 0.35, 0, h);
    botGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    botGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.65)');
    botGrad.addColorStop(1, 'rgba(0, 0, 0, 0.92)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h * 0.35, w, h * 0.65);

    const padX = 65;

    // 1. Badge (Top Left)
    ctx.font = 'bold 22px "Hind Siliguri", system-ui, sans-serif';
    const badgeText = content.badge;
    const badgeW = ctx.measureText(badgeText).width + 36;
    const badgeH = 42;
    ctx.fillStyle = '#dc2626'; // Red 600
    ctx.beginPath();
    ctx.roundRect(padX, 45, badgeW, badgeH, 6);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, padX + 18, 45 + badgeH / 2 + 1);

    // 2. Watermark / Brand Name (Top Right)
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    const brandName = `${activePage.name} · দৈনিক আপডেট`;
    const brandW = ctx.measureText(brandName).width;
    ctx.fillText(brandName, w - padX - brandW, 45 + badgeH / 2);

    // 3. Headline & Kicker
    const startY = h - 200;
    const barW = 8;
    const barH = 125;
    ctx.fillStyle = '#facc15'; // Amber yellow
    ctx.beginPath();
    ctx.roundRect(padX, startY, barW, barH, 4);
    ctx.fill();

    // Headline Text
    ctx.font = 'bold 50px "Hind Siliguri", "Noto Serif Bengali", system-ui, sans-serif';
    const textX = padX + barW + 24;

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
    ctx.fillText(content.headline, textX + 2, startY + 45);
    // Main Text
    ctx.fillStyle = '#ffffff';
    ctx.fillText(content.headline, textX, startY + 43);

    // Subtext
    ctx.font = '500 28px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.95)';
    ctx.fillText(content.subtext, textX, startY + 105);
  }, [content, weather, activePage]);

  const handleDownloadCard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `routine_${postType}_card.png`;
    link.href = canvas.toDataURL('image/png', 0.95);
    link.click();
  };

  const handleCopyCaption = () => {
    navigator.clipboard.writeText(content.caption);
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 2000);
  };

  const [livePostResult, setLivePostResult] = useState<{
    ok: boolean;
    message: string;
    url?: string;
    error?: string;
  } | null>(null);

  const handleSimulatePost = async () => {
    const fbPageId = activePage.fbPageId || credentials?.fbPageId;
    const fbAccessToken = activePage.fbAccessToken || credentials?.fbAccessToken;

    if (!fbPageId || !fbAccessToken) {
      setLivePostResult({
        ok: false,
        message: 'ফেসবুক ক্রেডেনশিয়াল প্রয়োজন',
        error: 'অনুগ্রহ করে "Live Keys" বা পেজ ম্যানেজারে আপনার Facebook Page ID ও Access Token যুক্ত করুন।',
      });
      onOpenCredentials?.();
      return;
    }

    setIsPosting(true);
    setLivePostResult(null);

    try {
      const res = await fetch('/api/facebook/publish-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId: fbPageId,
          pageAccessToken: fbAccessToken,
          caption: content.caption,
          imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&h=630&fit=crop',
        }),
      });

      const data = await res.json();
      if (res.ok && data.ok) {
        setLivePostResult({
          ok: true,
          message: 'সফলভাবে আপনার ফেসবুক পেজে পোস্ট পাবলিশ হয়েছে!',
          url: data.postUrl,
        });
      } else {
        setLivePostResult({
          ok: false,
          message: 'ফেসবুক পাবলিশ ব্যর্থ হয়েছে',
          error: data.error || 'Meta API error',
        });
      }
    } catch (err: any) {
      setLivePostResult({
        ok: false,
        message: 'সার্ভার সংযোগ সমস্যা',
        error: err.message,
      });
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-950 to-amber-950/60 border border-slate-800 text-white p-7">
        <div className="max-w-3xl space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <span>Automated Daily Post Generator</span>
            <span aria-hidden="true">·</span>
            <span>Facebook Page Auto-Poster</span>
            <span aria-hidden="true">·</span>
            <span>$0 Open-Meteo Weather API</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white text-balance">
            Daily Greetings, Sunrise-Sunset & National Days
          </h1>
          <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
            Automatically generates and posts daily "Good Morning" with exact sunrise time, "Weather Bulletins", "Good Evening" with sunset time, "Good Night", and commemorative Bangladesh National Days cards directly to your Facebook Page.
          </p>
        </div>

        {/* Live Weather Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6 pt-5 border-t border-slate-800/80">
          <div>
            <div className="text-[11px] text-slate-400 font-medium">স্থান (Location)</div>
            <div className="text-base font-bold text-white flex items-center gap-1 font-bengali">
              <MapPin className="w-3.5 h-3.5 text-red-400" />
              <span>{weather.city}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-medium">বর্তমান তাপমাত্রা</div>
            <div className="text-base font-bold text-amber-400 font-bengali">
              {weather.tempNowBn}° সে. ({weather.conditionBn})
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-medium">আজকের সূর্যোদয়</div>
            <div className="text-base font-bold text-white font-bengali">
              {weather.sunriseBn}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-medium">আজকের সূর্যাস্ত</div>
            <div className="text-base font-bold text-white font-bengali">
              {weather.sunsetBn}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-medium">তাপমাত্রা সীমা</div>
            <div className="text-base font-bold text-slate-200 font-bengali">
              {weather.tempMinBn}° - {weather.tempMaxBn}° সে.
            </div>
          </div>
        </div>
      </div>

      {/* Routine Type Selector & City Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Post Type Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/90 rounded-xl text-xs font-semibold">
          {[
            { id: 'morning', label: '🌅 শুভ সকাল ও সূর্যোদয়', icon: Sun },
            { id: 'weather', label: '🌦️ আবহাওয়া বার্তা', icon: CloudSun },
            { id: 'evening', label: '🌇 শুভ সন্ধ্যা ও সূর্যাস্ত', icon: Sunset },
            { id: 'night', label: '🌙 শুভ রাত্রি', icon: Moon },
            { id: 'national', label: '🇧🇩 বিশেষ জাতীয় দিবস', icon: Flag },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setPostType(item.id as any)}
              className={`px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                postType === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* City Filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">বিভাগ/শহর:</span>
          <select
            value={selectedCity.name}
            onChange={(e) => {
              const c = cities.find((x) => x.name === e.target.value);
              if (c) setSelectedCity(c);
            }}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bengali cursor-pointer"
          >
            {cities.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* If National Day Selected: Preset Picker */}
      {postType === 'national' && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/40 dark:bg-red-950/20 space-y-2">
          <div className="text-xs font-semibold text-red-900 dark:text-red-300 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-red-500" />
            <span>জাতীয় দিবস ও বিশেষ উৎসব নির্বাচন করুন (ক্যালেন্ডার স্বয়ংক্রিয়ভাবে সনাক্ত করবে):</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {nationalDayPresets.map((preset) => (
              <button
                key={preset.date}
                onClick={() => setSelectedNatDay(preset)}
                className={`px-3 py-1.5 text-xs font-bengali rounded-lg border transition-colors cursor-pointer ${
                  selectedNatDay.date === preset.date
                    ? 'bg-red-600 text-white font-bold border-red-600 shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-red-400'
                }`}
              >
                {preset.date} ({preset.badge})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Studio: Canvas Card Preview & Facebook Caption */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Generated Visual Card (1200x630) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Facebook Photo Card (1200x630 High-Resolution)</span>
            <span>100% Unbroken Bengali Typography</span>
          </div>

          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-xl bg-slate-950 p-3">
            <canvas
              ref={canvasRef}
              className="w-full h-auto max-h-[480px] object-contain rounded-xl shadow-inner"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="text-xs text-slate-500 font-mono">
              Saved via: pipeline/daily_routine.py
            </div>
            <button
              onClick={handleDownloadCard}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG Card</span>
            </button>
          </div>
        </div>

        {/* Right: Social Post Caption & Auto-Post Trigger */}
        <div className="lg:col-span-5 space-y-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Share2 className="w-4 h-4 text-blue-600" />
              <span>Facebook Post Caption (Formatted)</span>
            </div>
            <button
              onClick={handleCopyCaption}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              {copiedCaption ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCaption ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {/* Caption Box */}
          <textarea
            rows={10}
            value={content.caption}
            readOnly
            className="w-full text-xs font-bengali p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none"
          />

          {/* Action Trigger Box */}
          <div className="space-y-3 pt-2">
            <button
              onClick={handleSimulatePost}
              disabled={isPosting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer"
            >
              {isPosting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Posting to Facebook Page...</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Post this Update to Facebook Page</span>
                </>
              )}
            </button>

            {livePostResult && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                  livePostResult.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {livePostResult.ok ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{livePostResult.message}</span>
                </div>
                {livePostResult.url && (
                  <a
                    href={livePostResult.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 underline font-medium hover:text-blue-800"
                  >
                    <span>View Live Post on Facebook</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {livePostResult.error && (
                  <p className="text-[11px] opacity-90 font-mono">
                    {livePostResult.error}
                  </p>
                )}
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-[11px] text-slate-500 space-y-1">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                24/7 Automation Cron Schedule:
              </div>
              <div>• সকাল ৬:০০: শুভ সকাল ও সূর্যোদয়ের সময় পোস্ট</div>
              <div>• দুপুর ১২:০০: আজকের সার্বিক আবহাওয়া বুলেটিন</div>
              <div>• বিকাল ৫:৩০: শুভ সন্ধ্যা ও সূর্যাস্তের সময় পোস্ট</div>
              <div>• রাত ১০:০০: শুভ রাত্রি ও অনুপ্রেরণামূলক উক্তি</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
