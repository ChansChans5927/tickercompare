import React, { useState } from 'react';
import { Eye, EyeOff, Sparkles, BookOpen } from 'lucide-react';

interface AiInsightReportProps {
  insight: string | null;
  loading: boolean;
}

export const AiInsightReport: React.FC<AiInsightReportProps> = ({ insight, loading }) => {
  const [isOpen, setIsOpen] = useState(true);

  if (loading) {
    return (
      <div className="glass-card insight-loader-card">
        <Sparkles size={24} className="spin-anim insight-sparkle-icon" />
        <p>포트폴리오 투자 리포트 조립 중...</p>
      </div>
    );
  }

  if (!insight) return null;

  // 마크다운 파서 함수 (간단하고 가벼우며 외부 의존성 없음)
  const renderFormattedContent = (text: string) => {
    const lines = text.split('\n');
    let inList = false;
    const elements: React.ReactNode[] = [];
    
    interface ListItem {
      content: string;
      subItems: string[];
    }
    let listItems: ListItem[] = [];

    const parseBoldText = (str: string) => {
      const parts = str.split('**');
      return parts.map((part, idx) => {
        if (idx % 2 === 1) {
          return <strong key={idx} className="insight-highlight">{part}</strong>;
        }
        return part;
      });
    };

    const renderCollectedList = (key: string) => {
      if (listItems.length === 0) return null;
      return (
        <ul key={key} className="insight-ul">
          {listItems.map((item, idx) => (
            <li key={idx} className="insight-li">
              {parseBoldText(item.content)}
              {item.subItems.length > 0 && (
                <ul className="insight-ul-sub">
                  {item.subItems.map((sub, sIdx) => (
                    <li key={sIdx} className="insight-li-sub">
                      {parseBoldText(sub)}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      );
    };

    lines.forEach((line, index) => {
      const trimmed = line.trim();

      // 빈 줄 처리
      if (!trimmed) {
        if (inList) {
          const listNode = renderCollectedList(`list-${index}`);
          if (listNode) elements.push(listNode);
          listItems = [];
          inList = false;
        }
        return;
      }

      // H2 제목
      if (trimmed.startsWith('## ')) {
        if (inList) {
          const listNode = renderCollectedList(`list-${index}`);
          if (listNode) elements.push(listNode);
          listItems = [];
          inList = false;
        }
        elements.push(
          <h2 key={index} className="insight-title-main">
            {parseBoldText(trimmed.replace('## ', ''))}
          </h2>
        );
        return;
      }

      // H3 제목
      if (trimmed.startsWith('### ')) {
        if (inList) {
          const listNode = renderCollectedList(`list-${index}`);
          if (listNode) elements.push(listNode);
          listItems = [];
          inList = false;
        }
        elements.push(
          <h3 key={index} className="insight-title-sub">
            {parseBoldText(trimmed.replace('### ', ''))}
          </h3>
        );
        return;
      }

      // 리스트 아이템 (- 또는 *)
      const isListItem = trimmed.startsWith('- ') || trimmed.startsWith('* ');
      if (isListItem) {
        inList = true;
        const leadingSpaces = line.match(/^ */)?.[0].length || 0;
        const cleanContent = trimmed.substring(2);

        if (leadingSpaces >= 2 && listItems.length > 0) {
          listItems[listItems.length - 1].subItems.push(cleanContent);
        } else {
          listItems.push({
            content: cleanContent,
            subItems: []
          });
        }
        return;
      }

      // 일반 문단
      if (inList) {
        const listNode = renderCollectedList(`list-${index}`);
        if (listNode) elements.push(listNode);
        listItems = [];
        inList = false;
      }

      elements.push(
        <p key={index} className="insight-paragraph">
          {parseBoldText(trimmed)}
        </p>
      );
    });

    // 마무리하지 못한 리스트 처리
    if (inList && listItems.length > 0) {
      const listNode = renderCollectedList('list-final');
      if (listNode) elements.push(listNode);
    }

    return elements;
  };

  return (
    <div className="glass-card insight-report-card">
      <div className="insight-report-header" onClick={() => setIsOpen(!isOpen)}>
        <div className="insight-header-left">
          <BookOpen size={20} className="insight-header-icon" />
          <h3 className="insight-header-title">맞춤형 자산 배분 분석 리포트</h3>
          <span className="badge badge-insight">로컬 엔진</span>
        </div>
        <button className="insight-toggle-btn">
          {isOpen ? <EyeOff size={16} /> : <Eye size={16} />}
          <span>{isOpen ? '보고서 접기' : '보고서 보기'}</span>
        </button>
      </div>

      {isOpen && (
        <div className="insight-report-body fade-in">
          {renderFormattedContent(insight)}
        </div>
      )}
    </div>
  );
};
