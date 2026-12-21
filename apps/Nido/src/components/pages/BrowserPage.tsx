import { t } from '@nido/ui/lang';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Globe, Home, Plus, RotateCw, Star, X } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { isDesktopApp } from '../../services/nativeBridge';

interface ElectronWebViewElement extends HTMLElement {
  src: string;
  canGoBack?: () => boolean;
  canGoForward?: () => boolean;
  goBack?: () => void;
  goForward?: () => void;
  reload?: () => void;
}

function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'https://www.google.com';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes('.') && !trimmed.includes(' ')) return `https://${trimmed}`;
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

export const BrowserPage: React.FC = () => {
  const { tabs, activeTabId, setActiveTabId, setTabs, bookmarks, addBookmark, removeBookmark } = useOSStore();
  const activeTab = tabs.find((it) => it.id === activeTabId) || tabs[0];
  const [address, setAddress] = useState(activeTab?.url || 'https://www.google.com');
  const webviewRef = useRef<ElectronWebViewElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isElectron = isDesktopApp();

  useEffect(() => {
    if (activeTab) setAddress(activeTab.url);
  }, [activeTab?.id, activeTab?.url]);

  useEffect(() => {
    const wv = webviewRef.current;
    if (!isElectron || !wv) return;

    const onStart = () => {
      setTabs((prev) => prev.map((it) => (it.id === activeTabId ? { ...it, loading: true } : it)));
    };
    const onStop = () => {
      setTabs((prev) => prev.map((it) => (it.id === activeTabId ? { ...it, loading: false } : it)));
    };
    const onNav = (e: Event & { url?: string }) => {
      if (!e.url) return;
      setAddress(e.url);
      setTabs((prev) => prev.map((it) => (it.id === activeTabId ? { ...it, url: e.url! } : it)));
    };
    const onTitle = (e: Event & { title?: string }) => {
      if (!e.title) return;
      setTabs((prev) => prev.map((it) => (it.id === activeTabId ? { ...it, title: e.title! } : it)));
    };

    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', onNav as EventListener);
    wv.addEventListener('did-navigate-in-page', onNav as EventListener);
    wv.addEventListener('page-title-updated', onTitle as EventListener);

    return () => {
      wv.removeEventListener('did-start-loading', onStart);
      wv.removeEventListener('did-stop-loading', onStop);
      wv.removeEventListener('did-navigate', onNav as EventListener);
      wv.removeEventListener('did-navigate-in-page', onNav as EventListener);
      wv.removeEventListener('page-title-updated', onTitle as EventListener);
    };
  }, [isElectron, activeTabId, setTabs]);

  const navigateTo = (raw: string) => {
    const target = normalizeUrlInput(raw);
    setAddress(target);
    setTabs((prev) => prev.map((it) => (it.id === activeTab.id ? { ...it, url: target } : it)));
    if (isElectron && webviewRef.current) {
      webviewRef.current.src = target;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateTo(address);
  };

  const addNewTab = () => {
    const created = {
      id: `tab-${Date.now()}`,
      title: t('Google'),
      url: 'https://www.google.com',
      loading: false
    };
    setTabs((prev) => [...prev, created]);
    setActiveTabId(created.id);
  };

  const closeTab = (id: string) => {
    if (tabs.length <= 1) return;
    const next = tabs.filter((it) => it.id !== id);
    setTabs(next);
    if (activeTabId === id) setActiveTabId(next[0].id);
  };

  const isBookmarked = bookmarks.some((b) => b.url === activeTab.url);

  return (
    <div className="flex flex-col h-[calc(100vh-148px)] gap-2.5">
      <div className="liquid-glass rounded-2xl p-2 flex flex-col gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              className={`group px-3 py-1.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer border shrink-0 transition ${
                tab.id === activeTab.id
                  ? 'bg-sky-400/20 border-sky-300/45 text-white'
                  : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-sky-300" />
              <span className="max-w-[120px] truncate">{tab.title || 'Tab'}</span>
              {tabs.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="p-0.5 rounded hover:bg-white/20"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
          <button
            onClick={addNewTab}
            className="p-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-white/75 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => webviewRef.current?.goBack?.()}
            className="p-2 rounded-xl bg-white/6 hover:bg-white/15 border border-white/10 text-white/80"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => webviewRef.current?.goForward?.()}
            className="p-2 rounded-xl bg-white/6 hover:bg-white/15 border border-white/10 text-white/80"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (isElectron && webviewRef.current?.reload) webviewRef.current.reload();
              else if (iframeRef.current) iframeRef.current.src = activeTab.url;
            }}
            className="p-2 rounded-xl bg-white/6 hover:bg-white/15 border border-white/10 text-white/80"
          >
            <RotateCw className={`w-4 h-4 ${activeTab.loading ? 'animate-spin text-sky-300' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => navigateTo('https://www.google.com')}
            className="p-2 rounded-xl bg-white/6 hover:bg-white/15 border border-white/10 text-white/80"
          >
            <Home className="w-4 h-4" />
          </button>

          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t('Google suchen oder URL eingeben...')}
            className="flex-1 rounded-xl bg-black/35 border border-white/15 px-3.5 py-2 text-xs sm:text-sm text-white outline-none focus:border-sky-300/60"
          />

          <button
            type="button"
            onClick={() => {
              if (isBookmarked) {
                const found = bookmarks.find((b) => b.url === activeTab.url);
                if (found) removeBookmark(found.id);
              } else {
                addBookmark(activeTab.title || activeTab.url, activeTab.url);
              }
            }}
            className="p-2 rounded-xl bg-white/6 hover:bg-white/15 border border-white/10"
          >
            <Star className={`w-4 h-4 ${isBookmarked ? 'text-amber-300 fill-amber-300' : 'text-white/60'}`} />
          </button>
        </form>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {bookmarks.map((bm) => (
            <button
              key={bm.id}
              onClick={() => navigateTo(bm.url)}
              className="px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/15 border border-white/10 text-[11px] text-white/75 shrink-0 transition"
            >
              {bm.title}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 rounded-3xl overflow-hidden border border-white/15 bg-white/5 relative">
        {isElectron ? (
          React.createElement('webview', {
            ref: webviewRef,
            src: activeTab.url,
            className: 'w-full h-full bg-white',
            allowpopups: 'true'
          })
        ) : (
          <iframe
            ref={iframeRef}
            src={activeTab.url}
            title={activeTab.title}
            className="w-full h-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        )}
      </div>
    </div>
  );
};
