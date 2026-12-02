/**
 * Monaco собирается вместе с приложением (из node_modules), а не грузится из CDN:
 * так редактор работает без доступа к jsdelivr (блокировщики, офлайн на площадке).
 * Импортируется только из PracticePanel, который грузится лениво.
 */
import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';

self.MonacoEnvironment = {
  getWorker(_id: string, label: string) {
    if (label === 'typescript' || label === 'javascript') return new TsWorker();
    return new EditorWorker();
  },
};

loader.config({ monaco });
