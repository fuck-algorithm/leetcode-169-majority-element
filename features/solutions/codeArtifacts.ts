import type { CodeArtifact, Language } from '../../types';

/**
 * 代码里用 `// anchor:id`（Python 用 `# anchor:id`）注释标记语义锚点。
 * 处理时删掉这些注释行，并把行号记到紧随其后的那一行上，
 * 这样 anchorLineMap 与 CodePanel 实际渲染的行号始终一致，改代码也不会漂移。
 */
export function artifactFromAnchored(language: Language, source: string): CodeArtifact {
  const rawLines = source.split('\n');
  const kept: string[] = [];
  const rawAnchors: Record<string, number[]> = {};
  let pending: string[] = [];

  for (const rawLine of rawLines) {
    const match = rawLine.match(/(?:\/\/|#)\s*anchor:([\w-]+)/);
    if (match) {
      pending.push(match[1]);
      continue;
    }
    kept.push(rawLine);
    if (rawLine.trim().length > 0) {
      for (const anchorId of pending) {
        rawAnchors[anchorId] = [...(rawAnchors[anchorId] ?? []), kept.length];
      }
      pending = [];
    }
  }

  // 去掉首尾空行，并同步修正行号，保证 split('\n') 后与 CodePanel 的行号一致。
  let start = 0;
  while (start < kept.length && kept[start].trim() === '') {
    start += 1;
  }
  let end = kept.length;
  while (end > start && kept[end - 1].trim() === '') {
    end -= 1;
  }
  const code = kept.slice(start, end).join('\n');

  const anchorLineMap: Record<string, number[]> = {};
  for (const anchorId of Object.keys(rawAnchors)) {
    anchorLineMap[anchorId] = rawAnchors[anchorId].map((line) => line - start);
  }

  return { language, code, anchorLineMap };
}

export function fourLanguageCodes(spec: Record<Language, string>): Record<Language, CodeArtifact> {
  return {
    java: artifactFromAnchored('java', spec.java),
    python: artifactFromAnchored('python', spec.python),
    go: artifactFromAnchored('go', spec.go),
    javascript: artifactFromAnchored('javascript', spec.javascript)
  };
}
