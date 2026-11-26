import React, { useState, useRef, useEffect } from 'react';
import { Play, Moon, Sun, Key, ChevronDown, Plus, Settings2, Check } from 'lucide-react';
import { NewsPageProfile, DEFAULT_LOGO_URL } from '../types/newsPage';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isDark: boolean;
  setIsDark: (val: boolean | ((prev: boolean) => boolean)) => void;
  onRunDemo: () => void;
  isProcessing: boolean;
  onOpenCredentials: () => void;
  hasLiveCredentials: boolean;
  pages: NewsPageProfile[];
  activePage: NewsPageProfile;
  onSelectPage: (pageId: string) => void;
  onOpenPageManager: (options?: { createNew?: boolean; editPageId?: string }) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  isDark,
  setIsDark,
  onRunDemo,
  isProcessing,
  onOpenCredentials,
  hasLiveCredentials,
  pages,
  activePage,
  onSelectPage,
  onOpenPageManager,
}) => {
  const [pageMenuOpen, setPageMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setPageMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems = [
    { id: 'pipeline', label: 'Pipeline' },
    { id: 'daily', label: 'Daily & Weather' },
    { id: 'photocard', label: 'Photo Card Studio' },
    { id: 'shorts', label: 'Reels & Shorts' },
    { id: 'distribution', label: 'Go/Node + DB' },
    { id: 'code', label: 'Code & Setup' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 px-6 py-3.5">
        {/* Zone 1: Active News Page Brand + Multi-Page Switcher */}
        <div className="relative flex items-center gap-2 shrink-0" ref={menuRef}>
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('pipeline');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap flex items-center gap-2.5"
          >
            <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-0.5 flex items-center justify-center shadow-sm overflow-hidden">
              <img
                src={activePage.logoUrl || DEFAULT_LOGO_URL}
                alt={activePage.name}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-col">
              <span className="leading-tight font-black tracking-tight max-w-[140px] truncate">
                {activePage.name}
              </span>
              <span className="text-[10px] text-slate-500 font-mono tracking-normal font-normal max-w-[140px] truncate">
                {activePage.tagline || 'Automated News Pipeline'}
              </span>
            </div>
          </a>

          <button
            type="button"
            onClick={() => setPageMenuOpen((v) => !v)}
            title="নিউজ পেজ পরিবর্তন বা নতুন পেজ যুক্ত করুন"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
          >
            <span>{pages.length > 1 ? `${pages.length} Pages` : 'Pages'}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {pageMenuOpen && (
            <div className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-2 space-y-1 z-50">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                নিউজ পেজ পরিবর্তন করুন
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1">
                {pages.map((page) => {
                  const isActive = page.id === activePage.id;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => {
                        onSelectPage(page.id);
                        setPageMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 font-bold'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <img
                        src={page.logoUrl || DEFAULT_LOGO_URL}
                        alt={page.name}
                        className="w-6 h-6 rounded object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                      />
                      <span className="flex-1 truncate">{page.name}</span>
                      {isActive && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPageMenuOpen(false);
                    onOpenPageManager({ createNew: true });
                  }}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>নতুন পেজ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPageMenuOpen(false);
                    onOpenPageManager({ editPageId: activePage.id });
                  }}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Settings2 className="w-3 h-3" />
                  <span>কাস্টমাইজ</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Zone 2: Concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
                activeTab === item.id
                  ? 'text-red-600 dark:text-red-400 font-semibold border-b-2 border-red-600 dark:border-red-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Credentials, Theme & Run */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            onClick={onOpenCredentials}
            aria-label="Live Publishing Credentials"
            title="Configure Live Facebook & Website Credentials"
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              hasLiveCredentials
                ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Key className={`w-3.5 h-3.5 ${hasLiveCredentials ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`} />
            <span className="hidden sm:inline">
              {hasLiveCredentials ? 'Live Connected' : 'Live Keys'}
            </span>
            {hasLiveCredentials && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            )}
          </button>

          <button
            onClick={() => setIsDark((prev) => !prev)}
            aria-label="Toggle theme"
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={onRunDemo}
            disabled={isProcessing}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
          >
            {isProcessing ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Run Pipeline</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
