import '../lib/monaco';
import { useEffect, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { CodeLanguage } from '../api/types';

export function useDarkMode() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const el = document.documentElement;
    const obs = new MutationObserver(() => setDark(el.classList.contains('dark')));
    obs.observe(el, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/** Monaco с настройками тренажёра. Грузите через LazyCodeEditor — бандл тяжёлый. */
export function CodeEditor({ value, onChange, language, height = 340, onMount }: { value: string; onChange: (v: string) => void; language: CodeLanguage; height?: number; onMount?: OnMount }) {
  const dark = useDarkMode();
  return (
    <Editor
      height={`${height}px`}
      language={language}
      theme={dark ? 'vs-dark' : 'light'}
      value={value}
      onChange={(v) => onChange(v ?? '')}
      onMount={onMount}
      options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: 'JetBrains Mono, monospace', tabSize: 4, scrollBeyondLastLine: false, automaticLayout: true, padding: { top: 12 } }}
      loading={<div className="text-sm text-muted">Загружаем редактор…</div>}
    />
  );
}
