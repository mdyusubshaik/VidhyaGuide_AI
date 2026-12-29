import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-[#0F1B3D] font-mono text-[0.88em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownText({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;

  const flushList = (keyBase: string) => {
    if (listItems.length === 0) return;
    if (listType === 'ol') {
      blocks.push(
        <ol key={`${keyBase}-ol`} className="list-decimal pl-5 space-y-1.5 text-slate-700">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
    } else {
      blocks.push(
        <ul key={`${keyBase}-ul`} className="list-disc pl-5 space-y-1.5 text-slate-700">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushList(`empty-${idx}`);
      return;
    }

    if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
      flushList(`h-${idx}`);
      const text = line.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <h4 key={`h-${idx}`} className="font-semibold text-[#0F1B3D] pt-1">
          {renderInline(text)}
        </h4>,
      );
      return;
    }

    if (/^[-*•]\s+/.test(line)) {
      if (listType !== 'ul') flushList(`ul-sw-${idx}`);
      listType = 'ul';
      listItems.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }

    if (/^\d+\.\s+/.test(line)) {
      if (listType !== 'ol') flushList(`ol-sw-${idx}`);
      listType = 'ol';
      listItems.push(line.replace(/^\d+\.\s+/, ''));
      return;
    }

    flushList(`p-${idx}`);
    blocks.push(
      <p key={`p-${idx}`} className="text-slate-700 leading-relaxed">
        {renderInline(line)}
      </p>,
    );
  });

  flushList('end');

  return <div className="space-y-2.5 text-[14.5px]">{blocks}</div>;
}
